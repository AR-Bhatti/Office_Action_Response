/**
 * Document analysis: only the Existing Problem prompt runs after Upload Documents.
 * No State of the Art (foundational basis) or concepts are generated here.
 * Uses GOOGLE_API_KEY and @google/genai (no Replit / AI_INTEGRATIONS_* required).
 */

import { openai } from "./utils";

/** Prompt used after Upload Documents: background/problem only, Gemini, temp 0.3. */
const BACKGROUND_PROBLEM_INSTRUCTION = `Based on "invention" below, public information, and academic / scientific publications explain the background of the problem and challenges with existing approaches. Do not mention the actual invention in your response. Also, do not begin with "The background of the problem." Instead, just start describing the problem. Your response should be a single, concise paragraph. Return the response in English language.`;

/** Prompt used after Upload Documents: invention description, Gemini, temp 0.3. Run in parallel with problem prompt. */
const INVENTION_DESCRIPTION_INSTRUCTION = `Based on "invention" below, explain the technical features of the invention. Do not begin with "The Invention is." Instead, just start explaining the invention. Do not use marketing language, just explain in clear, straightforward terms. Your response should be a single, concise paragraph. Return the response in English language.`;

/** Timeout and retry for Gemini to avoid long hangs and handle 503 / fetch failures. */
const GEMINI_TIMEOUT_MS = 120_000; // 2 min for normal calls
const GEMINI_PDF_EXTRACT_TIMEOUT_MS = 360_000; // 6 min for PDF text extraction
const GEMINI_WEB_SEARCH_TIMEOUT_MS = 180_000; // 3 min for prior-art (web search is slower)
const GEMINI_MAX_RETRIES = 3;
const GEMINI_INITIAL_RETRY_DELAY_MS = 3000;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} request timed out after ${ms / 1000}s`)), ms)
    ),
  ]);
}

function isRetryableGeminiError(err: unknown): boolean {
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    if (msg.includes("timed out") || msg.includes("timeout")) return true;
    if (msg.includes("no response from gemini")) return true;
    if (msg.includes("fetch failed") || msg.includes("econnreset") || msg.includes("etimedout")) return true;
    if (msg.includes("503") || msg.includes("unavailable") || msg.includes("high demand")) return true;
  }
  const status = (err as { status?: number })?.status;
  if (status === 503 || status === 429) return true;
  return false;
}

async function withRetry<T>(
  fn: () => Promise<T>,
  options: { maxRetries: number; label: string; timeoutMs: number }
): Promise<T> {
  const { maxRetries, label, timeoutMs } = options;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await withTimeout(fn(), timeoutMs, label);
    } catch (e) {
      lastErr = e;
      if (attempt < maxRetries && isRetryableGeminiError(e)) {
        const delay = GEMINI_INITIAL_RETRY_DELAY_MS * Math.pow(2, attempt);
        console.warn(
          `[Gemini] ${label} attempt ${attempt + 1} failed (retryable), retrying in ${delay}ms:`,
          e instanceof Error ? e.message : String(e)
        );
        await new Promise((r) => setTimeout(r, delay));
      } else {
        throw e;
      }
    }
  }
  throw lastErr;
}

async function callGeminiOnce(prompt: string, temperature: number): Promise<string> {
  const apiKey = process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Analysis step requires GOOGLE_API_KEY. Get a key at https://aistudio.google.com/apikey and add it to .env"
    );
  }
  const { GoogleGenAI } = await import("@google/genai");
  const genai = new GoogleGenAI({ apiKey });
  const response = await genai.models.generateContent({
    model: "gemini-3-pro-preview",
    contents: prompt,
    config: { temperature },
  });
  const content = response.text?.trim();
  if (!content) throw new Error("No response from Gemini");
  return content;
}

async function callGemini(prompt: string, temperature = 0.3): Promise<string> {
  return withRetry(() => callGeminiOnce(prompt, temperature), {
    maxRetries: GEMINI_MAX_RETRIES,
    label: "Gemini",
    timeoutMs: GEMINI_TIMEOUT_MS,
  });
}

/** Call Gemini with a single PDF as inline data (no web search). Used for PDF text extraction when pdf-parse fails. */
async function callGeminiWithPdfOnce(
  prompt: string,
  pdfBase64: string,
  mimeType: string,
  temperature: number
): Promise<string> {
  const apiKey = process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "PDF text extraction requires GOOGLE_API_KEY. Get a key at https://aistudio.google.com/apikey and add it to .env"
    );
  }
  const { GoogleGenAI } = await import("@google/genai");
  const genai = new GoogleGenAI({ apiKey });
  const response = await genai.models.generateContent({
    model: "gemini-3-pro-preview",
    contents: [
      { text: prompt },
      { inlineData: { mimeType: mimeType || "application/pdf", data: pdfBase64 } },
    ],
    config: { temperature },
  });
  let content = response.text?.trim();
  if (!content) {
    const cand = response.candidates?.[0];
    const parts = cand?.content?.parts;
    if (parts?.length) {
      const textParts = parts
        .filter((p: { text?: string }) => p.text)
        .map((p: { text?: string }) => p.text as string);
      if (textParts.length) content = textParts.join("\n").trim();
    }
  }
  if (!content) throw new Error("No response from Gemini for PDF text extraction");
  return content;
}

const PDF_EXTRACT_PROMPT = `Extract all text from this PDF document. Preserve structure (headings, paragraphs, lists) as much as possible. Output only the extracted text, with no commentary, no markdown formatting, and no "Here is the text" preamble.`;

const OPENAI_PDF_EXTRACT_TIMEOUT_MS = 300_000; // 5 min for long PDFs
const OPENAI_PDF_EXTRACT_MODEL = "gpt-4o"; // vision + PDF support

/**
 * Extract text from a PDF using OpenAI Responses API (vision/PDF).
 * Use extractTextFromPdfWithGemini as fallback when OpenAI is unavailable.
 */
export async function extractTextFromPdfWithOpenAI(buffer: Buffer, filename?: string): Promise<string> {
  const base64 = buffer.toString("base64");
  const fileData = `data:application/pdf;base64,${base64}`;
  const response = await withTimeout(
    (async () => {
      const res = await openai.responses.create({
        model: OPENAI_PDF_EXTRACT_MODEL,
        input: [
          {
            role: "user" as const,
            content: [
              { type: "input_file" as const, file_data: fileData, filename: filename || "document.pdf" },
              { type: "input_text" as const, text: PDF_EXTRACT_PROMPT },
            ],
          },
        ],
      });
      const text = res.output_text?.trim();
      if (!text) throw new Error("No response from OpenAI for PDF text extraction");
      return text;
    })(),
    OPENAI_PDF_EXTRACT_TIMEOUT_MS,
    "PDF text extraction (OpenAI)"
  );
  return response;
}

const GPT41_VERBATIM_SYSTEM = "Extract 100% of the text from this uploaded file (verbatim).";
const GPT41_VERBATIM_TIMEOUT_MS = 600_000; // 10 min for long PDFs

/**
 * Extract 100% of text from a PDF using GPT 4.1: system message only, user message is just the file.
 * Used for debugging / preview. Logs full output to terminal when logToTerminal is true.
 */
export async function extractTextFromPdfWithGPT41Verbatim(
  buffer: Buffer,
  filename: string,
  options?: { logToTerminal?: boolean }
): Promise<string> {
  const base64 = buffer.toString("base64");
  const fileData = `data:application/pdf;base64,${base64}`;
  const res = await withTimeout(
    (async () => {
      return await openai.responses.create({
        model: "gpt-4.1",
        instructions: GPT41_VERBATIM_SYSTEM,
        input: [
          {
            role: "user" as const,
            content: [{ type: "input_file" as const, file_data: fileData, filename: filename || "document.pdf" }],
          },
        ],
        temperature: 0.1,
        max_output_tokens: 32768,
      });
    })(),
    GPT41_VERBATIM_TIMEOUT_MS,
    "PDF verbatim extraction (GPT-4.1)"
  );
  const text = res.output_text?.trim() ?? "";
  if (options?.logToTerminal !== false) {
    console.log("\n---------- [GPT-4.1 Verbatim PDF extraction] Full output ----------");
    console.log(text || "(empty)");
    console.log("---------- [GPT-4.1 Verbatim PDF extraction] End output ----------\n");
  }
  return text;
}

/**
 * Extract text from a PDF using Gemini when standard parsing (pdf-parse) fails (e.g. image-based PDF).
 * Call this at upload time so the stored content is plain text and later steps (e.g. prior-art extraction) are fast.
 */
export async function extractTextFromPdfWithGemini(buffer: Buffer, mimeType: string): Promise<string> {
  const base64 = buffer.toString("base64");
  return withRetry(
    () =>
      withTimeout(
        callGeminiWithPdfOnce(PDF_EXTRACT_PROMPT, base64, mimeType || "application/pdf", 0.1),
        GEMINI_PDF_EXTRACT_TIMEOUT_MS,
        "PDF text extraction (Gemini)"
      ),
    { maxRetries: GEMINI_MAX_RETRIES, label: "PDF text extraction", timeoutMs: GEMINI_PDF_EXTRACT_TIMEOUT_MS }
  );
}

async function callGeminiWithWebSearchOnce(prompt: string, temperature: number): Promise<string> {
  const apiKey = process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Prior art search requires GOOGLE_API_KEY. Get a key at https://aistudio.google.com/apikey and add it to .env"
    );
  }
  const { GoogleGenAI } = await import("@google/genai");
  const genai = new GoogleGenAI({ apiKey });
  const response = await genai.models.generateContent({
    model: "gemini-3-pro-preview",
    contents: prompt,
    config: { temperature, tools: [{ googleSearch: {} }] },
  });
  const content = response.text?.trim();
  if (!content) throw new Error("No response from Gemini");
  return content;
}

/** Calls Gemini with Google Search grounding. Use for prior art so the model can find real patent publication numbers. */
async function callGeminiWithWebSearch(prompt: string, temperature: number): Promise<string> {
  return withRetry(() => callGeminiWithWebSearchOnce(prompt, temperature), {
    maxRetries: GEMINI_MAX_RETRIES,
    label: "Gemini (prior-art)",
    timeoutMs: GEMINI_WEB_SEARCH_TIMEOUT_MS,
  });
}

/** Calls Perplexity Chat Completions (web-grounded). Use for prior art so results use live search via Perplexity, not training data. */
async function callPerplexity(prompt: string, temperature = 0.3): Promise<string> {
  const apiKey = process.env.PERPLEXITY_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Prior art search requires PERPLEXITY_API_KEY. Get a key at https://www.perplexity.ai/settings/api and add it to .env"
    );
  }
  if (process.env.DEBUG_PRIOR_ART) {
    console.debug("[prior-art] Calling Perplexity, prompt length:", prompt.length);
  }
  const res = await fetch("https://api.perplexity.ai/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "sonar",
      messages: [{ role: "user", content: prompt }],
      temperature,
      max_tokens: 8192,
    }),
  });
  if (!res.ok) {
    const err = await res.text();
    if (process.env.DEBUG_PRIOR_ART) console.debug("[prior-art] Perplexity error body:", err.slice(0, 500));
    throw new Error(`Perplexity API error ${res.status}: ${err || res.statusText}`);
  }
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: { total_tokens?: number } };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (process.env.DEBUG_PRIOR_ART) {
    console.debug("[prior-art] Perplexity OK, response length:", content?.length ?? 0, "tokens:", data.usage?.total_tokens ?? "?");
  }
  if (!content) throw new Error("No response from Perplexity");
  return content;
}

/**
 * Generates the Existing Problem text from selected invention documents using Gemini.
 * Used when moving from Upload Documents to Analysis; runs in parallel with generateInventionDescription.
 */
export async function generateProblemBackground(documentContent: string): Promise<string> {
  const prompt = `${BACKGROUND_PROBLEM_INSTRUCTION}\n\nInvention:\n\n${documentContent}`;
  console.log("[AI Document Analysis - Problem Background] --- PROMPT ---\n", prompt);
  const raw = await callGemini(prompt);
  console.log("[AI Document Analysis - Problem Background] --- RAW RESPONSE ---\n", raw);
  return raw;
}

/**
 * Generates the Invention Description (technical features) from selected invention documents using Gemini.
 * Used when moving from Upload Documents to Analysis; runs in parallel with generateProblemBackground.
 */
export async function generateInventionDescription(documentContent: string): Promise<string> {
  const prompt = `${INVENTION_DESCRIPTION_INSTRUCTION}\n\nInvention:\n\n${documentContent}`;
  console.log("[AI Document Analysis - Invention Description] --- PROMPT ---\n", prompt);
  const raw = await callGemini(prompt);
  console.log("[AI Document Analysis - Invention Description] --- RAW RESPONSE ---\n", raw);
  return raw;
}

/** Decomposition task: run after problem and invention description, before Analysis page is shown. Temp 1. */
const DECOMPOSITION_TASK = `Task: Decompose the invention described in the documents_summary into a set of core concepts using the process below.

