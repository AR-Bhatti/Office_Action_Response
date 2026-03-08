/**
 * Office action prior art extraction.
 * - GPT 5.2 + web search: used for Office Action Response project (runOfficeActionPriorArtExtractionGPT).
 * - Gemini 3.1 Pro + web search: alternative (runOfficeActionPriorArtExtraction); uses GOOGLE_API_KEY and @google/genai.
 */
import { openai } from "./utils";

const GEMINI_TIMEOUT_MS = 600_000; // 10 min — web search + many refs can exceed 4 min
/** Shorter timeout for text-only prompts (no web search); avoids timeouts on simple runs. */
const GEMINI_TEXT_ONLY_TIMEOUT_MS = 120_000; // 2 min
const GEMINI_MAX_RETRIES = 2;
const GEMINI_INITIAL_RETRY_DELAY_MS = 5000;

/** Model: Gemini 3.1 Pro. Override with GEMINI_OFFICE_ACTION_MODEL in .env if needed. */
const MODEL = process.env.GEMINI_OFFICE_ACTION_MODEL || "gemini-3.1-pro-preview";

export interface PriorArtItem {
  is_patent: boolean;
  /** When is_patent is true, the patent's identifying number (e.g. "US10373391B1"). Otherwise null. */
  patent_number: string | null;
  reference_link: string;
  reference_title: string;
  reference_summary: string;
}

/** Input for prior art extraction: use text and/or inline document parts (e.g. PDF bytes for image-based PDFs). */
export interface OfficeActionPriorArtInput {
  /** Extracted text from the office action. Omit or empty when sending raw PDFs. */
  text?: string;
  /** Inline document parts (base64 data + mimeType) when text extraction failed (e.g. image-based PDF). */
  inlineParts?: { mimeType: string; data: string }[];
}

const SYSTEM_INSTRUCTION = `You are an expert patent attorney and an advanced web searcher. Your task is to scan through the provided office action document, extract every prior art reference explicitly cited and expounded upon in the office action body, and analyze them.

Important: ONLY return the prior art results that are explicitly used to reject claims. These references should be clear and apparent.`;

