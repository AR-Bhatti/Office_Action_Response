/**
 * Suggested Partner search: GPT-5.2 with Web Search, high effort, high verbosity.
 * Run 5 times in parallel and show outputs on the results page.
 *
 * "Updated Prompt" variant uses Gemini 3.1 Pro with a custom system/main prompt (runSuggestedPartnerSearchOnceGeminiUpdatedPrompt).
 */

import { openai, extractJsonArray } from "./utils";

const MODEL = "gpt-5.2";

const DEVELOPER_MESSAGE = `You are an expert IP and corporate researcher. You will be provided the disclosure summary for an invention and the use cases for that invention.

Based on the information given, search the internet and identify the companies most likely to be interested in collaborating with the university to commercialize the invention. Typical partnership model is licensing, but it could also be co-development or sponsored research.

You are open to working with all types of companies, so be sure to consider both large and small companies. As you prioritize the most likely candidates, evaluate signals like recent partnerships, funding announcements, press releases, product launches, etc that could approximate interest in the technology and willingness to partner with a university. Order the companies from most to least likely partner for this invention.

For each company identified, just provide the following:
- Company name
- Company website link
- Very brief description for why it's a likely fit

Remember to list ALL possible relevant companies.`;

const DEVELOPER_MESSAGE_JUST_LINKS = `You are an expert IP and corporate researcher. You will be provided the disclosure summary for an invention and the use cases for that invention.

Based on the information given, search the internet and identify the companies most likely to be interested in collaborating with the university to commercialize the invention. Typical partnership model is licensing, but it could also be co-development or sponsored research.

You are open to working with all types of companies, so be sure to consider both large and small companies. As you prioritize the most likely candidates, evaluate signals like recent partnerships, funding announcements, press releases, product launches, etc that could approximate interest in the technology and willingness to partner with a university. Order the companies from most to least likely partner for this invention.

For each company identified, just provide the following:
- Company name
- Company website link

Remember to list ALL possible relevant companies.

Do NOT include a justification, just the company name and link to the company website.`;

export async function runSuggestedPartnerSearchOnce(
  disclosureSummary: string,
  commercialApplications: { title: string; description?: string }[],
  options?: { justLinks?: boolean }
): Promise<string> {
  const instructions = options?.justLinks ? DEVELOPER_MESSAGE_JUST_LINKS : DEVELOPER_MESSAGE;
  const message1 = `Invention Disclosure:\n${disclosureSummary.trim() || "(No disclosure summary provided.)"}`;
  const numberedList = commercialApplications.length
    ? commercialApplications
        .map((a, i) => `${i + 1}. ${a.title}${a.description ? `: ${a.description}` : ""}`)
        .join("\n")
    : "(No commercial applications listed.)";
  const message2 = numberedList;

  const response = await openai.responses.create({
    model: MODEL,
    instructions,
    input: [
      { role: "user" as const, content: message1 },
      { role: "user" as const, content: message2 },
    ],
    tools: [{ type: "web_search" as const }],
    tool_choice: "auto",
    reasoning: { effort: "high" as const },
    max_output_tokens: 16384,
  });

  const text = response.output_text;
  if (text == null || typeof text !== "string") {
    throw new Error("No response from GPT for suggested partner search");
  }
  return text;
}

// --- Gemini search for "Suggested Partners (Updated Prompt)" ---
// Use gemini-3-pro-preview (API does not expose gemini-3.1-pro). Update when Google adds the 3.1 Pro model ID.
const GEMINI_UPDATED_PROMPT_MODEL = "gemini-3-pro-preview";

const SYSTEM_PROMPT_UPDATED =
  `You are a highly experienced Technology Transfer Director at a research institution. Your job is to analyze a university invention disclosure and generate a comprehensive, commercially realistic list of potential licensing, Joint Development (JDA), and Sponsored Research (SRA) partners. You understand that university IP is often early-stage (TRL 2-4), requiring strategic matching based on commercial reality, the technology's position in the value chain, and the company's actual business model—not just superficial keyword matching.`;

const MAIN_PROMPT_TEMPLATE_UPDATED = `Given the technology summary and the commercialization archetypes below, develop an exhaustive list of viable commercialization partners for the invention or inventions described in the technology summary. Do not list your rationale, just list the companies. List as many as possible (up to 50) until the results are no longer viable. Do not include companies that are now defunct.

Return the use-cases in JSON format. Do not return the response in JSON markdown, just return a JSON response. For company name use key "name",  for company root domain use key "root_domain". Even if there's only 1 response, return it as a list/array in JSON array format.

Please return the response in the following JSON format (Do not return any additional commentary or explanations or notes with JSON object, only return the JSON):
[
{
"name": "<name>",
"root_domain": "<root_domain>"
}
]

Technology Summary:
[Insert Disclosure Documents Summary]

Commercialization Archetypes:
[Insert numbered list of Commercial Applications]`;