Process: 
Step 1: List All Components: Go through the disclosure line-by-line. List every physical component, method step, or functional module mentioned.

Step 2: Tag Each Component: Assign one of the following tags to each item in your list:
	- [Essential]: The invention simply cannot work without this (e.g., the engine in a car)
	- [Novel]: This feature appears to be the "secret sauce" that is different from the status quo. (Note: A feature can be both Essential and Novel).
	- [Context]: Necessary for the setting but not the invention itself (e.g., the road for a car tire patent).
	- [Embodiment]: A specific version or flavor of a feature (e.g., "Red LED" when "Light Source" is the concept).

Step 3: The "Eraser Test": For every [Essential] or [Novel] feature, mentally "erase" it from the invention. Does the invention still solve the problem identified in Phase 1?
	- If **YES**: Demote the feature to [Embodiment] or [Optional].
	- If **NO**: It is a Core Concept.

Step 4: Re-generate the table from step 2, with every component listed as either Essential, Novel, Context, Embodiment, or Optional based on the results of the Eraser test.
Step 5: Generate the invention's core concepts

OUTPUTS:
Core Concepts list with description / explanation
Table from step 4`;

/**
 * Runs the core-concepts decomposition prompt (gemini-3-pro-preview, temp 1).
 * Call after problem and invention description are available; uses them plus document content.
 */
export async function generateCoreConceptsDecomposition(
  problemStatement: string,
  inventionDescription: string,
  documentContent: string
): Promise<string> {
  const prompt = `${DECOMPOSITION_TASK}