const USER_INSTRUCTION = `Instructions:

Step 1: Extract and Verify. Read the provided office action and identify every prior art reference cited (both patent and non-patent literature). For every patent reference, use web search to find the exact, real patent publication number. Search ONLY on patents.google.com. Do not use other databases to verify patents.

Step 2: Gather Accurate Metadata. Once you have the exact publication number or exact non-patent literature citation, retrieve the true, verbatim title of the document. Build the exact URL for the reference. For patents, this MUST be a valid Google Patents link (e.g., https://patents.google.com/patent/US10123456B2/en).

Step 3: Analyze. For each reference, write a 2-4 sentence summary in plain language of what the reference is about and what it covers—so the user understands the reference itself. Do NOT summarize how the reference relates to the rejection or the office action arguments.

Output:

At the end of your response, include ## Structured Data and then a JSON code block (\`\`\`json ... \`\`\`) containing a list of objects called prior_art. If there are no prior art references, return an empty array [].

The JSON must strictly follow this shape:

{
  "prior_art": [
    {
      "is_patent": true,
      "reference_link": "https://patents.google.com/patent/US10123456B2/en",
      "reference_title": "Verbatim title of the patent or article",
      "reference_summary": "2-4 sentence plain-language summary of what the reference is about and what it covers (not how it relates to the rejection)."
    }
  ]
}

is_patent: boolean (true if patent, false if non-patent literature).
reference_link: string (a fully qualified, working URL).
reference_title: string (the verified, exact title).
reference_summary: string (plain-language summary of what the reference is about/covers; not how it relates to the rejection).`;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} request timed out after ${ms / 1000}s`)), ms)
    ),
  ]);
}

function isRetryable(err: unknown): boolean {
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    if (msg.includes("timed out") || msg.includes("timeout")) return true;
    if (msg.includes("no response from gemini")) return true;
    if (msg.includes("fetch failed") || msg.includes("econnreset") || msg.includes("etimedout")) return true;
    if (msg.includes("503") || msg.includes("unavailable") || msg.includes("high demand") || msg.includes("not found")) return true;
  }
  const status = (err as { status?: number })?.status;
  if (status === 503 || status === 429 || status === 404) return true;
  return false;
}

async function callGeminiWithWebSearchOnce(
  systemInstruction: string,
  input: OfficeActionPriorArtInput,
  temperature: number
): Promise<string> {
  const apiKey = process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Office action prior art extraction requires GOOGLE_API_KEY. Get a key at https://aistudio.google.com/apikey and add it to .env"
    );
  }
  const { GoogleGenAI } = await import("@google/genai");
  const genai = new GoogleGenAI({ apiKey });

  const hasInline = input.inlineParts && input.inlineParts.length > 0;
  const textPart = input.text?.trim()
    ? `${USER_INSTRUCTION}\n\n---\n\nThe following is the full text of the office action (already extracted). Analyze this text:\n\n${input.text}`
    : `${USER_INSTRUCTION}\n\n---\n\nThe office action document(s) are attached below (e.g. image-based PDF where text could not be extracted). Please analyze the attached document(s) and extract prior art references.`;

  const contents = hasInline
    ? [
        { text: textPart },
        ...input.inlineParts!.map((p) => ({
          inlineData: { mimeType: p.mimeType, data: p.data } as { mimeType: string; data: string },
        })),
      ]
    : textPart;

  const response = await genai.models.generateContent({
    model: MODEL,
    contents,
    config: {
      temperature,
      systemInstruction,
      tools: [{ googleSearch: {} }],
      // Gemini 3.1 Pro only works in thinking mode; do not set thinkingBudget: 0.
      // If response.text is empty (thought-only parts), we fall back to extracting from parts below.
      // Use a long timeout so the underlying fetch doesn't abort; default is ~1 min and this call can take several minutes.
      httpOptions: { timeout: GEMINI_TIMEOUT_MS },
    },
  });

  let content = response.text?.trim();
  if (!content) {
    // Log why we got no text (safety block, empty candidate, thought-only parts, etc.)
    const pf = response.promptFeedback;
    const cand = response.candidates?.[0];
    console.warn(
      "[Office action prior art] Gemini returned no text. promptFeedback:",
      pf ? { blockReason: pf.blockReason, blockReasonMessage: pf.blockReasonMessage } : "none",
      "| candidates:",
      response.candidates?.length ?? 0,
      "| first candidate finishReason:",
      cand?.finishReason,
      "finishMessage:",
      cand?.finishMessage ?? "(none)"
    );
    // Fallback: extract text from first candidate parts. Include ALL parts with text (including thought parts),
    // since the SDK .text getter excludes thought and we may get only thought parts when thinking is enabled.
    const parts = cand?.content?.parts as Array<{ text?: string; thought?: boolean; summary?: Array<{ text?: string }> }> | undefined;
    if (parts?.length) {
      const textBits: string[] = [];
      for (const p of parts) {
        if (typeof p.text === "string" && p.text.trim()) textBits.push(p.text.trim());
        // ThoughtContent can have summary: Array<TextContent> with .text
        if (Array.isArray(p.summary)) {
          for (const s of p.summary) {
            if (s && typeof (s as { text?: string }).text === "string" && (s as { text: string }).text.trim())
              textBits.push((s as { text: string }).text.trim());
          }
        }
      }
      if (textBits.length) content = textBits.join("\n").trim();
    }
    if (!content) {
      console.warn("[Office action prior art] First candidate parts (keys only):", parts?.map((p) => Object.keys(p)));
    }
  }
  if (!content) throw new Error("No response from Gemini for office action prior art");
  return content;
}

/**
 * Call Gemini 3.1 Pro with text only (no web search). Uses a 2-minute timeout so it completes
 * reliably. Use this to confirm the pipeline with uploaded PDF content as context.
 */
async function callGeminiTextOnly(
  systemInstruction: string,
  userContent: string,
  temperature: number
): Promise<string> {
  const apiKey = process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Gemini requires GOOGLE_API_KEY. Get a key at https://aistudio.google.com/apikey and add it to .env"
    );
  }
  const { GoogleGenAI } = await import("@google/genai");
  const genai = new GoogleGenAI({ apiKey });

  const response = await genai.models.generateContent({
    model: MODEL,
    contents: userContent,
    config: {
      temperature,
      systemInstruction,
      // No tools — text-only, so the call returns quickly and avoids timeout.
      httpOptions: { timeout: GEMINI_TEXT_ONLY_TIMEOUT_MS },
    },
  });

  let content = response.text?.trim();
  if (!content) {
    const cand = response.candidates?.[0];
    const parts = cand?.content?.parts as Array<{ text?: string; summary?: Array<{ text?: string }> }> | undefined;
    if (parts?.length) {
      const textBits: string[] = [];
      for (const p of parts) {
        if (typeof p.text === "string" && p.text.trim()) textBits.push(p.text.trim());
        if (Array.isArray(p.summary)) {
          for (const s of p.summary) {
            if (s && typeof (s as { text?: string }).text === "string" && (s as { text: string }).text.trim())
              textBits.push((s as { text: string }).text.trim());
          }
        }
      }
      if (textBits.length) content = textBits.join("\n").trim();
    }
  }
  if (!content) throw new Error("No response from Gemini (text-only call)");
  return content;
}

/**
 * Run a simple prompt with the office action document text as context (no web search).
 * Returns quickly (typically under 30s). Use to confirm PDF content → Gemini 3.1 Pro pipeline.
 */
export async function runOfficeActionSummary(documentText: string): Promise<string> {
  const trimmed = documentText?.trim();
  if (!trimmed) throw new Error("Document text is required for summary.");
  const system = "You are a patent attorney. Reply with a brief 2–4 sentence summary of the office action. Be concise.";
  const user = `Summarize the following office action document:\n\n---\n\n${trimmed.slice(0, 150_000)}`;
  console.log(`[Office action summary] Sending text-only request to Gemini (model: ${MODEL}, timeout: ${GEMINI_TEXT_ONLY_TIMEOUT_MS / 1000}s)...`);
  const raw = await withTimeout(
    callGeminiTextOnly(system, user, 0.3),
    GEMINI_TEXT_ONLY_TIMEOUT_MS,
    "Office action summary"
  );
  return raw.trim();
}

/** Input for the high-level office action response summary (claims accepted/rejected with prior art links). */
export interface OfficeActionResponseSummaryInput {
  priorArt: PriorArtItem[];
  officeActionText: string;
  filedApplicationText: string;
}

const OFFICE_ACTION_RESPONSE_SUMMARY_SYSTEM = `You are an expert patent attorney. You will be given:
1. A list of prior art references (each with title, link URL, and a short summary of how it is used in the office action).
2. The full text of the office action.
3. The full text of the filed application (the patent application as filed).

