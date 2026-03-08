import type { Express, Request, Response } from "express";
import { createServer, type Server } from "http";
import multer from "multer";
import path from "path";
import fs from "fs/promises";
import { storage } from "./storage";
import {
  runOfficeActionSummary,
  runOfficeActionPriorArtExtraction,
  runOfficeActionResponseSummary,
  runInnovationCoresAudit,
  extractClaimsAsFiled,
} from "./ai";
import { parseDocument } from "./document-parser";
import { insertOfficeResponseProjectSchema } from "@shared/schema";
import { openai } from "./ai/utils";
import {
  buildInnovationCoresChatMessages,
  TABLE_PLAN_DELIMITER,
  applyInnovationCoresTablePlan,
  assessInnovationCoresTableUpdateNeeded,
  type InnovationCoresChatContext,
} from "./ai/innovation-cores-chat";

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

fs.mkdir("./uploads", { recursive: true }).catch(console.error);

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  app.post("/api/log-error", (req: Request, res: Response) => {
    const { message, stack, url, componentStack } = req.body || {};
    console.error("\n[ERROR] Client (browser) error:");
    if (message) console.error("Message:", message);
    if (url) console.error("URL:", url);
    if (stack) console.error("Stack:\n", stack);
    if (componentStack) console.error("Component stack:\n", componentStack);
    res.status(204).end();
  });

  const updateOfficeResponseProjectSchema = insertOfficeResponseProjectSchema.partial();

  app.get("/api/office-response-projects", async (req: Request, res: Response) => {
    try {
      const list = await storage.getAllOfficeResponseProjects();
      res.json(list);
    } catch (error) {
      console.error("Error fetching office response projects:", error);
      res.status(500).json({ error: "Failed to fetch office response projects" });
    }
  });

  app.post("/api/office-response-projects", async (req: Request, res: Response) => {
    try {
      const body = {
        name: (req.body?.name ?? "Untitled Office Response").trim() || "Untitled Office Response",
      };
      const validationResult = insertOfficeResponseProjectSchema.safeParse(body);
      if (!validationResult.success) {
        return res.status(400).json({ error: "Validation failed", details: validationResult.error.issues });
      }
      const project = await storage.createOfficeResponseProject(validationResult.data);
      res.status(201).json(project);
    } catch (error) {
      console.error("Error creating office response project:", error);
      res.status(500).json({ error: "Failed to create office response project" });
    }
  });

  app.get("/api/office-response-projects/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(String(req.params.id), 10);
      const project = await storage.getOfficeResponseProject(id);
      if (!project) return res.status(404).json({ error: "Office response project not found" });
      res.json(project);
    } catch (error) {
      console.error("Error fetching office response project:", error);
      res.status(500).json({ error: "Failed to fetch office response project" });
    }
  });

  app.patch("/api/office-response-projects/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(String(req.params.id), 10);
      const existing = await storage.getOfficeResponseProject(id);
      if (!existing) return res.status(404).json({ error: "Office response project not found" });
      const validationResult = updateOfficeResponseProjectSchema.safeParse(req.body);
      if (!validationResult.success) {
        return res.status(400).json({ error: "Validation failed", details: validationResult.error.issues });
      }
      const project = await storage.updateOfficeResponseProject(id, validationResult.data);
      if (!project) return res.status(404).json({ error: "Office response project not found" });
      res.json(project);
    } catch (error) {
      console.error("Error updating office response project:", error);
      res.status(500).json({ error: "Failed to update office response project" });
    }
  });

  app.delete("/api/office-response-projects/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(String(req.params.id), 10);
      const existing = await storage.getOfficeResponseProject(id);
      if (!existing) return res.status(404).json({ error: "Office response project not found" });
      await storage.deleteOfficeResponseProject(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting office response project:", error);
      res.status(500).json({ error: "Failed to delete office response project" });
    }
  });

  app.get("/api/office-response-projects/:id/files", async (req: Request, res: Response) => {
    try {
      const id = parseInt(String(req.params.id), 10);
      const project = await storage.getOfficeResponseProject(id);
      if (!project) return res.status(404).json({ error: "Office response project not found" });
      const documentType = req.query.documentType as string | undefined;
      const files = await storage.getFilesByOfficeResponseProject(id, documentType);
      res.json(files);
    } catch (error) {
      console.error("Error fetching office response files:", error);
      res.status(500).json({ error: "Failed to fetch files" });
    }
  });

  app.post("/api/office-response-projects/:id/files", upload.array("files", 10), async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(String(req.params.id), 10);
      const project = await storage.getOfficeResponseProject(projectId);
      if (!project) return res.status(404).json({ error: "Office response project not found" });
      const documentType = req.body?.documentType === "filed_application" ? "filed_application" : "office_action";
      const uploadedFiles = req.files as Express.Multer.File[];
      if (!uploadedFiles || uploadedFiles.length === 0) {
        return res.status(400).json({ error: "No files uploaded" });
      }
      const createdFiles = await Promise.all(
        uploadedFiles.map(async (file) => {
          const parseResult = await parseDocument(file.path, file.mimetype);
          const content = parseResult.content;
          const parseError = parseResult.error;
          return storage.createOfficeResponseFile({
            officeResponseProjectId: projectId,
            documentType,
            filename: file.filename,
            originalName: file.originalname,
            mimeType: file.mimetype,
            size: file.size,
            selected: true,
            content: content || `[Could not extract text: ${parseError || "Unknown error"}]`,
          });
        })
      );
      res.status(201).json(createdFiles);
    } catch (error) {
      console.error("Error uploading office response files:", error);
      res.status(500).json({ error: "Failed to upload files" });
    }
  });

  app.patch("/api/office-response-projects/:projectId/files/:fileId", async (req: Request, res: Response) => {
    try {
      const fileId = parseInt(String(req.params.fileId), 10);
      const file = await storage.updateOfficeResponseFile(fileId, req.body);
      if (!file) return res.status(404).json({ error: "File not found" });
      res.json(file);
    } catch (error) {
      console.error("Error updating office response file:", error);
      res.status(500).json({ error: "Failed to update file" });
    }
  });

  app.delete("/api/office-response-projects/:projectId/files/:fileId", async (req: Request, res: Response) => {
    try {
      const fileId = parseInt(String(req.params.fileId), 10);
      await storage.deleteOfficeResponseFile(fileId);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting office response file:", error);
      res.status(500).json({ error: "Failed to delete file" });
    }
  });

  app.post("/api/office-response-projects/:id/extract-prior-art", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(String(req.params.id), 10);
      const project = await storage.getOfficeResponseProject(projectId);
      if (!project) return res.status(404).json({ error: "Office response project not found" });
      const files = await storage.getFilesByOfficeResponseProject(projectId, "office_action");
      const toUse = files.filter((f) => f.selected);
      const list = toUse.length > 0 ? toUse : files;
      const parts: string[] = [];
      for (const f of list) {
        const c = f.content?.trim();
        if (c && !c.startsWith("[Could not extract text:") && !c.startsWith("[Unsupported file type:")) {
          parts.push(c);
        }
      }
      const combined = parts.join("\n\n---\n\n");
      if (!combined.trim()) {
        return res.status(400).json({
          error: "No readable text in uploaded files. Upload a PDF or document with extractable text.",
        });
      }
      const prior_art = await runOfficeActionPriorArtExtraction(combined);
      await storage.updateOfficeResponseProject(projectId, { extractedPriorArt: prior_art });
      res.json({ prior_art });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error("Error running office action prior art extraction:", error);
      if (msg.includes("timed out") || msg.includes("timeout")) {
        return res.status(504).json({ error: "Request timed out. Try again or use a shorter document." });
      }
      res.status(500).json({ error: msg || "Failed to extract prior art" });
    }
  });

  app.post("/api/office-response-projects/:id/summarize", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(String(req.params.id), 10);
      const project = await storage.getOfficeResponseProject(projectId);
      if (!project) return res.status(404).json({ error: "Office response project not found" });
      const files = await storage.getFilesByOfficeResponseProject(projectId, "office_action");
      const toUse = files.filter((f) => f.selected);
      const list = toUse.length > 0 ? toUse : files;
      const parts: string[] = [];
      for (const f of list) {
        const c = f.content?.trim();
        if (c && !c.startsWith("[Could not extract text:") && !c.startsWith("[Unsupported file type:")) {
          parts.push(c);
        }
      }
      const combined = parts.join("\n\n---\n\n");
      if (!combined.trim()) {
        return res.status(400).json({
          error: "No readable text in uploaded files. Upload a PDF or document with extractable text, or the extraction failed for all files.",
        });
      }
      const summary = await runOfficeActionSummary(combined);
      res.json({ summary });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error("Error running office action summary:", error);
      if (msg.includes("timed out") || msg.includes("timeout")) {
        return res.status(504).json({ error: "Request timed out. The model is still processing; try again or use a shorter document." });
      }
      res.status(500).json({ error: msg || "Failed to run summary" });
    }
  });

  app.post("/api/office-response-projects/:id/summary", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(String(req.params.id), 10);
      const project = await storage.getOfficeResponseProject(projectId);
      if (!project) return res.status(404).json({ error: "Office response project not found" });

      const priorArtList = project.extractedPriorArt ?? [];
      const priorArt = priorArtList.map((ref) => ({
        is_patent: ref.is_patent,
        patent_number: ref.patent_number ?? null,
        reference_link: ref.reference_link,
        reference_title: ref.reference_title,
        reference_summary: ref.reference_summary,
      }));

      const oaFiles = await storage.getFilesByOfficeResponseProject(projectId, "office_action");
      const oaSelected = oaFiles.filter((f) => f.selected);
      const oaList = oaSelected.length > 0 ? oaSelected : oaFiles;
      const oaParts: string[] = [];
      for (const f of oaList) {
        const c = f.content?.trim();
        if (c && !c.startsWith("[Could not extract text:") && !c.startsWith("[Unsupported file type:")) {
          oaParts.push(c);
        }
      }
      const officeActionText = oaParts.join("\n\n---\n\n");
      if (!officeActionText.trim()) {
        return res.status(400).json({
          error: "No readable office action text. Upload and extract the office action first.",
        });
      }

      const filedFiles = await storage.getFilesByOfficeResponseProject(projectId, "filed_application");
      const filedSelected = filedFiles.filter((f) => f.selected);
      const filedList = filedSelected.length > 0 ? filedSelected : filedFiles;
      const filedParts: string[] = [];
      for (const f of filedList) {
        const c = f.content?.trim();
        if (c && !c.startsWith("[Could not extract text:") && !c.startsWith("[Unsupported file type:")) {
          filedParts.push(c);
        }
      }
      const filedApplicationText = filedParts.join("\n\n---\n\n");

      const [summaryRaw, claimsAsFiled] = await Promise.all([
        runOfficeActionResponseSummary({
          priorArt,
          officeActionText,
          filedApplicationText,
        }),
        filedApplicationText.trim()
          ? extractClaimsAsFiled(filedApplicationText)
          : Promise.resolve("No filed application text provided."),
      ]);

      let summary = summaryRaw;
      const parts = summary.split(/\*\*Claims Rejected:\*\*/);
      if (parts.length > 1) {
        summary =
          parts[0] +
          parts
            .slice(1)
            .map((p) => "\n\n---\n\n" + "**Claims Rejected:**" + p)
            .join("");
      }
      await storage.updateOfficeResponseProject(projectId, {
        officeResponseSummary: summary,
        claimsAsFiled: claimsAsFiled || null,
      });
      res.json({ summary, claimsAsFiled: claimsAsFiled || null });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error("Error running office action response summary:", error);
      if (msg.includes("timed out") || msg.includes("timeout")) {
        return res.status(504).json({ error: "Request timed out. Try again or use shorter documents." });
      }
      res.status(500).json({ error: msg || "Failed to generate summary" });
    }
  });

  app.post("/api/office-response-projects/:id/generate-innovation-cores", async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(String(req.params.id), 10);
      const project = await storage.getOfficeResponseProject(projectId);
      if (!project) return res.status(404).json({ error: "Office response project not found" });

      const filedFiles = await storage.getFilesByOfficeResponseProject(projectId, "filed_application");
      const filedSelected = filedFiles.filter((f) => f.selected);
      const filedList = filedSelected.length > 0 ? filedSelected : filedFiles;
      const filedParts: string[] = [];
      for (const f of filedList) {
        const c = f.content?.trim();
        if (c && !c.startsWith("[Could not extract text:") && !c.startsWith("[Unsupported file type:")) {
          filedParts.push(c);
        }
      }
      const specificationText = filedParts.join("\n\n---\n\n");
      if (!specificationText.trim()) {
        return res.status(400).json({
          error: "No filed application text. Upload the application as filed in the Filed Application step first.",
        });
      }

      let commercialDescriptions = "";
      try {
        const raw = project.commercialApplicationsProducts?.trim();
        if (raw) {
          const arr = JSON.parse(raw) as unknown;
          if (Array.isArray(arr)) {
            commercialDescriptions = arr
              .filter(
                (x): x is { title?: string; description?: string } =>
                  x != null && typeof x === "object" && "title" in x
              )
              .map((x: { title?: string; description?: string }) => {
                const t = (x.title ?? "").trim();
                const d = (x.description ?? "").trim();
                return t ? (d ? `${t}: ${d}` : t) : d;
              })
              .filter(Boolean)
              .join("\n\n");
          }
        }
      } catch {
        commercialDescriptions = String(project.commercialApplicationsProducts ?? "");
      }

      const problemStatement = project.problemStatement?.trim() ?? "";
      const coreInventionValue = project.coreInventionValue?.trim() ?? "";

      const technical_aspects = await runInnovationCoresAudit({
        specificationText,
        commercialDescriptions,
        problemStatement,
        coreInventionValue,
      });
      await storage.updateOfficeResponseProject(projectId, { innovationCoresTable: technical_aspects });
      res.json({ technical_aspects });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error("Error generating innovation cores:", error);
      if (msg.includes("timed out") || msg.includes("timeout")) {
        return res.status(504).json({ error: "Request timed out. Try again or use shorter documents." });
      }
      res.status(500).json({ error: msg || "Failed to generate innovation cores" });
    }
  });

  const officeResponseChatBase = "/api/office-response-projects/:projectId/conversations";
  app.get(officeResponseChatBase, async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(String(req.params.projectId), 10);
      const list = await storage.getAllOfficeResponseConversations(projectId);
      res.json(list);
    } catch (error) {
      console.error("Error fetching office response conversations:", error);
      res.status(500).json({ error: "Failed to fetch conversations" });
    }
  });

  app.post(officeResponseChatBase, async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(String(req.params.projectId), 10);
      const project = await storage.getOfficeResponseProject(projectId);
      if (!project) return res.status(404).json({ error: "Office response project not found" });
      const { title } = req.body || {};
      const conversation = await storage.createOfficeResponseConversation({
        officeResponseProjectId: projectId,
        title: typeof title === "string" && title.trim() ? title.trim() : "New Chat",
      });
      res.status(201).json(conversation);
    } catch (error) {
      console.error("Error creating office response conversation:", error);
      res.status(500).json({ error: "Failed to create conversation" });
    }
  });

  app.get(`${officeResponseChatBase}/:id`, async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(String(req.params.projectId), 10);
      const id = parseInt(String(req.params.id), 10);
      const conversation = await storage.getOfficeResponseConversation(id);
      if (!conversation || conversation.officeResponseProjectId !== projectId) {
        return res.status(404).json({ error: "Conversation not found" });
      }
      const messages = await storage.getOfficeResponseMessagesByConversation(id);
      res.json({ ...conversation, messages });
    } catch (error) {
      console.error("Error fetching office response conversation:", error);
      res.status(500).json({ error: "Failed to fetch conversation" });
    }
  });

  app.patch(`${officeResponseChatBase}/:id`, async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(String(req.params.projectId), 10);
      const id = parseInt(String(req.params.id), 10);
      const conversation = await storage.getOfficeResponseConversation(id);
      if (!conversation || conversation.officeResponseProjectId !== projectId) {
        return res.status(404).json({ error: "Conversation not found" });
      }
      const { title } = req.body || {};
      const updated = await storage.updateOfficeResponseConversation(
        id,
        typeof title === "string" && title.trim() ? { title: title.trim() } : {}
      );
      if (!updated) return res.status(404).json({ error: "Conversation not found" });
      res.json(updated);
    } catch (error) {
      console.error("Error updating office response conversation:", error);
      res.status(500).json({ error: "Failed to update conversation" });
    }
  });

  app.delete(`${officeResponseChatBase}/:id`, async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(String(req.params.projectId), 10);
      const id = parseInt(String(req.params.id), 10);
      const conversation = await storage.getOfficeResponseConversation(id);
      if (!conversation || conversation.officeResponseProjectId !== projectId) {
        return res.status(404).json({ error: "Conversation not found" });
      }
      await storage.deleteOfficeResponseConversation(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting office response conversation:", error);
      res.status(500).json({ error: "Failed to delete conversation" });
    }
  });

  app.post(`${officeResponseChatBase}/:id/messages`, async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(String(req.params.projectId), 10);
      const conversationId = parseInt(String(req.params.id), 10);
      const { content } = req.body || {};
      const conversation = await storage.getOfficeResponseConversation(conversationId);
      if (!conversation || conversation.officeResponseProjectId !== projectId) {
        return res.status(404).json({ error: "Conversation not found" });
      }
      const project = await storage.getOfficeResponseProject(projectId);
      if (!project) return res.status(404).json({ error: "Project not found" });

      const filedFiles = await storage.getFilesByOfficeResponseProject(projectId, "filed_application");
      const filedList = filedFiles.filter((f) => f.selected).length > 0 ? filedFiles.filter((f) => f.selected) : filedFiles;
      const filedParts: string[] = [];
      for (const f of filedList) {
        const c = f.content?.trim();
        if (c && !c.startsWith("[Could not extract text:") && !c.startsWith("[Unsupported file type:")) filedParts.push(c);
      }
      const filedApplicationText = filedParts.join("\n\n---\n\n");
      let commercialDescriptions = "";
      try {
        const raw = project.commercialApplicationsProducts?.trim();
        if (raw) {
          const arr = JSON.parse(raw) as unknown;
          if (Array.isArray(arr)) {
            commercialDescriptions = arr
              .filter((x: unknown): x is { title?: string; description?: string } => x != null && typeof x === "object" && "title" in x)
              .map((x) => {
                const t = (x.title ?? "").trim();
                const d = (x.description ?? "").trim();
                return t ? (d ? `${t}: ${d}` : t) : d;
              })
              .filter(Boolean)
              .join("\n\n");
          }
        }
      } catch {
        commercialDescriptions = String(project.commercialApplicationsProducts ?? "");
      }
      const innovationCoresTable = Array.isArray(project.innovationCoresTable) ? project.innovationCoresTable : [];
      const context: InnovationCoresChatContext = {
        filedApplicationText,
        commercialDescriptions,
        problemStatement: project.problemStatement?.trim() ?? "",
        coreInventionValue: project.coreInventionValue?.trim() ?? "",
        innovationCoresTable,
      };

      await storage.createOfficeResponseMessage({
        conversationId,
        role: "user",
        content: typeof content === "string" ? content : "",
      });
      const dbMessages = await storage.getOfficeResponseMessagesByConversation(conversationId);
      const conversationMessages = dbMessages.slice(0, -1).map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      }));

      const tableUpdateRequired = await assessInnovationCoresTableUpdateNeeded(typeof content === "string" ? content : "");

      const messages = buildInnovationCoresChatMessages(
        context,
        conversationMessages,
        typeof content === "string" ? content : "",
        { tableUpdateRequired }
      );

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      const stream = await openai.chat.completions.create({
        model: "gpt-4.1",
        messages,
        stream: true,
        temperature: 1,
        max_tokens: 8192,
      });

      let fullContent = "";
      let sentVisibleLength = 0;
      let tableUpdateStartedSent = false;

      const getVisibleEnd = (content: string, delimiter: string): number => {
        const idx = content.indexOf(delimiter);
        if (idx !== -1) return idx;
        let maxPrefixLen = 0;
        for (let len = 1; len <= Math.min(content.length, delimiter.length); len++) {
          if (delimiter.startsWith(content.slice(content.length - len))) {
            maxPrefixLen = len;
          }
        }
        return content.length - maxPrefixLen;
      };

      for await (const chunk of stream) {
        const text = chunk.choices[0]?.delta?.content ?? "";
        if (text) {
          fullContent += text;
          const visibleEnd = getVisibleEnd(fullContent, TABLE_PLAN_DELIMITER);
          const visible = fullContent.slice(0, visibleEnd);

          if (fullContent.indexOf(TABLE_PLAN_DELIMITER) !== -1 && !tableUpdateStartedSent) {
            tableUpdateStartedSent = true;
            res.write(`data: ${JSON.stringify({ table_update_started: true })}\n\n`);
          }

          if (visible.length > sentVisibleLength) {
            const toSend = visible.slice(sentVisibleLength);
            res.write(`data: ${JSON.stringify({ content: toSend })}\n\n`);
            sentVisibleLength = visible.length;
          }
        }
      }

      const delimiterIdx = fullContent.indexOf(TABLE_PLAN_DELIMITER);
      const reply = delimiterIdx !== -1 ? fullContent.slice(0, delimiterIdx).trim() : fullContent.trim();
      await storage.createOfficeResponseMessage({
        conversationId,
        role: "assistant",
        content: reply,
      });

      let tableUpdated = false;
      let technical_aspects: InnovationCoresChatContext["innovationCoresTable"] = innovationCoresTable;
      if (delimiterIdx !== -1) {
        const afterDelimiter = fullContent.slice(delimiterIdx + TABLE_PLAN_DELIMITER.length).trim();
        try {
          const parsed = JSON.parse(afterDelimiter) as unknown;
          if (Array.isArray(parsed) && parsed.length > 0) {
            const plan = parsed.filter(
              (x: unknown) =>
                x != null &&
                typeof x === "object" &&
                typeof (x as { op?: string }).op === "string" &&
                ["add", "update", "delete"].includes((x as { op: string }).op)
            );
            if (plan.length > 0) {
              technical_aspects = await applyInnovationCoresTablePlan(innovationCoresTable, plan);
              await storage.updateOfficeResponseProject(projectId, { innovationCoresTable: technical_aspects });
              tableUpdated = true;
            }
          }
        } catch {
          // ignore
        }
      }

      res.write(`data: ${JSON.stringify({ done: true, table_updated: tableUpdated, technical_aspects })}\n\n`);
      res.end();
    } catch (error) {
      console.error("Error sending office response chat message:", error);
      if (res.headersSent) {
        res.write(`data: ${JSON.stringify({ error: "Failed to send message" })}\n\n`);
        res.end();
      } else {
        res.status(500).json({ error: "Failed to send message" });
      }
    }
  });

  return httpServer;
}