The inputs should be:

Problem Statement:
${problemStatement}

Invention Description:
${inventionDescription}

Invention Documents:
${documentContent}`;

  console.log("[AI Document Analysis - Core Concepts Decomposition] --- PROMPT ---\n", prompt);
  const raw = await callGemini(prompt, 1);
  console.log("[AI Document Analysis - Core Concepts Decomposition] --- RAW RESPONSE ---\n", raw);
  return raw;
}

/** Structured output from decomposition: core concepts and elements classification table. */
export type CoreConceptFromDecomposition = { title: string; description?: string };
export type ElementsTableRow = { component: string; tag: string };

const EXTRACT_STRUCTURED_PROMPT = `You are given a decomposition output from an invention analysis. Extract exactly two things as a single JSON object:

1. coreConcepts: an array of objects, each with "title" (string) and "description" (string, optional). These are the invention's core concepts from the decomposition (Step 5 / Core Concepts list). Include every core concept with a short title and its description or explanation.

2. elementsTable: an array of objects, each with "component" (string) and "tag" (string). The tag must be exactly one of: Essential, Novel, Context, Embodiment, Optional. These are from the elements classification table (Step 4). Include every row: component name and its tag.

Return ONLY valid JSON, no markdown or other text. Example format:
{"coreConcepts":[{"title":"...","description":"..."}],"elementsTable":[{"component":"...","tag":"Essential"}]}