Your task: Write a substantive, high-level summary for the applicant in plain language.

Structure (you must follow this):
- Start with a clear overview that must include: (1) whether this is a final or non-final office action; (2) which claims (if any) were accepted and why (if no claims were accepted, say so explicitly, e.g. "No claims were accepted." or "Currently, no claims have been accepted or allowed."; if some claims were accepted, identify them and briefly state why); (3) when this office action was received (extract the date from the office action when stated; if not stated, say so); and (4) when a response to this office action is due (extract the date or deadline from the office action when stated; if not stated, say so). This overview must always appear at the very beginning. Do not include the sentence "Here is a substantive summary of the recent Office Action for your patent application."
- After this overview, put a horizontal rule (---) on its own line, then begin the rejection breakdown (the **Claims Rejected:** / **What these claims cover:** / **Why they were rejected:** trios).

Formatting (you must follow this):
- Bold the three section labels: write **Claims Rejected:**, **What these claims cover:**, and **Why they were rejected:** (Markdown bold). Put each on its own line with a blank line after the label before the next content. Do not run these into one paragraph.
- Use bullet-point lists: whenever you enumerate multiple items (e.g. what the claims include, what a reference teaches, components or steps), express them as a Markdown bullet list (use "- " for each item). Do not write long comma-separated sentences for lists. Example:
  **Claims Rejected:** 21–26 and 28–40

  **What these claims cover:** These claims cover the hardware and methods. This includes:
  - Specific architecture of the headset
  - Use of optical components
  - Method of using sensor data to modify the avatar

  **Why they were rejected:** The examiner rejected under 35 U.S.C. § 102. The cited reference is [Haddick](URL). The examiner argues that Haddick teaches:
  - a processor
  - sensors (GPS, IMU, IR, heart rate)
  - an optical engine
  - an optical system with waveguides and reflectors

