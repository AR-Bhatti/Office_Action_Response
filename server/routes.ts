import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import multer from "multer";
import path from "path";
import fs from "fs/promises";
import { z } from "zod";
import { storage } from "./storage";
import { generateProblemBackground, generateInventionDescription, generateCoreConceptsDecomposition, extractStructuredDecomposition, runAbstractionLadder, runContextChassis, runPriorArtSearchSingle, extractChassisLevel2Elements, analyzeReferenceAgainstConcepts, generateIndependentClaim, runConceptRecommendation, runSynthesisPhase, runBluePencil } from "./ai";
import { parseDocument } from "./document-parser";
import {
  insertProjectSchema,
  insertConceptSchema,
  insertPriorArtReferenceSchema,
  insertClaimDraftSchema,
} from "@shared/schema";
import { chatStorage } from "./replit_integrations/chat/storage";
import { PORTFOLIO_CHAT_SYSTEM_PROMPT, PORTFOLIO_CHAT_CONTEXT_MESSAGES, PORTFOLIO_CHAT_PRE_RESPONSE_REMINDER } from "./portfolio-chat-prompt";
import { openai as portfolioOpenai } from "./ai/utils";

/** Normalize patent_num to the Google Patents publication ID (e.g. US10123456B2). If input is a full URL, extract the ID. */
function normalizePatentNum(patentNum: string): string {
  const s = patentNum?.trim() || "";
  const match = s.match(/patents\.google\.com\/patent\/([^/?#]+)/i) || s.match(/\/patent\/([^/?#]+)/i);
  return match ? match[1].trim() : s;
}

/** Fix invalid JSON escape sequences (e.g. LaTeX \mu, \() so JSON.parse succeeds. */
function fixJsonEscapes(jsonStr: string): string {
  return jsonStr.replace(/\\(?!["\\\/bfnrt]|u[0-9a-fA-F]{4})/g, "\\\\");
}

/** Shorten a patent title to at most maxWords words for display. */
function toShortTitle(full: string, maxWords = 7): string {
  const s = (full ?? "").trim();
  if (!s) return s;
  const words = s.split(/\s+/);
  if (words.length <= maxWords) return s;
  return words.slice(0, maxWords).join(" ");
}

/** Fetch title and description (abstract) from Google Patents for a publication number. We use this so displayed title/description always match the patent number. */
async function fetchPatentFromGooglePatents(patentNum: string): Promise<{ title: string | null; description: string | null }> {
  const id = normalizePatentNum(patentNum);
  const out: { title: string | null; description: string | null } = { title: null, description: null };
  if (!id) return out;
  try {
    const url = `https://patents.google.com/patent/${encodeURIComponent(id)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000), headers: { "User-Agent": "Mozilla/5.0 (compatible; ClaimDrafting/1.0)" } });
    if (!res.ok) return out;
    const html = await res.text();

    /** Remove " - Google Patents", " - PATENT_NUM - Google Patents", and leading "PATENT_NUM - " from title. */
    const cleanPatentTitle = (s: string): string => {
      let t = s.trim();
      t = t.replace(/\s*-\s*(?:[A-Z0-9]+\s*-\s*)?Google\s+Patents\s*$/i, "").trim();
      t = t.replace(/^[A-Z]{2,4}\d+[A-Z0-9]*\s*-\s*/i, "").trim();
      return t;
    };
    const unescape = (s: string): string =>
      s.replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;/g, "'");

    const ogTitle = html.match(/<meta\s+property="og:title"\s+content="([^"]*)"/i);
    if (ogTitle) out.title = cleanPatentTitle(unescape(ogTitle[1])) || null;
    if (!out.title) {
      const titleTag = html.match(/<title>([^<]+)<\/title>/i);
      if (titleTag) out.title = cleanPatentTitle(unescape(titleTag[1])) || null;
    }

    const ogDesc = html.match(/<meta\s+property="og:description"\s+content="([^"]*)"/i);
    if (ogDesc) out.description = unescape(ogDesc[1]).trim().slice(0, 2000) || null;
    if (!out.description) {
      const metaDesc = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
      if (metaDesc) out.description = unescape(metaDesc[1]).trim().slice(0, 2000) || null;
    }
    return out;
  } catch {
    return out;
  }
}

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
  // Log client-side errors to server console so they appear in Cursor terminal
  app.post("/api/log-error", (req: Request, res: Response) => {
    const { message, stack, url, componentStack } = req.body || {};
    console.error("\n[ERROR] Client (browser) error:");
    if (message) console.error("Message:", message);
    if (url) console.error("URL:", url);
    if (stack) console.error("Stack:\n", stack);
    if (componentStack) console.error("Component stack:\n", componentStack);
    res.status(204).end();
  });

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

  // Delete project (and its portfolio conversations)
  app.delete("/api/projects/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      await chatStorage.deleteConversationsByProject(id);
      await storage.deleteProject(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting project:", error);
      res.status(500).json({ error: "Failed to delete project" });
    }
  });

  // --- Portfolio chat (Chat with Portfolio step, project-scoped) ---
  // Uses same OpenAI client as rest of app (AI_INTEGRATIONS_OPENAI_* or OPENAI_API_KEY from .env)

  app.get("/api/projects/:projectId/portfolio/conversations", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.projectId);
      const list = await chatStorage.getAllConversations(projectId);
      res.json(list);
    } catch (error) {
      console.error("Error fetching portfolio conversations:", error);
      res.status(500).json({ error: "Failed to fetch conversations" });
    }
  });

  app.post("/api/projects/:projectId/portfolio/conversations", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.projectId);
      const { title } = req.body || {};
      const conversation = await chatStorage.createConversation(title || "New Chat", projectId);
      res.status(201).json(conversation);
    } catch (error) {
      console.error("Error creating portfolio conversation:", error);
      res.status(500).json({ error: "Failed to create conversation" });
    }
  });

  app.get("/api/projects/:projectId/portfolio/conversations/:id", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.projectId);
      const id = parseInt(req.params.id);
      const conversation = await chatStorage.getConversation(id);
      if (!conversation || conversation.projectId !== projectId) {
        return res.status(404).json({ error: "Conversation not found" });
      }
      const messages = await chatStorage.getMessagesByConversation(id);
      res.json({ ...conversation, messages });
    } catch (error) {
      console.error("Error fetching portfolio conversation:", error);
      res.status(500).json({ error: "Failed to fetch conversation" });
    }
  });

  app.patch("/api/projects/:projectId/portfolio/conversations/:id", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.projectId);
      const id = parseInt(req.params.id);
      const conversation = await chatStorage.getConversation(id);
      if (!conversation || conversation.projectId !== projectId) {
        return res.status(404).json({ error: "Conversation not found" });
      }
      const { title } = req.body || {};
      const updated = await chatStorage.updateConversation(id, typeof title === "string" && title.trim() ? { title: title.trim() } : {});
      if (!updated) return res.status(404).json({ error: "Conversation not found" });
      res.json(updated);
    } catch (error) {
      console.error("Error updating portfolio conversation:", error);
      res.status(500).json({ error: "Failed to update conversation" });
    }
  });

  app.delete("/api/projects/:projectId/portfolio/conversations/:id", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.projectId);
      const id = parseInt(req.params.id);
      const conversation = await chatStorage.getConversation(id);
      if (!conversation || conversation.projectId !== projectId) {
        return res.status(404).json({ error: "Conversation not found" });
      }
      await chatStorage.deleteConversation(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting portfolio conversation:", error);
      res.status(500).json({ error: "Failed to delete conversation" });
    }
  });

  app.post("/api/projects/:projectId/portfolio/conversations/:id/messages", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.projectId);
      const conversationId = parseInt(req.params.id);
      const { content } = req.body || {};
      const conversation = await chatStorage.getConversation(conversationId);
      if (!conversation || conversation.projectId !== projectId) {
        return res.status(404).json({ error: "Conversation not found" });
      }
      await chatStorage.createMessage(conversationId, "user", content);
      const dbMessages = await chatStorage.getMessagesByConversation(conversationId);
      const conversationMessages = dbMessages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      }));
      // Prepend system prompt and the 4 context user messages; append hidden pre-response reminder (user never sees it)
      const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
        { role: "system", content: PORTFOLIO_CHAT_SYSTEM_PROMPT },
        ...PORTFOLIO_CHAT_CONTEXT_MESSAGES,
        ...conversationMessages,
        { role: "user", content: PORTFOLIO_CHAT_PRE_RESPONSE_REMINDER },
      ];
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      const stream = await portfolioOpenai.chat.completions.create({
        model: "gpt-4.1",
        messages,
        stream: true,
        max_tokens: 32768,
        temperature: 1,
      });
      let fullResponse = "";
      for await (const chunk of stream) {
        const text = chunk.choices[0]?.delta?.content || "";
        if (text) {
          fullResponse += text;
          res.write(`data: ${JSON.stringify({ content: text })}\n\n`);
        }
      }
      await chatStorage.createMessage(conversationId, "assistant", fullResponse);
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (error) {
      console.error("Error sending portfolio message:", error);
      if (res.headersSent) {
        res.write(`data: ${JSON.stringify({ error: "Failed to send message" })}\n\n`);
        res.end();
      } else {
        res.status(500).json({ error: "Failed to send message" });
      }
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
        const msg = "No files selected for analysis";
        console.warn("[analyze] 400:", msg);
        return res.status(400).json({ error: msg });
      }

      // Check if any files have actual content (not just error messages)
      const filesWithContent = selectedFiles.filter(f => 
        f.content && 
        !f.content.startsWith("[Could not extract text:") &&
        !f.content.startsWith("[Unsupported file type:")
      );
      
      if (filesWithContent.length === 0) {
        const msg = "No readable content found in selected files. Please upload PDF, Word (.docx), or text files containing text content.";
        console.warn("[analyze] 400:", msg);
        return res.status(400).json({ error: msg });
      }

      // Combine file contents
      let documentContent = "";
      for (const file of filesWithContent) {
        documentContent += `\n\n--- ${file.originalName} ---\n${file.content}`;
      }

      if (!documentContent.trim() || documentContent.trim().length < 50) {
        const msg = "Extracted content is too short for analysis. Please ensure your documents contain sufficient text describing the invention.";
        console.warn("[analyze] 400:", msg);
        return res.status(400).json({ error: msg });
      }

      // Run problem and invention-description prompts in parallel (Gemini 3 Pro, temp 0.3)
      const [problem, inventionDescription] = await Promise.all([
        generateProblemBackground(documentContent),
        generateInventionDescription(documentContent),
      ]);

      const existingAnalysis = await storage.getAnalysisByProject(projectId);
      let analysis;
      if (existingAnalysis) {
        analysis = await storage.updateAnalysis(projectId, {
          summary: inventionDescription,
          problem,
          lastAnalyzedFileIds: selectedFiles.map(f => f.id).join(","),
        });
      } else {
        analysis = await storage.createAnalysis({
          projectId,
          summary: inventionDescription,
          problem,
          lastAnalyzedFileIds: selectedFiles.map(f => f.id).join(","),
        });
      }

      // Run decomposition prompt (gemini-3-pro-preview, temp 1). Non-fatal so problem/summary still returned.
      let decompositionText: string | null = null;
      let elementsClassificationTable: { component: string; tag: string }[] = [];
      try {
        decompositionText = await generateCoreConceptsDecomposition(
          problem,
          inventionDescription,
          documentContent
        );
        const { coreConcepts, elementsTable } = await extractStructuredDecomposition(decompositionText);
        elementsClassificationTable = elementsTable;

        await storage.updateAnalysis(projectId, {
          decompositionText,
          elementsClassificationTable: elementsTable.length > 0 ? elementsTable : undefined,
        });

        // Replace project concepts with core concepts from decomposition (editable/deletable/addable in UI)
        await storage.deleteConceptsByProject(projectId);
        for (let i = 0; i < coreConcepts.length; i++) {
          await storage.createConcept({
            projectId,
            title: coreConcepts[i].title,
            description: coreConcepts[i].description ?? null,
            order: i,
            selected: true,
          });
        }
      } catch (decompErr) {
        console.error("Decomposition failed (analysis still saved):", decompErr);
        await storage.updateAnalysis(projectId, { decompositionText: decompositionText ?? undefined });
      }

      // Return full analysis and fresh concepts so client gets decomposition + table + concepts
      const fullAnalysis = await storage.getAnalysisByProject(projectId);
      const concepts = await storage.getConceptsByProject(projectId);
      res.json({ success: true, analysis: fullAnalysis ?? undefined, concepts });
    } catch (error) {
      console.error("Error analyzing documents:", error);
      res.status(500).json({ error: "Failed to analyze documents" });
    }
  });

  // Run abstraction ladder (when leaving Analysis step); saves output to analysis
  app.post("/api/projects/:id/abstraction-ladder", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      const project = await storage.getProject(projectId);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }
      const [analysis, concepts, files] = await Promise.all([
        storage.getAnalysisByProject(projectId),
        storage.getConceptsByProject(projectId),
        storage.getFilesByProject(projectId),
      ]);
      const selectedFiles = files.filter((f) => f.selected);
      if (selectedFiles.length === 0) {
        return res.status(400).json({ error: "No files selected" });
      }
      let documentContent = "";
      for (const file of selectedFiles) {
        if (file.content && !file.content.startsWith("[Could not extract") && !file.content.startsWith("[Unsupported")) {
          documentContent += `\n\n--- ${file.originalName} ---\n${file.content}`;
        }
      }
      const output = await runAbstractionLadder(
        analysis?.problem ?? "",
        concepts.map((c) => ({ title: c.title, description: c.description ?? undefined })),
        documentContent.trim() || "(No document content)"
      );
      await storage.updateAnalysis(projectId, { abstractionLadderOutput: output });
      const contextChassisOutput = await runContextChassis(output);
      const updated = await storage.updateAnalysis(projectId, { contextChassisOutput: contextChassisOutput || undefined });
      res.json({ success: true, analysis: updated ?? undefined });
    } catch (error) {
      console.error("Error running abstraction ladder:", error);
      res.status(500).json({ error: "Failed to run abstraction ladder" });
    }
  });

  // Update analysis (creates one if none exists, so step 2 fields can be edited before running Generate with AI)
  app.patch("/api/projects/:id/analysis", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      let analysis = await storage.updateAnalysis(projectId, req.body);
      if (!analysis) {
        analysis = await storage.createAnalysis({
          projectId,
          summary: (req.body.summary as string) ?? "",
          problem: (req.body.problem as string) ?? "",
          ...req.body,
        });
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

  // Deselect all concepts (e.g. when landing on step 4 without running concept recommendation)
  app.post("/api/projects/:id/concepts/deselect-all", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      await storage.deselectAllConceptsByProject(projectId);
      res.status(204).send();
    } catch (error) {
      console.error("Error deselecting concepts:", error);
      res.status(500).json({ error: "Failed to deselect concepts" });
    }
  });

  // Prior art search: single prompt only (runPriorArtSearchSingle), via Gemini gemini-3-pro-preview, temp 1. No search plan; do not use prior-art-search.ts searchPriorArt.
  app.post("/api/projects/:id/prior-art/search", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      const [analysis, concepts] = await Promise.all([
        storage.getAnalysisByProject(projectId),
        storage.getConceptsByProject(projectId),
      ]);
      if (!analysis) {
        return res.status(400).json({ error: "No analysis found" });
      }
      const chassisLevel2 = await extractChassisLevel2Elements(analysis.contextChassisOutput);
      const raw = await runPriorArtSearchSingle(
        concepts.map((c) => ({ id: c.id, title: c.title, description: c.description ?? undefined })),
        chassisLevel2,
        analysis.problem ?? "",
        analysis.summary ?? ""
      );

      // TEMPORARY: log full Prior Art Report to console for copy/paste — remove when done
      const conceptLegend = concepts
        .map((c, i) => `  ${i}: ${c.title}${c.description ? ` — ${c.description}` : ""}`)
        .join("\n");
      console.log(
        "\n========== FULL PRIOR ART REPORT (copy below) ==========\n" +
        "Core concepts (concept_idx in matrix = row index below):\n" + conceptLegend + "\n\n" +
        raw +
        "\n========== END PRIOR ART REPORT ==========\n"
      );

      // Parse ## Structured data JSON block, or fallback: any JSON object with "references" and "matrix"
      const debugPriorArt = process.env.DEBUG_PRIOR_ART;
      if (debugPriorArt) console.debug("[prior-art] Raw response length:", raw.length);

      const structuredMatch = raw.match(/##\s*Structured\s*data\s*[\s\S]*?```(?:json)?\s*([\s\S]*?)```/i)
        || raw.match(/##\s*Structured\s*data\s*\n([\s\S]*?)(?=\n##|$)/i);
      let jsonStr = structuredMatch ? (structuredMatch[1] || structuredMatch[0]).replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim() : "";
      let parseSource = "";
      if (jsonStr) {
        parseSource = "## Structured data";
      } else {
        const jsonBlock = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
        if (jsonBlock) {
          jsonStr = (jsonBlock[1] || "").replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
          parseSource = "first code block";
        }
      }
      if (!jsonStr) {
        const codeBlocks = raw.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi);
        for (const m of codeBlocks) {
          const block = (m[1] || "").replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
          try {
            const obj = JSON.parse(block) as { references?: unknown[]; matrix?: unknown[] };
            if (Array.isArray(obj?.references) && Array.isArray(obj?.matrix)) {
              jsonStr = block;
              parseSource = "code block scan (references+matrix)";
              break;
            }
          } catch {
            /* skip */
          }
        }
      }

      if (debugPriorArt) {
        console.debug("[prior-art] Parse source:", parseSource || "(none)");
        console.debug("[prior-art] JSON extracted:", jsonStr ? `${jsonStr.length} chars` : "no");
      }

      let references: { patent_num: string; title: string; description: string; short_title?: string }[] = [];
      let matrix: { ref_idx: number; concept_idx: number; status: string; explanation: string }[] = [];
      let parseError: unknown = null;
      if (jsonStr) {
        const jsonToParse = fixJsonEscapes(jsonStr);
        try {
          const parsed = JSON.parse(jsonToParse) as {
            references?: { patent_num?: string; title?: string; description?: string; short_title?: string }[];
            matrix?: { ref_idx?: number; concept_idx?: number; status?: string; explanation?: string }[];
          };
          references = Array.isArray(parsed.references)
            ? parsed.references
                .filter((r) => r && (r.patent_num != null || r.title != null))
                .map((r) => ({
                  patent_num: String(r.patent_num ?? r.title ?? ""),
                  title: String(r.title ?? r.patent_num ?? ""),
                  description: r.description ? String(r.description) : "",
                  short_title: r.short_title ? String(r.short_title).trim() : undefined,
                }))
            : [];
          matrix = Array.isArray(parsed.matrix)
            ? parsed.matrix
                .filter((m) => m && typeof m.ref_idx === "number" && typeof m.concept_idx === "number")
                .map((m) => ({
                  ref_idx: Number(m.ref_idx),
                  concept_idx: Number(m.concept_idx),
                  status: String(m.status ?? "no").toLowerCase(),
                  explanation: m.explanation ? String(m.explanation) : "",
                }))
            : [];
          if (debugPriorArt) {
            console.debug("[prior-art] Parsed references:", references.length, "matrix rows:", matrix.length);
          }
        } catch (parseErr) {
          if (debugPriorArt) console.debug("[prior-art] JSON.parse failed:", parseErr);
          parseError = parseErr;
        }
      }

      if (references.length === 0 && raw.length > 200) {
        console.warn("[prior-art] No references parsed. Response length:", raw.length, "Parse source:", parseSource || "none", "JSON length:", jsonStr?.length ?? 0);
        if (parseError) console.warn("[prior-art] JSON parse error:", parseError);
        console.warn("[prior-art] Full response:\n---\n" + raw + "\n---");
      }

      await storage.deleteMatrixByProject(projectId);
      await storage.deletePriorArtReferencesByProject(projectId);

      const statusMap: Record<string, "taught" | "partially_taught" | "not_taught"> = {
        yes: "taught",
        partially: "partially_taught",
        no: "not_taught",
      };
      const createdRefs: { id: number }[] = [];
      const patentNums = references.map((r) => normalizePatentNum(r.patent_num));
      const fetched = await Promise.all(patentNums.map((id) => fetchPatentFromGooglePatents(id)));
      const fullTitles = references.map((ref, i) => {
        const { title: fetchedTitle } = fetched[i] ?? {};
        return fetchedTitle ?? ref.title ?? patentNums[i];
      });
      for (let i = 0; i < references.length; i++) {
        const ref = references[i];
        const patentNum = patentNums[i];
        const { description: fetchedDesc } = fetched[i] ?? {};
        const title = toShortTitle(ref.short_title ?? fullTitles[i], 7);
        const description = fetchedDesc ?? ref.description ?? undefined;
        const priorArt = await storage.createPriorArtReference({
          projectId,
          referenceType: "patent",
          referenceId: patentNum,
          title,
          description: description || undefined,
          selected: true,
        });
        createdRefs.push({ id: priorArt.id });
      }
      const seen = new Set<string>();
      for (const cell of matrix) {
        const refId = createdRefs[cell.ref_idx]?.id;
        const concept = concepts[cell.concept_idx];
        if (refId != null && concept) {
          seen.add(`${refId}-${concept.id}`);
          const status = statusMap[cell.status] || "not_taught";
          await storage.createMatrixEntry({
            projectId,
            referenceId: refId,
            conceptId: concept.id,
            status,
            explanation: cell.explanation || undefined,
          });
        }
      }
      for (let r = 0; r < createdRefs.length; r++) {
        for (const concept of concepts) {
          const refId = createdRefs[r].id;
          if (!seen.has(`${refId}-${concept.id}`)) {
            await storage.createMatrixEntry({
              projectId,
              referenceId: refId,
              conceptId: concept.id,
              status: "not_taught",
              explanation: "No assessment in prior art search output",
            });
          }
        }
      }

      res.json({ success: true, referenceCount: createdRefs.length });
    } catch (error) {
      console.error("Error searching prior art:", error);
      res.status(500).json({ error: "Failed to search prior art" });
    }
  });

  // Concept recommendation (102/103 check) between step 3 and 4: Gemini gemini-3-pro-preview, temp 1
  app.post("/api/projects/:id/concept-recommendation", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      const [analysis, concepts, priorArtRefs, matrixRows] = await Promise.all([
        storage.getAnalysisByProject(projectId),
        storage.getConceptsByProject(projectId),
        storage.getPriorArtByProject(projectId),
        storage.getMatrixByProject(projectId),
      ]);
      if (!analysis) {
        return res.status(400).json({ error: "No analysis found" });
      }
      const selectedRefs = priorArtRefs.filter((r) => r.selected);
      const refsToUse = selectedRefs.length > 0 ? selectedRefs : priorArtRefs;
      const chassisLevel2 = await extractChassisLevel2Elements(analysis.contextChassisOutput);

      const conceptOrder = [...concepts].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id - b.id);
      const cellByRefConcept = new Map<string, { status: string; explanation?: string | null }>();
      for (const row of matrixRows) {
        cellByRefConcept.set(`${row.referenceId}-${row.conceptId}`, {
          status: row.status,
          explanation: row.explanation,
        });
      }

      const headerConcepts = conceptOrder.map((c, i) => `C${i + 1}: ${c.title}`).join(" | ");
      const matrixLines: string[] = ["Reference | " + headerConcepts];
      for (const ref of refsToUse) {
        const cells = conceptOrder.map((c, i) => {
          const cell = cellByRefConcept.get(`${ref.id}-${c.id}`);
          const status = cell?.status ?? "unknown";
          const expl = cell?.explanation?.trim() ? ` (${cell.explanation})` : "";
          return `${status}${expl}`;
        });
        matrixLines.push(`${ref.title} | ` + cells.join(" | "));
      }
      const priorArtMatrixText = matrixLines.join("\n");

      const result = await runConceptRecommendation({
        problemStatement: analysis.problem ?? "",
        chassisLevel2,
        coreConcepts: conceptOrder.map((c) => ({ id: c.id, title: c.title, description: c.description ?? undefined })),
        priorArtMatrixText,
      });

      await storage.updateAnalysis(projectId, {
        conceptRecommendation: result.recommendation,
        conceptRecommendationJustification: result.justification,
      });

      // Apply recommended concept selection: only recommended concept numbers are selected
      const recommendedSet = new Set(result.recommendedConceptNumbers);
      for (let i = 0; i < conceptOrder.length; i++) {
        const concept = conceptOrder[i];
        const selected = recommendedSet.has(i + 1);
        await storage.updateConcept(concept.id, { selected });
      }

      res.json({ success: true, recommendation: result.recommendation, justification: result.justification });
    } catch (error) {
      console.error("Error running concept recommendation:", error);
      res.status(500).json({ error: "Failed to run concept recommendation" });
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

  // Generate claim (synthesis phase: Gemini gemini-3-pro-preview, temp 1, when Continue on page 4 → step 5)
  app.post("/api/projects/:id/generate-claim", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.id);
      const project = await storage.getProject(projectId);
      const [analysis, concepts, priorArtRefs, matrixRows] = await Promise.all([
        storage.getAnalysisByProject(projectId),
        storage.getConceptsByProject(projectId),
        storage.getPriorArtByProject(projectId),
        storage.getMatrixByProject(projectId),
      ]);

      if (!analysis) {
        return res.status(400).json({ error: "No analysis found" });
      }

      const selectedConcepts = concepts.filter((c) => c.selected);
      if (selectedConcepts.length === 0) {
        return res.status(400).json({ error: "No concepts selected" });
      }

      const selectedRefIds = new Set(priorArtRefs.filter((r) => r.selected).map((r) => r.id));
      const selectedConceptIds = new Set(selectedConcepts.map((c) => c.id));
      const cellByRefConcept = new Map<string, { status: string; explanation?: string | null }>();
      for (const row of matrixRows) {
        if (selectedRefIds.has(row.referenceId) && selectedConceptIds.has(row.conceptId)) {
          cellByRefConcept.set(`${row.referenceId}-${row.conceptId}`, {
            status: row.status,
            explanation: row.explanation,
          });
        }
      }

      const selectedRefs = priorArtRefs.filter((r) => selectedRefIds.has(r.id));
      const conceptOrder = [...selectedConcepts].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id - b.id);
      const headerConcepts = conceptOrder.map((c, i) => `C${i + 1}: ${c.title}`).join(" | ");
      const matrix102103Lines: string[] = ["Reference | " + headerConcepts];
      for (const ref of selectedRefs) {
        const cells = conceptOrder.map((c) => {
          const cell = cellByRefConcept.get(`${ref.id}-${c.id}`);
          const status = cell?.status ?? "unknown";
          const expl = cell?.explanation?.trim() ? ` (${cell.explanation})` : "";
          return `${status}${expl}`;
        });
        matrix102103Lines.push(ref.title + " | " + cells.join(" | "));
      }
      const matrix102103 = matrix102103Lines.join("\n");

      const chassisLevel2 = await extractChassisLevel2Elements(analysis.contextChassisOutput);
      const elementsList = analysis.abstractionLadderOutput ?? "";

      const result = await runSynthesisPhase({
        problemStatement: analysis.problem ?? "",
        chassisLevel2,
        conceptCombination: selectedConcepts.map((c) => ({
          title: c.title,
          description: c.description ?? undefined,
        })),
        matrix102103,
        elementsList,
        summaryOfInvention: analysis.summary ?? "",
      });

      const refinedClaim = await runBluePencil(result.claim, analysis.problem ?? "");

      const existingClaim = await storage.getClaimByProject(projectId);
      if (existingClaim) {
        await storage.updateClaim(projectId, {
          claimText: refinedClaim,
          recommendation: result.strategyNote,
          breadth: project?.claimBreadth || "medium",
          selectedConceptIds: selectedConcepts.map((c) => c.id).join(","),
          version: (existingClaim.version || 1) + 1,
        });
      } else {
        await storage.createClaim({
          projectId,
          claimText: refinedClaim,
          recommendation: result.strategyNote,
          breadth: project?.claimBreadth || "medium",
          selectedConceptIds: selectedConcepts.map((c) => c.id).join(","),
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