Decomposition output to parse:
`;

/**
 * Extracts core concepts and elements classification table from decomposition text using Gemini.
 * Returns empty arrays if extraction fails.
 */
export async function extractStructuredDecomposition(
  decompositionText: string
): Promise<{ coreConcepts: CoreConceptFromDecomposition[]; elementsTable: ElementsTableRow[] }> {
  if (!decompositionText?.trim()) {
    return { coreConcepts: [], elementsTable: [] };
  }
  try {
    const prompt = EXTRACT_STRUCTURED_PROMPT + decompositionText;
    console.log("[AI Document Analysis - Extract Structured Decomposition] --- PROMPT ---\n", prompt);
    const raw = await callGemini(prompt, 0.2);
    console.log("[AI Document Analysis - Extract Structured Decomposition] --- RAW RESPONSE ---\n", raw);
    const jsonStr = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    const parsed = JSON.parse(jsonStr) as {
      coreConcepts?: { title?: string; description?: string }[];
      elementsTable?: { component?: string; tag?: string }[];
    };
    const coreConcepts: CoreConceptFromDecomposition[] = Array.isArray(parsed.coreConcepts)
      ? parsed.coreConcepts
          .filter((c) => c && typeof c.title === "string")
          .map((c) => ({ title: String(c.title).trim(), description: c.description ? String(c.description).trim() : undefined }))
      : [];
    const validTags = new Set(["Essential", "Novel", "Context", "Embodiment", "Optional"]);
    const elementsTable: ElementsTableRow[] = Array.isArray(parsed.elementsTable)
      ? parsed.elementsTable
          .filter((r) => r && typeof r.component === "string")
          .map((r) => ({
            component: String(r.component).trim(),
            tag: validTags.has(String(r.tag).trim()) ? String(r.tag).trim() : "Optional",
          }))
      : [];
    const result = { coreConcepts, elementsTable };
    console.log("[AI Document Analysis - Extract Structured Decomposition] --- PARSED RESULT ---\n", JSON.stringify(result, null, 2));
    return result;
  } catch {
    return { coreConcepts: [], elementsTable: [] };
  }
}

/** Abstraction ladder process: run when leaving Analysis step (regardless of prior art). */
const ABSTRACTION_LADDER_TASK = `Process:

Step 1: Break each Core Concept down into its raw physical or logical components. Do not worry about flow yet; just list the parts.
Example scenario: The Core Concept is "Unlocking a door using facial recognition on an iPhone."
Deconstruction List:
- iPhone 15 Pro Max
- Front-facing TrueDepth Camera
- Infrared dot projector
- User's face
- Neural Engine processor
- Matching algorithm
- Solenoid lock on the door
- Bluetooth signal to the lock

Step 2: Look at your Deconstruction List and compare it against the Problem_Statement. For each item, answer the question: "If I remove this element, is the Problem still solved?" Keep only the elements that are necessary to solve the problem (surviving elements). The rest are discarded.

Step 3: Take the surviving elements from Step 2 and move each of them up the "Ladder of Abstraction" as needed.
Goal: Find the highest level of abstraction that is still enabled by the disclosure.
Abstraction Ladder Example:
- Original Term (Inventor Speak): iPhone 15
- Level 1 (Too Narrow): Smartphone
- Level 2 (The Sweet Spot): Mobile Computing Device
- Level 3 (Too Broad/Abstract): Electronic Thing

OUTPUTS:
1. A table of surviving elements with columns: original terminology, Level 1 abstracted term, Level 2 abstracted term, Level 3 abstracted term.
2. A table of elements discarded in Step 2 (with the element name and optionally a brief reason).

Present both tables clearly. Use the disclosure (Documents Summary) to justify the abstraction levels. Return the response in English.`;

/**
 * Runs the abstraction ladder prompt using current core concepts, problem statement, and documents.
 * Called when the user leaves the Analysis step (Continue). Saves output to analysis.abstractionLadderOutput.
 */
export async function runAbstractionLadder(
  problemStatement: string,
  coreConcepts: { title: string; description?: string | null }[],
  documentContent: string
): Promise<string> {
  const conceptsText = coreConcepts
    .map((c) => `- ${c.title}${c.description ? `: ${c.description}` : ""}`)
    .join("\n");
  const prompt = `${ABSTRACTION_LADDER_TASK}

The inputs are:

Core Concepts:
${conceptsText || "(None listed)"}

Problem Statement:
${problemStatement || "(None provided)"}

Documents Summary:
${documentContent}`;
  console.log("[AI Document Analysis - Abstraction Ladder] --- PROMPT ---\n", prompt);
  const raw = await callGemini(prompt, 1);
  console.log("[AI Document Analysis - Abstraction Ladder] --- RAW RESPONSE ---\n", raw);
  return raw;
}

/** Context chassis process: run after abstraction ladder. Uses only Table 1 (surviving elements) from abstraction ladder output. */
const CONTEXT_CHASSIS_TASK = `Process:

Step 1: List all the elements from the elements table that are "context". Do not include the invention itself. Only list the things the invention touches or sits inside.

Step 2: Organize your Context list into three levels of hierarchy (Small, Medium, Large). This helps us find the "Goldilocks" zone for the claim.

- Level 1: The Essential Unit (The "Atom")
  - Definition: The smallest distinct entity that embodies the core invention. It is the thing itself, stripped of its surroundings.
  - The "Trade" Test: Can this be synthesized, coded, or manufactured and transferred to another party as a standalone item?
  - Examples:
    - Hardware: A gear, a phase mask, a fastener.
    - Software: A data structure, a specific algorithm, a computer-readable medium.
    - Bio/Chem: A specific molecule, a peptide sequence, a novel compound.