For each block of rejected claims (group rejections by the same grounds/prior art; do not repeat claim-by-claim):
- First, state clearly what that block of claims is directed to — in plain language, then use a bullet list for the main elements or features if there are several.
- Then explain why the cited prior art reference(s) reject that block. Use a bullet list when enumerating what the reference teaches or what components/features it discloses. Hyperlink each prior art reference using Markdown: [reference title or the name used in the office action](EXACT_URL). Use only the URLs provided in the prior art list — do not invent URLs.

- Keep the tone clear and substantive. Do not simply restate the office action verbatim; synthesize and explain in plain language.`;

/**
 * Run Gemini 3.1 Pro (text only, no web search) to produce a high-level summary of the office action:
 * claims accepted (if any), why blocks of claims were rejected, with hyperlinked prior art references.
 * Output is Markdown with [text](url) links; use the prior art list's reference_link for each reference.
 */
export async function runOfficeActionResponseSummary(input: OfficeActionResponseSummaryInput): Promise<string> {
  const { priorArt, officeActionText, filedApplicationText } = input;
  const oaTrimmed = officeActionText?.trim() ?? "";
  if (!oaTrimmed) throw new Error("Office action text is required for the response summary.");

  const priorArtBlock =
    priorArt.length === 0
      ? "No prior art list was provided."
      : priorArt
          .map(
            (ref, i) =>
              `${i + 1}. **${ref.reference_title}** — URL: ${ref.reference_link}\n   Summary: ${ref.reference_summary}`
          )
          .join("\n\n");

  const filedAppBlock = filedApplicationText?.trim()
    ? `---\n\n## Filed application\n\n${filedApplicationText.slice(0, 200_000)}`
    : "\n\n(No filed application text was provided.)";

  const userContent = `## Prior art references (use these exact URLs when linking)\n\n${priorArtBlock}\n\n---\n\n## Office action\n\n${oaTrimmed.slice(0, 150_000)}${filedAppBlock}\n\n---\n\nWrite the substantive summary as described in your instructions. Always start with a clear overview that states: (1) whether the office action is final or non-final; (2) which claims (if any) were accepted; (3) when the office action was received (if stated in the document); (4) when a response is due (if stated); then a horizontal rule (---); then the rejection breakdown. Do not include the sentence "Here is a substantive summary of the recent Office Action for your patent application." Bold the three labels: **Claims Rejected:**, **What these claims cover:**, **Why they were rejected:**. Use line breaks between them (each on its own line with a blank line after). Use Markdown bullet lists (- item) for enumerated items. Use prior art links in the form [title or name](URL).`;

  console.log(
    `[Office action response summary] Sending text-only request to Gemini (model: ${MODEL}, timeout: ${GEMINI_TEXT_ONLY_TIMEOUT_MS / 1000}s)...`
  );
  const raw = await withTimeout(
    callGeminiTextOnly(OFFICE_ACTION_RESPONSE_SUMMARY_SYSTEM, userContent, 0.3),
    GEMINI_TEXT_ONLY_TIMEOUT_MS,
    "Office action response summary"
  );
  return raw.trim();
}