// --- Commercial Split: one run per commercial application (same system prompt, single archetype) ---
const MAIN_PROMPT_TEMPLATE_COMMERCIAL_SPLIT = `Given the technology summary and the specific commercialization archetype below, develop an exhaustive list of viable commercialization partners for the invention in the context of this archetype ONLY. Do not list your rationale, just list the companies. List as many as possible (up to 50) until the results are no longer viable. Do not include companies that are now defunct.

Return the companies in JSON format. Do not return the response in JSON markdown, just return a JSON response. For company name use key "name", for company root domain use key "root_domain". Even if there's only 1 response, return it as a list/array in JSON array format.

Please return the response in the following JSON format (Do not return any additional commentary or explanations or notes with JSON object, only return the JSON):
[
{
"name": "<name>",
"root_domain": "<root_domain>"
}
]

Technology Summary:
[Insert Disclosure Documents Summary]

Commercialization Archetype (this run only):
[Insert single application title and optional description]

Remember: ONLY list companies relevant to this specific commercialization archetype`;

function normalizeCompanyWebsite(rootDomain: string): string {
  const s = String(rootDomain ?? "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  return `https://${s.replace(/^\/+/, "")}`;
}

/**
 * Runs the Gemini 3.1 Pro partner search once for the "Updated Prompt" flow.
 * Returns a string in the same format as just-links (company name + website per line) so the existing merge step works.
 */
export async function runSuggestedPartnerSearchOnceGeminiUpdatedPrompt(
  disclosureSummary: string,
  commercialApplications: { title: string; description?: string }[]
): Promise<string> {
  const apiKey = process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Suggested Partners (Updated Prompt) search requires GOOGLE_API_KEY. Get a key at https://aistudio.google.com/apikey and add it to .env"
    );
  }
  const { GoogleGenAI } = await import("@google/genai");
  const genai = new GoogleGenAI({ apiKey });

  const technologySummary = disclosureSummary.trim() || "(No disclosure summary provided.)";
  const archetypes =
    commercialApplications.length > 0
      ? commercialApplications
          .map((a, i) => `${i + 1}. ${a.title}${a.description ? `: ${a.description}` : ""}`)
          .join("\n")
      : "(No commercial applications listed.)";

  const mainPrompt = MAIN_PROMPT_TEMPLATE_UPDATED
    .replace("[Insert Disclosure Documents Summary]", technologySummary)
    .replace("[Insert numbered list of Commercial Applications]", archetypes);

  const response = await genai.models.generateContent({
    model: GEMINI_UPDATED_PROMPT_MODEL,
    contents: mainPrompt,
    config: {
      systemInstruction: SYSTEM_PROMPT_UPDATED,
    },
  });

  const raw = (response.text ?? "").trim();
  if (!raw) {
    throw new Error("No response from Gemini for suggested partner search (Updated Prompt)");
  }

  const jsonStr = extractJsonArray(raw);
  const arr = JSON.parse(jsonStr) as unknown;
  if (!Array.isArray(arr)) {
    throw new Error("Gemini Updated Prompt search did not return a JSON array");
  }

  const lines: string[] = [];
  for (const item of arr) {
    if (item && typeof item === "object" && "name" in item) {
      const name = String((item as { name?: unknown }).name ?? "").trim();
      const rootDomain = String((item as { root_domain?: unknown }).root_domain ?? "").trim();
      if (name) {
        const url = normalizeCompanyWebsite(rootDomain);
        lines.push(url ? `${name} | ${url}` : name);
      }
    }
  }

  return lines.join("\n");
}

/**
 * Runs the Gemini partner search once for a single commercial application (Commercial Split flow).
 * Uses MAIN_PROMPT_TEMPLATE_COMMERCIAL_SPLIT. Returns same format as just-links for merge step.
 */
export async function runSuggestedPartnerSearchOnceGeminiCommercialSplit(
  disclosureSummary: string,
  oneApplication: { title: string; description?: string }
): Promise<string> {
  const apiKey = process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Suggested Partners (Commercial Split) search requires GOOGLE_API_KEY. Get a key at https://aistudio.google.com/apikey and add it to .env"
    );
  }
  const { GoogleGenAI } = await import("@google/genai");
  const genai = new GoogleGenAI({ apiKey });

  const technologySummary = disclosureSummary.trim() || "(No disclosure summary provided.)";
  const archetypeText = oneApplication.title + (oneApplication.description ? `: ${oneApplication.description}` : "");

  const mainPrompt = MAIN_PROMPT_TEMPLATE_COMMERCIAL_SPLIT
    .replace("[Insert Disclosure Documents Summary]", technologySummary)
    .replace("[Insert single application title and optional description]", archetypeText);

  const response = await genai.models.generateContent({
    model: GEMINI_UPDATED_PROMPT_MODEL,
    contents: mainPrompt,
    config: {
      systemInstruction: SYSTEM_PROMPT_UPDATED,
    },
  });

  const raw = (response.text ?? "").trim();
  if (!raw) {
    throw new Error("No response from Gemini for suggested partner search (Commercial Split)");
  }

  const jsonStr = extractJsonArray(raw);
  const arr = JSON.parse(jsonStr) as unknown;
  if (!Array.isArray(arr)) {
    throw new Error("Gemini Commercial Split search did not return a JSON array");
  }

  const lines: string[] = [];
  for (const item of arr) {
    if (item && typeof item === "object" && "name" in item) {
      const name = String((item as { name?: unknown }).name ?? "").trim();
      const rootDomain = String((item as { root_domain?: unknown }).root_domain ?? "").trim();
      if (name) {
        const url = normalizeCompanyWebsite(rootDomain);
        lines.push(url ? `${name} | ${url}` : name);
      }
    }
  }

  return lines.join("\n");
}