- Level 2: The Functional Integration (The "Module")
  - Definition: The immediate environment required for the Essential Unit to perform its primary function. It is the "mixture" or "assembly" where the magic happens.
  - The "Interface" Test: What does the Essential Unit plug into, react with, or compile within?
  - Examples:
    - Hardware: A gearbox, an optical train, a circuit board.
    - Software: A processor configured to execute instructions, a graphical user interface (GUI).
    - Bio/Chem: A pharmaceutical composition (pill/cream), a vector, a reaction mixture.

- Level 3: The Ultimate Application (The "End Game")
  - Definition: The final commercial product, system, or method that solves the high-level problem.
  - The "Customer" Test: What is the name of the final solution sold to the end-user?
  - Examples:
    - Hardware: A vehicle, a microscope, a smartphone.
    - Software: A cloud computing system, an autonomous driving control system.
    - Bio/Chem: A method of treating diabetes, a diagnostic kit, a vaccine regimen.

OUTPUTS:
A "Chassis" for each of the three levels (Level 1: Essential Unit, Level 2: Functional Integration, Level 3: Ultimate Application). Present each chassis clearly with the elements and justification. Return the response in English.`;

const CONTEXT_CHASSIS_INPUT_NOTE = `The following text is the output from the abstraction ladder step. It contains two tables. Use ONLY the first table (Surviving Elements with original terminology and Level 1, 2, 3 abstracted terms). Ignore the second table (Discarded Elements). Base your context list and three chassis levels on the surviving elements table and the definitions above.`;

/**
 * Runs the context chassis prompt (gemini-3-pro-preview, temp 1) using only Table 1 (surviving elements) from the abstraction ladder output.
 * Called immediately after the abstraction ladder when the user leaves the Analysis step. Saves the 3 chassis levels to analysis.contextChassisOutput.
 */
export async function runContextChassis(abstractionLadderOutput: string): Promise<string> {
  if (!abstractionLadderOutput?.trim()) {
    return "";
  }
  const prompt = `${CONTEXT_CHASSIS_TASK}

${CONTEXT_CHASSIS_INPUT_NOTE}

Elements Table (abstraction ladder output — use only the surviving elements table):
${abstractionLadderOutput}`;
  console.log("[AI Document Analysis - Context Chassis] --- PROMPT ---\n", prompt);
  const raw = await callGemini(prompt, 1);
  console.log("[AI Document Analysis - Context Chassis] --- RAW RESPONSE ---\n", raw);
  return raw;
}

/** Prior art search: single Gemini prompt with Google Search. Model returns narrative + references matrix as JSON; we fetch title/description from Google Patents and link by patent_num. */
const PRIOR_ART_TASK = `Use web search to find real patent publication numbers. Search ONLY on patents.google.com. Do not use other patent databases or technical sources—only patents.google.com. Then:

Step 1: Conduct an exhaustive, jurisdiction-agnostic prior art search on patents.google.com to find the patents that teach all or most of the core_concepts listed below. Use the invention summary for context. Extract real publication numbers from patents.google.com (e.g. US10123456B2, EP1234567A1, WO2020123456A1). It is very important that you identify AT LEAST 5 separate patent families.

Step 2: Build a list of the MOST similar patent families to the invention (pick a representative patent per family). Define most similar as the patent families that teach the largest number of the core concepts from the core_concepts below. If there is a tie, compare the invention_summary to the similar patent claims and rank the more similar result higher. Again, it is very important that you identify AT LEAST 5 separate patent families.

Step 3: Compile those results in a references_matrix with columns for each of the core concepts and rows for each search result. Each cell should say whether the patent teaches the concept (yes, partially, no) and an explanation. Use the chassis and the problem statement to help inform your assessment.

Step 4: For each reference, provide a short_title: a brief title of 7 words or fewer that describes what that patent's invention is. Do not include the patent number or "Google Patents" in the short title. Good examples: "High Temp Alloys in Industrial Machinery", "Vibration Dampening System", "PSF Boundary".

Output:
References matrix.