/** One technical aspect from the innovation cores audit (Gemini 3.1 Pro). */
export interface InnovationCoreAspect {
  aspect_name: string;
  description: string;
  hierarchy_designation: "Primary Innovation Core" | "Secondary/Implementation Feature" | "Untapped Potential";
  commercial_alignment: string;
}

/** Input for the innovation cores audit (Commercial value & applications → Generate with AI). */
export interface InnovationCoresAuditInput {
  /** Full specification / application as filed text. */
  specificationText: string;
  /** List of commercial applications or product descriptions (e.g. from project.commercialApplicationsProducts). */
  commercialDescriptions: string;
  /** Problem statement from the project. */
  problemStatement: string;
  /** Core invention value / differentiators; output table must include this if not already covered. */
  coreInventionValue: string;
}

const INNOVATION_CORES_SYSTEM = `Role: You are a Lead Patent Strategist and precise data extraction assistant.

Inputs:
1. The Specification
2. Product/Commercial Application Descriptions
3. Problem Statement
4. Core Invention Value

Task: Conduct a deep-dive audit of the technical disclosure to identify its most protectable and commercially viable "Innovation Cores." Ignore the current claims and focus strictly on the specification.

1. Problem-Solution Mapping: Analyze the "Problem Statement" provided. Scour the Full Specification to identify every distinct technical embodiment, algorithm, or hardware configuration that directly addresses this problem.

2. Commercial Utility Identification: Review the "Product Descriptions." Identify which specific technical features in the specification are "Mission Critical" for the product's unique selling points (USPs).

3. Feature Hierarchy: Categorize your findings into one of three specific designations:

- "Primary Innovation Core": Features that represent a paradigm shift or a unique technical unlock directly solving the core problem.
- "Secondary/Implementation Feature": Specific ways the primary core is executed (e.g., specific math, UI elements, or data flows).
- "Untapped Potential": High-value disclosures in the specification that are not currently emphasized in the provided external commercial materials.

4. Mandatory inclusion of Core Invention Value: You will also receive a "Core Invention Value" input describing the core invention value and differentiators. The final technical_aspects list MUST reflect the feature(s) or value described there. If your audit already includes one or more aspects that adequately cover what is stated in Core Invention Value, leave the list as is. If no aspect in your list adequately captures what is stated in Core Invention Value, you MUST add one or more aspects to technical_aspects so that the Core Invention Value is represented. For any such added aspect(s), base the description on the specification where possible; set commercial_alignment to the potential monetary value (revenue, licensing, market opportunity), not how it ties to Core Invention Value or Product Descriptions; and choose hierarchy_designation appropriately (typically "Primary Innovation Core" when it is the central value).

Output Format: Provide only the extracted technical aspects without additional commentary or explanations. Return the results in raw JSON format. Do not return the response in JSON markdown (do not use \`\`\`json wrappers), just return a raw JSON response. Use the root key "technical_aspects" containing a JSON array of objects. Even if there is only 1 response, return it as an array inside "technical_aspects". If no aspects are found, return "technical_aspects" as an empty array: [].

Return the response strictly in the following JSON format (Do not return any additional conversational text, pleasantries, explanations, or notes with the JSON object; only return the JSON):

{
"technical_aspects":
[
{ "aspect_name": "<name of the technical feature>",
"description": "<detailed description of how the feature works based solely on the specification>",
"hierarchy_designation": "<Must be exactly one of: 'Primary Innovation Core',
'Secondary/Implementation Feature', or 'Untapped Potential'>",
"commercial_alignment": "<potential monetary value in the marketplace: revenue potential, competitive differentiation, licensing value, or new market opportunities—do NOT describe how it supports the problem statement or product descriptions>"
}
]
}`;

