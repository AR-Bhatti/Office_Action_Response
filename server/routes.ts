import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import multer from "multer";
import path from "path";
import fs from "fs/promises";
import { z } from "zod";
import { storage } from "./storage";
import { analyzeDocuments, searchPriorArt, analyzeReferenceAgainstConcepts, generateIndependentClaim } from "./ai";
import { parseDocument } from "./document-parser";
import {
  insertProjectSchema,
  insertConceptSchema,
  insertPriorArtReferenceSchema,
  insertClaimDraftSchema,
} from "@shared/schema";

const upload = multer({
  storage: multer.diskStorage({
    destination: "./uploads",
    filename: (req, file, cb) => {
      const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
      cb(null, uniqueSuffix + path.extname(file.originalname));
    },
  }),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
});

// Ensure uploads directory exists
fs.mkdir("./uploads", { recursive: true }).catch(console.error);

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // Get all projects
  app.get("/api/projects", async (req: Request, res: Response) => {
    try {
      const projects = await storage.getAllProjects();
      res.json(projects);
    } catch (error) {
      console.error("Error fetching projects:", error);
      res.status(500).json({ error: "Failed to fetch projects" });
    }
  });

  // Get single project with all related data
  app.get("/api/projects/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const project = await storage.getProject(id);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }

      const [files, analysis, concepts, priorArtReferences, priorArtMatrix, claimDraft] = await Promise.all([
        storage.getFilesByProject(id),
        storage.getAnalysisByProject(id),
        storage.getConceptsByProject(id),
        storage.getPriorArtByProject(id),
        storage.getMatrixByProject(id),
        storage.getClaimByProject(id),
      ]);

      res.json({
        project,
        files,
        analysis,
        concepts,
        priorArtReferences,
        priorArtMatrix,
        claimDraft,
      });
    } catch (error) {
      console.error("Error fetching project:", error);
      res.status(500).json({ error: "Failed to fetch project" });
    }
  });

  // Create new project
  app.post("/api/projects", async (req: Request, res: Response) => {
    try {
      const validationResult = insertProjectSchema.safeParse(req.body);
      if (!validationResult.success) {
        return res.status(400).json({ 
          error: "Validation failed", 
          details: validationResult.error.issues 
        });
      }
      const project = await storage.createProject(validationResult.data);
      res.status(201).json(project);
    } catch (error) {
      console.error("Error creating project:", error);
      res.status(500).json({ error: "Failed to create project" });
    }
  });

  // Update project
  const updateProjectSchema = insertProjectSchema.partial();
  
  app.patch("/api/projects/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      
      const validationResult = updateProjectSchema.safeParse(req.body);
      if (!validationResult.success) {
        return res.status(400).json({ 
          error: "Validation failed", 
          details: validationResult.error.issues 
        });
      }
      
      const project = await storage.updateProject(id, validationResult.data);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }
      res.json(project);
    } catch (error) {
      console.error("Error updating project:", error);
      res.status(500).json({ error: "Failed to update project" });
    }
  });

  // Delete project
  app.delete("/api/projects/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteProject(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting project:", error);
      res.status(500).json({ error: "Failed to delete project" });
    }
  });

  // Upload files to project
  app.post("/api/projects/:id/files", upload.array("files", 10), async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      const uploadedFiles = req.files as Express.Multer.File[];
      
      if (!uploadedFiles || uploadedFiles.length === 0) {
        return res.status(400).json({ error: "No files uploaded" });
      }
      
      const createdFiles = await Promise.all(
        uploadedFiles.map(async (file) => {
          // Parse document content based on file type
          const parseResult = await parseDocument(file.path, file.mimetype);
          
          let content = parseResult.content;
          let parseError = parseResult.error;
          
          // Log parsing status
          if (parseResult.success) {
            console.log(`Successfully parsed ${file.originalname}: ${content.length} chars`);
          } else {
            console.warn(`Parse warning for ${file.originalname}: ${parseError}`);
          }
          
          return storage.createFile({
            projectId,
            filename: file.filename,
            originalName: file.originalname,
            mimeType: file.mimetype,
            size: file.size,
            selected: true,
            content: content || `[Could not extract text: ${parseError || 'Unknown error'}]`,
          });
        })
      );
      
      res.status(201).json(createdFiles);
    } catch (error) {
      console.error("Error uploading files:", error);
      res.status(500).json({ error: "Failed to upload files" });
    }
  });

  // Update file
  app.patch("/api/projects/:projectId/files/:fileId", async (req: Request, res: Response) => {
    try {
      const fileId = parseInt(req.params.fileId);
      const file = await storage.updateFile(fileId, req.body);
      if (!file) {
        return res.status(404).json({ error: "File not found" });
      }
      res.json(file);
    } catch (error) {
      console.error("Error updating file:", error);
      res.status(500).json({ error: "Failed to update file" });
    }
  });

  // Delete file
  app.delete("/api/projects/:projectId/files/:fileId", async (req: Request, res: Response) => {
    try {
      const fileId = parseInt(req.params.fileId);
      await storage.deleteFile(fileId);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting file:", error);
      res.status(500).json({ error: "Failed to delete file" });
    }
  });

  // Analyze documents
  app.post("/api/projects/:id/analyze", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      const project = await storage.getProject(projectId);
      const files = await storage.getFilesByProject(projectId);
      const selectedFiles = files.filter(f => f.selected);
      
      if (selectedFiles.length === 0) {
        return res.status(400).json({ error: "No files selected for analysis" });
      }

      // Check if any files have actual content (not just error messages)
      const filesWithContent = selectedFiles.filter(f => 
        f.content && 
        !f.content.startsWith("[Could not extract text:") &&
        !f.content.startsWith("[Unsupported file type:")
      );
      
      if (filesWithContent.length === 0) {
        return res.status(400).json({ 
          error: "No readable content found in selected files. Please upload PDF, Word (.docx), or text files containing text content." 
        });
      }

      // Combine file contents
      let documentContent = "";
      for (const file of filesWithContent) {
        documentContent += `\n\n--- ${file.originalName} ---\n${file.content}`;
      }

      if (!documentContent.trim() || documentContent.trim().length < 50) {
        return res.status(400).json({ 
          error: "Extracted content is too short for analysis. Please ensure your documents contain sufficient text describing the invention." 
        });
      }

      // Call AI to analyze
      const analysis = await analyzeDocuments(documentContent, project?.preferredModel || undefined);

      // Store analysis
      const existingAnalysis = await storage.getAnalysisByProject(projectId);
      if (existingAnalysis) {
        await storage.updateAnalysis(projectId, {
          summary: analysis.summary,
          problem: analysis.problem,
          lastAnalyzedFileIds: selectedFiles.map(f => f.id).join(","),
        });
      } else {
        await storage.createAnalysis({
          projectId,
          summary: analysis.summary,
          problem: analysis.problem,
          lastAnalyzedFileIds: selectedFiles.map(f => f.id).join(","),
        });
      }

      // Delete existing concepts and create new ones
      await storage.deleteConceptsByProject(projectId);
      for (let i = 0; i < analysis.concepts.length; i++) {
        await storage.createConcept({
          projectId,
          title: analysis.concepts[i].title,
          description: analysis.concepts[i].description,
          selected: true,
          order: i,
        });
      }

      res.json({ success: true });
    } catch (error) {
      console.error("Error analyzing documents:", error);
      res.status(500).json({ error: "Failed to analyze documents" });
    }
  });

  // Update analysis
  app.patch("/api/projects/:id/analysis", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      const analysis = await storage.updateAnalysis(projectId, req.body);
      if (!analysis) {
        return res.status(404).json({ error: "Analysis not found" });
      }
      res.json(analysis);
    } catch (error) {
      console.error("Error updating analysis:", error);
      res.status(500).json({ error: "Failed to update analysis" });
    }
  });

  // Create concept
  const createConceptSchema = z.object({
    title: z.string().min(1, "Title is required"),
    description: z.string().optional(),
  });
  
  app.post("/api/projects/:id/concepts", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      
      const validationResult = createConceptSchema.safeParse(req.body);
      if (!validationResult.success) {
        return res.status(400).json({ 
          error: "Validation failed", 
          details: validationResult.error.issues 
        });
      }
      
      const existingConcepts = await storage.getConceptsByProject(projectId);
      const concept = await storage.createConcept({
        projectId,
        ...validationResult.data,
        order: existingConcepts.length,
        selected: true,
      });
      res.status(201).json(concept);
    } catch (error) {
      console.error("Error creating concept:", error);
      res.status(500).json({ error: "Failed to create concept" });
    }
  });

  // Update concept
  app.patch("/api/projects/:projectId/concepts/:conceptId", async (req: Request, res: Response) => {
    try {
      const conceptId = parseInt(req.params.conceptId);
      const concept = await storage.updateConcept(conceptId, req.body);
      if (!concept) {
        return res.status(404).json({ error: "Concept not found" });
      }
      res.json(concept);
    } catch (error) {
      console.error("Error updating concept:", error);
      res.status(500).json({ error: "Failed to update concept" });
    }
  });

  // Delete concept
  app.delete("/api/projects/:projectId/concepts/:conceptId", async (req: Request, res: Response) => {
    try {
      const conceptId = parseInt(req.params.conceptId);
      await storage.deleteConcept(conceptId);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting concept:", error);
      res.status(500).json({ error: "Failed to delete concept" });
    }
  });

  // Search prior art - multi-step process
  app.post("/api/projects/:id/prior-art/search", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      const analysis = await storage.getAnalysisByProject(projectId);
      const concepts = await storage.getConceptsByProject(projectId);
      
      if (!analysis) {
        return res.status(400).json({ error: "No analysis found" });
      }

      const project = await storage.getProject(projectId);
      
      // Use the new multi-step search with concept details
      const result = await searchPriorArt(
        analysis.summary,
        concepts.map(c => ({ id: c.id, title: c.title, description: c.description || undefined })),
        project?.preferredModel || undefined
      );

      // Create references with concept overlap data already computed
      for (const ref of result.references) {
        const priorArt = await storage.createPriorArtReference({
          projectId,
          referenceType: ref.type,
          referenceId: ref.referenceId,
          title: ref.title,
          description: ref.description,
          selected: true,
        });

        // Map overlap strength to matrix status
        const overlapToStatus = (strength: string): "taught" | "partially_taught" | "not_taught" => {
          if (strength === "Explicit") return "taught";
          if (strength === "Generic") return "partially_taught";
          return "not_taught";
        };

        // Create matrix entries based on concept_list and overlap_strength from search
        if (ref.conceptList && ref.overlapStrength) {
          for (let i = 0; i < ref.conceptList.length; i++) {
            const conceptId = ref.conceptList[i];
            const strength = ref.overlapStrength[i] || "Weak";
            const concept = concepts.find(c => c.id === conceptId);
            
            if (concept) {
              await storage.createMatrixEntry({
                projectId,
                referenceId: priorArt.id,
                conceptId: concept.id,
                status: overlapToStatus(strength),
                explanation: `${strength} overlap identified during prior art search`,
              });
            }
          }
        }

        // Create "not_taught" entries for concepts not in the list
        for (const concept of concepts) {
          if (!ref.conceptList?.includes(concept.id)) {
            await storage.createMatrixEntry({
              projectId,
              referenceId: priorArt.id,
              conceptId: concept.id,
              status: "not_taught",
              explanation: "No overlap identified during prior art search",
            });
          }
        }
      }

      res.json({ 
        success: true,
        searchPlan: result.searchPlan,
        referenceCount: result.references.length
      });
    } catch (error) {
      console.error("Error searching prior art:", error);
      res.status(500).json({ error: "Failed to search prior art" });
    }
  });

  // Add prior art reference
  const createPriorArtSchema = z.object({
    referenceType: z.enum(["patent", "article", "file"]),
    referenceId: z.string().optional(),
    title: z.string().min(1, "Title is required"),
    description: z.string().optional(),
    filename: z.string().optional(),
  });
  
  app.post("/api/projects/:id/prior-art", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      
      const validationResult = createPriorArtSchema.safeParse(req.body);
      if (!validationResult.success) {
        return res.status(400).json({ 
          error: "Validation failed", 
          details: validationResult.error.issues 
        });
      }
      
      const reference = await storage.createPriorArtReference({
        projectId,
        ...validationResult.data,
        selected: true,
      });

      // Analyze against concepts
      const project = await storage.getProject(projectId);
      const concepts = await storage.getConceptsByProject(projectId);
      if (concepts.length > 0) {
        const matrixResult = await analyzeReferenceAgainstConcepts(
          { title: validationResult.data.title, description: validationResult.data.description },
          concepts.map(c => ({ id: c.id, title: c.title })),
          project?.preferredModel || undefined
        );

        for (const entry of matrixResult.entries) {
          const concept = concepts.find(c => c.title === entry.conceptTitle);
          if (concept) {
            await storage.createMatrixEntry({
              projectId,
              referenceId: reference.id,
              conceptId: concept.id,
              status: entry.status,
              explanation: entry.explanation,
            });
          }
        }
      }

      res.status(201).json(reference);
    } catch (error) {
      console.error("Error adding prior art:", error);
      res.status(500).json({ error: "Failed to add prior art" });
    }
  });

  // Update prior art reference
  app.patch("/api/projects/:projectId/prior-art/:refId", async (req: Request, res: Response) => {
    try {
      const refId = parseInt(req.params.refId);
      const reference = await storage.updatePriorArtReference(refId, req.body);
      if (!reference) {
        return res.status(404).json({ error: "Reference not found" });
      }
      res.json(reference);
    } catch (error) {
      console.error("Error updating prior art:", error);
      res.status(500).json({ error: "Failed to update prior art" });
    }
  });

  // Delete prior art reference
  app.delete("/api/projects/:projectId/prior-art/:refId", async (req: Request, res: Response) => {
    try {
      const refId = parseInt(req.params.refId);
      await storage.deletePriorArtReference(refId);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting prior art:", error);
      res.status(500).json({ error: "Failed to delete prior art" });
    }
  });

  // Generate claim
  app.post("/api/projects/:id/generate-claim", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      const project = await storage.getProject(projectId);
      const analysis = await storage.getAnalysisByProject(projectId);
      const concepts = await storage.getConceptsByProject(projectId);
      
      if (!analysis) {
        return res.status(400).json({ error: "No analysis found" });
      }

      const selectedConcepts = concepts.filter(c => c.selected);
      if (selectedConcepts.length === 0) {
        return res.status(400).json({ error: "No concepts selected" });
      }

      const result = await generateIndependentClaim(
        analysis.summary,
        analysis.problem,
        selectedConcepts.map(c => ({ title: c.title, description: c.description || undefined })),
        project?.claimBreadth || "medium",
        project?.preferredModel || undefined
      );

      // Create or update claim
      const existingClaim = await storage.getClaimByProject(projectId);
      if (existingClaim) {
        await storage.updateClaim(projectId, {
          claimText: result.claim,
          recommendation: result.recommendation,
          breadth: project?.claimBreadth || "medium",
          selectedConceptIds: selectedConcepts.map(c => c.id).join(","),
          version: (existingClaim.version || 1) + 1,
        });
      } else {
        await storage.createClaim({
          projectId,
          claimText: result.claim,
          recommendation: result.recommendation,
          breadth: project?.claimBreadth || "medium",
          selectedConceptIds: selectedConcepts.map(c => c.id).join(","),
          version: 1,
        });
      }

      res.json({ success: true });
    } catch (error) {
      console.error("Error generating claim:", error);
      res.status(500).json({ error: "Failed to generate claim" });
    }
  });

  // Update claim
  app.patch("/api/projects/:id/claim", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      const claim = await storage.updateClaim(projectId, req.body);
      if (!claim) {
        // Create if doesn't exist
        const newClaim = await storage.createClaim({
          projectId,
          claimText: req.body.claimText || "",
          version: 1,
        });
        return res.json(newClaim);
      }
      res.json(claim);
    } catch (error) {
      console.error("Error updating claim:", error);
      res.status(500).json({ error: "Failed to update claim" });
    }
  });

  return httpServer;
}