At the end of your response, include ## Structured data and then a JSON code block (\`\`\`json ... \`\`\`) with exactly this shape so it can be parsed:
{"references": [{"patent_num": "US10123456B2", "short_title": "Brief title (7 words or fewer)"}], "matrix": [{"ref_idx": 0, "concept_idx": 0, "status": "yes"|"partially"|"no", "explanation": "string"}]}
- references: array of objects. Every entry MUST include "patent_num" (exact publication number, e.g. US10123456B2, EP1234567A1, WO2020123456A1) and "short_title" (string, 7 words or fewer describing the invention; no patent number). Order = relevance order = matrix row order (ref_idx 0 = references[0]).
- matrix: one object per cell (ref_idx, concept_idx, status, explanation). Include every reference and every concept. Return in English. The \`\`\`json block is required.`;

/**
 * Runs the single prior art search prompt (gemini-3-pro-preview, temp 1).
 * Inputs: core concepts (numbered), chassis (Level 2 elements only from context_chassis_output), problem statement, invention summary.
 * Returns raw response text; parse the ## Structured data JSON block to get references and matrix for DB.
 */
export async function runPriorArtSearchSingle(
  coreConcepts: { id: number; title: string; description?: string | null }[],
  chassisLevel2Text: string,
  problemStatement: string,
  inventionSummary: string
): Promise<string> {
  const conceptsText = coreConcepts
    .map((c, i) => `${i + 1}. ${c.title}${c.description ? `: ${c.description}` : ""}`)
    .join("\n");
  const prompt = `${PRIOR_ART_TASK}

Core Concepts:
${conceptsText || "(None listed)"}

Chassis:
${chassisLevel2Text || "(None provided)"}

Problem Statement:
${problemStatement || "(None provided)"}

Invention Summary:
${inventionSummary || "(None provided)"}`;
  console.log("[AI Document Analysis - Prior Art Search Single] --- PROMPT ---\n", prompt);
  const raw = await callGeminiWithWebSearch(prompt, 1);
  console.log("[AI Document Analysis - Prior Art Search Single] --- RAW RESPONSE ---\n", raw);
  return raw;
}

/** Optional: summarize patent titles to 7 words or fewer describing the invention. Returns original titles on failure or if no API key. */
export async function summarizePatentTitles(fullTitles: string[]): Promise<string[]> {
  if (fullTitles.length === 0) return [];
  const apiKey = process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) return fullTitles;
  try {
    const list = fullTitles
      .map((t, i) => `${i}: ${t}`)
      .join("\n");
    const prompt = `For each patent title below, reply with a short title of 7 words or less that describes what the invention is. Each short title must be 7 words or fewer. Do not include the patent number or "Google Patents" in the short title. Return ONLY a JSON object mapping each index (number) to the short title string. Same order as input. No other text.

Good examples of short titles: "High Temp Alloys in Industrial Machinery", "Vibration Dampening System", "PSF Boundary".

Titles:
${list}`;
    console.log("[AI Document Analysis - Summarize Patent Titles] --- PROMPT ---\n", prompt);
    const raw = await callGemini(prompt, 0.2);
    console.log("[AI Document Analysis - Summarize Patent Titles] --- RAW RESPONSE ---\n", raw);
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return fullTitles;
    const obj = JSON.parse(jsonMatch[0]) as Record<string, string>;
    return fullTitles.map((orig, i) => {
      const short = obj[String(i)] ?? obj[i];
      return typeof short === "string" && short.trim() ? short.trim() : orig;
    });
  } catch {
    return fullTitles;
  }
}

/** Prompt to extract Level 2 chassis (elements list only) from context chassis output for prior art input. */
const EXTRACT_CHASSIS_LEVEL2_PROMPT = `From the following context chassis output, extract only the Level 2 (Functional Integration / Module) section. Include only the elements list from that section—no definitions, justification, or explanation. Return just that list, plain text, nothing else.

Context chassis output:
`;

/**
 * Extracts Level 2 chassis (elements list only) from context chassis output using Gemini.
 * Used as input to the prior art search prompt. Returns "" if input is empty or extraction fails.
 */
export async function extractChassisLevel2Elements(
  contextChassisOutput: string | null | undefined
): Promise<string> {
  if (!contextChassisOutput?.trim()) return "";
  try {
    const prompt = EXTRACT_CHASSIS_LEVEL2_PROMPT + contextChassisOutput.trim();
    console.log("[AI Document Analysis - Extract Chassis Level2] --- PROMPT ---\n", prompt);
    const response = await callGemini(prompt, 0.2);
    console.log("[AI Document Analysis - Extract Chassis Level2] --- RAW RESPONSE ---\n", response);
    return response?.trim() ?? "";
  } catch {
    return "";
  }
}