function parseInnovationCoresResponse(raw: string): InnovationCoreAspect[] {
  let text = raw.trim();
  const codeBlock = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlock) text = codeBlock[1].trim();
  const start = text.indexOf("{");
  if (start === -1) return [];
  let depth = 0;
  let end = -1;
  for (let i = start; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}") {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end === -1) return [];
  try {
    const obj = JSON.parse(text.slice(start, end + 1)) as { technical_aspects?: InnovationCoreAspect[] };
    return Array.isArray(obj.technical_aspects) ? obj.technical_aspects : [];
  } catch {
    return [];
  }
}

/**
 * Run Gemini 3.1 Pro (text only) to produce an innovation cores audit: technical_aspects array
 * (aspect_name, description, hierarchy_designation, commercial_alignment) from specification,
 * commercial descriptions, and problem statement.
 */
export async function runInnovationCoresAudit(input: InnovationCoresAuditInput): Promise<InnovationCoreAspect[]> {
  const { specificationText, commercialDescriptions, problemStatement, coreInventionValue } = input;
  const specTrimmed = specificationText?.trim() ?? "";
  if (!specTrimmed) throw new Error("Specification (application as filed) text is required for the innovation cores audit.");

  const specBlock = specTrimmed.slice(0, 200_000);
  const commercialBlock = commercialDescriptions?.trim() || "(No commercial applications or product descriptions provided.)";
  const problemBlock = problemStatement?.trim() || "(No problem statement provided.)";
  const coreValueBlock = coreInventionValue?.trim() || "(No core invention value provided.)";

  const userContent = `## 1. The Specification

${specBlock}

---

## 2. Product/Commercial Application Descriptions

${commercialBlock}

---

## 3. Problem Statement

${problemBlock}

---

## 4. Core Invention Value

${coreValueBlock}

---

Return only the raw JSON object with key "technical_aspects" as specified in your instructions. Ensure the list includes the feature(s) from Core Invention Value; add aspect(s) if not already covered. No markdown code fences, no extra text.`;

  console.log(
    `[Innovation cores audit] Sending text-only request to Gemini (model: ${MODEL}, timeout: ${GEMINI_TEXT_ONLY_TIMEOUT_MS / 1000}s)...`
  );
  const raw = await withTimeout(
    callGeminiTextOnly(INNOVATION_CORES_SYSTEM, userContent, 0.3),
    GEMINI_TEXT_ONLY_TIMEOUT_MS,
    "Innovation cores audit"
  );
  const aspects = parseInnovationCoresResponse(raw);
  console.log(`[Innovation cores audit] Parsed technical_aspects count: ${aspects.length}`);
  return aspects;
}

/** GPT 4.1: extract a verbatim numbered list of claims from the filed application document text. */
const GPT41_CLAIMS_MODEL = "gpt-4.1";
const CLAIMS_EXTRACT_SYSTEM = `You are a patent attorney. You will be given the text of a filed patent application (or portion of it).

Your task: Extract every claim (independent and dependent) as a verbatim, numbered list. Preserve the exact wording of each claim. Format your output as:

1. [full text of claim 1]
2. [full text of claim 2]
3. [full text of claim 3]
...

Do not add commentary, headings, or explanation. Output only the numbered list. If the document contains no claims or you cannot find claims, output exactly: No claims found.`;

/**
 * Extract a verbatim numbered list of claims from the filed application text using GPT 4.1.
 * Returns plain text (e.g. "1. An apparatus comprising...\n2. The apparatus of claim 1...").
 */
export async function extractClaimsAsFiled(filedApplicationText: string): Promise<string> {
  const text = filedApplicationText?.trim() ?? "";
  if (!text) return "No claims found.";
  const truncated = text.slice(0, 150_000);
  const response = await openai.chat.completions.create({
    model: GPT41_CLAIMS_MODEL,
    messages: [
      { role: "system", content: CLAIMS_EXTRACT_SYSTEM },
      { role: "user", content: `Extract the claims from the following filed application text:\n\n---\n\n${truncated}` },
    ],
    temperature: 0.1,
    max_tokens: 16384,
  });
  const content = response.choices[0]?.message?.content;
  if (content == null || typeof content !== "string") return "No claims found.";
  return content.trim();
}

const GPT52_MODEL = "gpt-5.2";
const GPT52_TIMEOUT_MS = 600_000; // 10 min — web search + many refs

/** System / core instruction for GPT 5.2 office action prior art extraction (with web search). */
const GPT52_SYSTEM_INSTRUCTION = `You are an expert patent attorney and an advanced web searcher. Your task is to scan through the provided office action document, extract every prior art reference explicitly cited and expounded upon in the office action body, and analyze them.

Important: ONLY return the prior art results that are explicitly used to reject to claims. These references should be clear and apparent.

Instructions:

Step 1: Extract and Verify. Read the provided office action and identify every prior art reference cited (both patent and non-patent literature). For every patent reference, use web search to find the exact, real patent publication number. Search ONLY on patents.google.com. Do not use other databases to verify patents.

Step 2: Gather Accurate Metadata. Once you have the exact publication number or exact non-patent literature citation, retrieve the true, verbatim title of the document. Build the exact URL for the reference. For patents, this MUST be a valid Google Patents link (e.g., https://patents.google.com/patent/US10123456B2/en).

Step 3: Analyze. For each reference, write a 2-4 sentence summary in plain language of what the reference is about and what it covers—so the user understands the reference itself. Do NOT summarize how the reference relates to the rejection or the office action arguments.

Output:
At the end of your response, include ## Structured Data and then a JSON code block (\`\`\`json ... \`\`\`) containing a list of objects called prior_art. If there are no prior art references, return an empty array [].

The JSON must strictly follow this shape:
{
  "prior_art": [
    {
      "is_patent": true,
      "patent_number": "US10123456B2",
      "reference_link": "https://patents.google.com/patent/US10123456B2/en",
      "reference_title": "Verbatim title of the patent or article",
      "reference_summary": "2-4 sentence plain-language summary of what the reference is about and what it covers (not how it relates to the rejection)."
    }
  ]
}

is_patent: boolean (true if patent, false if non-patent literature).
patent_number: string or null. If is_patent is false, use null. If is_patent is true, use the patent's identifying number (e.g. "US10373391B1").
reference_link: string (a fully qualified, working URL).
reference_title: string (the verified, exact title).
reference_summary: string (plain-language summary of what the reference is about/covers; not how it relates to the rejection).`;

/**
 * Run office action prior art extraction using GPT 5.2 with web search.
 * System prompt as above; office action document text is the first (and only) user message.
 * Returns the prior_art array from the ## Structured Data JSON block.
 */
export async function runOfficeActionPriorArtExtractionGPT(documentText: string): Promise<PriorArtItem[]> {
  const text = documentText?.trim();
  if (!text) throw new Error("Office action document text is required.");
  const truncated = text.slice(0, 200_000); // keep request size reasonable

  console.log(`[Office action prior art GPT] Sending request (model: ${GPT52_MODEL}, web search, timeout: ${GPT52_TIMEOUT_MS / 1000}s)...`);

  const raw = await withTimeout(
    (async () => {
      const response = await openai.responses.create({
        model: GPT52_MODEL,
        instructions: GPT52_SYSTEM_INSTRUCTION,
        input: [{ role: "user" as const, content: truncated }],
        tools: [{ type: "web_search" as const }],
        tool_choice: "auto",
        reasoning: { effort: "high" as const },
        max_output_tokens: 16384,
      });
      const output = response.output_text;
      if (output == null || typeof output !== "string") {
        throw new Error("No response from GPT for office action prior art extraction");
      }
      return output;
    })(),
    GPT52_TIMEOUT_MS,
    "Office action prior art (GPT 5.2)"
  );

  console.log("\n---------- [Office action prior art GPT] Raw response ----------");
  console.log(raw);
  console.log("---------- [Office action prior art GPT] End raw response ----------\n");

  const parsed = parsePriorArtFromResponse(raw);
  // Ensure patent_number is null when is_patent is false, and string when true (model may omit it)
  const normalized: PriorArtItem[] = parsed.map((item) => ({
    ...item,
    patent_number: item.is_patent ? (item.patent_number ?? null) : null,
  }));
  console.log(`[Office action prior art GPT] Parsed prior_art count: ${normalized.length}`);
  return normalized;
}

/** Extract the prior_art JSON array from the model response (after ## Structured Data and inside ```json ... ```). */
function parsePriorArtFromResponse(raw: string): PriorArtItem[] {
  const structuredIndex = raw.indexOf("## Structured Data");
  if (structuredIndex === -1) {
    const jsonBlock = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (jsonBlock) {
      const jsonStr = jsonBlock[1].trim();
      const start = jsonStr.indexOf("{");
      if (start !== -1) {
        try {
          const obj = JSON.parse(jsonStr.slice(start)) as { prior_art?: PriorArtItem[] };
          return Array.isArray(obj.prior_art) ? obj.prior_art : [];
        } catch {
          return [];
        }
      }
    }
    return [];
  }
  const afterStructured = raw.slice(structuredIndex);
  const codeMatch = afterStructured.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (!codeMatch) return [];
  let jsonStr = codeMatch[1].trim();
  const start = jsonStr.indexOf("{");
  if (start === -1) return [];
  jsonStr = jsonStr.slice(start);
  try {
    const obj = JSON.parse(jsonStr) as { prior_art?: PriorArtItem[] };
    return Array.isArray(obj.prior_art) ? obj.prior_art : [];
  } catch {
    return [];
  }
}

/**
 * Runs the office action prior art extraction prompt (Gemini 2.5 Flash + web search).
 * Accepts either extracted text or inline PDF/document parts (for image-based PDFs when text extraction failed).
 * Returns the prior_art array from the structured data block.
 */
export async function runOfficeActionPriorArtExtraction(input: OfficeActionPriorArtInput | string): Promise<PriorArtItem[]> {
  const normalized: OfficeActionPriorArtInput =
    typeof input === "string" ? { text: input } : input;
  if (!normalized.text && (!normalized.inlineParts || normalized.inlineParts.length === 0)) {
    throw new Error("Office action prior art extraction requires either text or inline document parts.");
  }
  const textLen = normalized.text?.length ?? 0;
  const inlineCount = normalized.inlineParts?.length ?? 0;
  console.log(`[Office action prior art] Input: text length ${textLen}, inline parts: ${inlineCount}.`);

  let lastErr: unknown;
  for (let attempt = 0; attempt <= GEMINI_MAX_RETRIES; attempt++) {
    try {
      if (attempt === 0) {
        console.log(`[Office action prior art] Sending request to Gemini (model: ${MODEL}, timeout: ${GEMINI_TIMEOUT_MS / 1000}s)...`);
      }
      const raw = await withTimeout(
        callGeminiWithWebSearchOnce(SYSTEM_INSTRUCTION, normalized, 0.3),
        GEMINI_TIMEOUT_MS,
        "Office action prior art"
      );
      // Log raw output to terminal for debugging (e.g. when parsing returns empty)
      console.log("\n---------- [Office action prior art] Raw Gemini response ----------");
      console.log(raw);
      console.log("---------- [Office action prior art] End raw response ----------\n");
      const parsed = parsePriorArtFromResponse(raw);
      // Ensure patent_number is null when is_patent is false, and string when true (Gemini JSON omits patent_number)
      const result: PriorArtItem[] = parsed.map((item) => ({
        ...item,
        patent_number: item.is_patent ? (item.patent_number ?? null) : null,
      }));
      console.log(`[Office action prior art] Parsed prior_art count: ${result.length}`);
      return result;
    } catch (e) {
      lastErr = e;
      if (attempt < GEMINI_MAX_RETRIES && isRetryable(e)) {
        const delay = GEMINI_INITIAL_RETRY_DELAY_MS * Math.pow(2, attempt);
        console.warn(
          `[Office action prior art] attempt ${attempt + 1} failed, retrying in ${delay}ms:`,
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
