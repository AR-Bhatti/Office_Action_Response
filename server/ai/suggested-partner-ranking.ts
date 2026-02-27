/**
 * Rank merged list and pasted list entries.
 * Default: Gemini 2.5 Flash, temp 0.3, scores only; pass-through justification.
 * Just Links: Gemini 2.5 Flash, temp 1, web search to generate justification + scores; default 1,1,1 when no justification.
 * Updated Prompt: GPT 5.2 + web search, three prompts per company (metric_score + justification each), all companies in parallel.
 */

import type { SuggestedPartnerProject } from "@shared/schema";
import type { MergedCompany } from "@shared/schema";
import type { ComparisonResult } from "@shared/schema";
import type { RankedMergedRow, RankedPastedRow } from "@shared/schema";
import { extractJsonObject, openai } from "./utils";

const MODEL = "gemini-2.5-flash";
const TEMPERATURE = 0.3;

/** Use same model as prior-art-search so Google Search grounding is known to work. */
const MODEL_JUST_LINKS = "gemini-2.5-flash";
const TEMPERATURE_JUST_LINKS = 1;

/** Updated Prompt path: GPT 5.2 with web search, three prompts per company (metric_score + justification each), all companies in parallel. */
const MODEL_UPDATED_PROMPT_GPT = "gpt-5.2";

const METRICS_PROMPT = `
Evaluate this company against our technology and partnership goals. Use web search to find current information about the company (products, R&D, partnerships, financials). Return ONLY a JSON object with integer keys "metric_a", "metric_b", "metric_c", each from 1 to 5.

### Metric A: Technical & Strategic Fit (The "Need")
*Does this company currently care about this specific problem?*
- **1 (Very Low):** The company operates in the general sector but has no products or R&D related to our specific niche. (e.g., A Pharma company that only does Oncology, when our tech is Cardiovascular).
- **2 (Low):** The company has legacy products in this space but appears to be exiting the market or hasn't updated the product line in 5+ years.
- **3 (Moderate):** They have a product in this space. Our tech could likely be a "feature add-on" or an incremental improvement.
- **4 (High):** They are actively marketing a flagship product that has the exact *weakness* our technology solves.
- **5 (Very High):** They have publicly announced (in annual reports, press releases, or "Open Innovation" portals) that they are seeking solutions for this specific problem. Or, they are a direct competitor to a company that just launched a similar solution.

### Metric B: Innovation & Partnership History (The "Behavior")
*Does this company work with universities, or do they have "Not Invented Here" syndrome?*
- **1 (Very Low):** No record of external licensing, no academic partnerships, insular R&D culture.
- **2 (Low):** Only acquires fully formed startups; does not license early-stage university IP.
- **3 (Moderate):** Has a history of government grants (SBIR/STTR) but limited direct university licensing.
- **4 (High):** Frequent history of sponsoring university research or has a dedicated "University Relations" or "External R&D" team.
- **5 (Very High):** The company is a current or past licensee of our University, or a current member of our Industrial Liaison Program.

### Metric C: Capacity & Market Position (The "Ability")
*Do they have the money and the muscle to commercialize this?*
- **1 (Very Low):** Pre-revenue startup with low funding (Seed stage or less). High risk of bankruptcy.
- **2 (Low):** Small-cap company with declining stock or financial instability; or a massive conglomerate where our tech is too small to move the needle (get lost in the noise).
- **3 (Moderate):** Mid-sized company (SME) with stable revenue, or a well-funded Series B/C startup.
- **4 (High):** Market leader or "Number 2" player in the specific vertical looking for an edge to overtake the leader.
- **5 (Very High):** "Kingmaker" company—dominant market share, massive distribution channels, and strong cash reserves for R&D/Acquisitions.
`;

const METRICS_PROMPT_JUST_LINKS = `
You MUST use web search to find current information about this company before answering. Search for: recent partnerships, funding announcements, press releases, product launches, R&D focus, university or research collaborations, open innovation programs, and any signals that indicate interest in this technology and willingness to partner with a university.

Evaluate this company against our technology and partnership goals using the search results. Then produce a brief justification (2–4 sentences) explaining why this company is relevant and citing specific evidence from your search (e.g. a partnership, product, or announcement) that supports your scores.

Return ONLY a valid JSON object with these keys:
- "metric_a", "metric_b", "metric_c" (integers from 1 to 5)
- "justification" (string): your brief explanation of relevance and supporting evidence from web search. This field is required and must be non-empty.

### Metric A: Technical & Strategic Fit (The "Need")
*Does this company currently care about this specific problem?*
- **1 (Very Low):** The company operates in the general sector but has no products or R&D related to our specific niche. (e.g., A Pharma company that only does Oncology, when our tech is Cardiovascular).
- **2 (Low):** The company has legacy products in this space but appears to be exiting the market or hasn't updated the product line in 5+ years.
- **3 (Moderate):** They have a product in this space. Our tech could likely be a "feature add-on" or an incremental improvement.
- **4 (High):** They are actively marketing a flagship product that has the exact *weakness* our technology solves.
- **5 (Very High):** They have publicly announced (in annual reports, press releases, or "Open Innovation" portals) that they are seeking solutions for this specific problem. Or, they are a direct competitor to a company that just launched a similar solution.

### Metric B: Innovation & Partnership History (The "Behavior")
*Does this company work with universities, or do they have "Not Invented Here" syndrome?*
- **1 (Very Low):** No record of external licensing, no academic partnerships, insular R&D culture.
- **2 (Low):** Only acquires fully formed startups; does not license early-stage university IP.
- **3 (Moderate):** Has a history of government grants (SBIR/STTR) but limited direct university licensing.
- **4 (High):** Frequent history of sponsoring university research or has a dedicated "University Relations" or "External R&D" team.
- **5 (Very High):** The company is a current or past licensee of our University, or a current member of our Industrial Liaison Program.

### Metric C: Capacity & Market Position (The "Ability")
*Do they have the money and the muscle to commercialize this?*
- **1 (Very Low):** Pre-revenue startup with low funding (Seed stage or less). High risk of bankruptcy.
- **2 (Low):** Small-cap company with declining stock or financial instability; or a massive conglomerate where our tech is too small to move the needle (get lost in the noise).
- **3 (Moderate):** Mid-sized company (SME) with stable revenue, or a well-funded Series B/C startup.
- **4 (High):** Market leader or "Number 2" player in the specific vertical looking for an edge to overtake the leader.
- **5 (Very High):** "Kingmaker" company—dominant market share, massive distribution channels, and strong cash reserves for R&D/Acquisitions.
`;

// --- Updated Prompt: three independent prompts (response keys: metric_score, justification only) ---
const PROMPT_UPDATED_A = `
You MUST use web search to find current information about this company before answering. Search for: products, R&D focus, product launches, and whether they address this specific problem space.

Evaluate ONLY the following dimension for this company (do not evaluate or mention any other scoring dimensions):

**Technical & Strategic Fit (The "Need"):** Does this company currently care about this specific problem?
- **1 (Very Low):** The company operates in the general sector but has no products or R&D related to our specific niche. (e.g., A Pharma company that only does Oncology, when our tech is Cardiovascular).
- **2 (Low):** The company has legacy products in this space but appears to be exiting the market or hasn't updated the product line in 5+ years.
- **3 (Moderate):** They have a product in this space. Our tech could likely be a "feature add-on" or an incremental improvement.
- **4 (High):** They are actively marketing a flagship product that has the exact *weakness* our technology solves.
- **5 (Very High):** They have publicly announced (in annual reports, press releases, or "Open Innovation" portals) that they are seeking solutions for this specific problem. Or, they are a direct competitor to a company that just launched a similar solution.

Return ONLY a valid JSON object with these keys:
- "metric_score" (integer from 1 to 5)
- "justification" (string): brief explanation (2–4 sentences) for this dimension only, citing evidence from your search. Required and non-empty.
`;

const PROMPT_UPDATED_B = `
You MUST use web search to find current information about this company before answering. Search for: university partnerships, licensing, academic collaborations, open innovation, external R&D, and SBIR/STTR or similar.

Evaluate ONLY the following dimension for this company (do not evaluate or mention any other scoring dimensions):

**Innovation & Partnership History (The "Behavior"):** Does this company work with universities, or do they have "Not Invented Here" syndrome?
- **1 (Very Low):** No record of external licensing, no academic partnerships, insular R&D culture.
- **2 (Low):** Only acquires fully formed startups; does not license early-stage university IP.
- **3 (Moderate):** Has a history of government grants (SBIR/STTR) but limited direct university licensing.
- **4 (High):** Frequent history of sponsoring university research or has a dedicated "University Relations" or "External R&D" team.
- **5 (Very High):** The company is a current or past licensee of our University, or a current member of our Industrial Liaison Program.

Return ONLY a valid JSON object with these keys:
- "metric_score" (integer from 1 to 5)
- "justification" (string): brief explanation (2–4 sentences) for this dimension only, citing evidence from your search. Required and non-empty.
`;

const PROMPT_UPDATED_C = `
You MUST use web search to find current information about this company before answering. Search for: funding, revenue, market position, distribution, and ability to commercialize or partner.

Evaluate ONLY the following dimension for this company (do not evaluate or mention any other scoring dimensions):

**Capacity & Market Position (The "Ability"):** Do they have the money and the muscle to commercialize this?
- **1 (Very Low):** Pre-revenue startup with low funding (Seed stage or less). High risk of bankruptcy.
- **2 (Low):** Small-cap company with declining stock or financial instability; or a massive conglomerate where our tech is too small to move the needle (get lost in the noise).
- **3 (Moderate):** Mid-sized company (SME) with stable revenue, or a well-funded Series B/C startup.
- **4 (High):** Market leader or "Number 2" player in the specific vertical looking for an edge to overtake the leader.
- **5 (Very High):** "Kingmaker" company—dominant market share, massive distribution channels, and strong cash reserves for R&D/Acquisitions.

Return ONLY a valid JSON object with these keys:
- "metric_score" (integer from 1 to 5)
- "justification" (string): brief explanation (2–4 sentences) for this dimension only, citing evidence from your search. Required and non-empty.
`;

function clampScore(n: number): number {
  const v = Math.round(Number(n));
  return Math.min(5, Math.max(1, isNaN(v) ? 3 : v));
}

function clampScoreDefaultOne(n: number): number {
  const v = Math.round(Number(n));
  return Math.min(5, Math.max(1, isNaN(v) ? 1 : v));
}

async function scoreOneEntry(
  context: string,
  companyName: string,
  companyWebsite: string,
  justification: string
): Promise<{ metric_a: number; metric_b: number; metric_c: number }> {
  const apiKey = process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Ranking requires GOOGLE_API_KEY. Get a key at https://aistudio.google.com/apikey and add it to .env"
    );
  }
  const { GoogleGenAI } = await import("@google/genai");
  const genai = new GoogleGenAI({ apiKey });

  const userPrompt = `Context (our technology and applications):\n${context}\n\nCompany to evaluate:\n- Name: ${companyName}\n- Website: ${companyWebsite || "(none)"}\n- Justification/notes: ${justification || "(none)"}\n\n${METRICS_PROMPT}`;

  const response = await genai.models.generateContent({
    model: MODEL,
    contents: userPrompt,
    config: { temperature: TEMPERATURE, tools: [{ googleSearch: {} }] },
  });

  const content = response.text?.trim();
  if (!content) {
    return { metric_a: 3, metric_b: 3, metric_c: 3 };
  }

  try {
    const jsonStr = extractJsonObject(content);
    const parsed = JSON.parse(jsonStr) as Record<string, unknown>;
    return {
      metric_a: clampScore(Number(parsed.metric_a)),
      metric_b: clampScore(Number(parsed.metric_b)),
      metric_c: clampScore(Number(parsed.metric_c)),
    };
  } catch {
    return { metric_a: 3, metric_b: 3, metric_c: 3 };
  }
}

const DEFAULT_SCORE_JUST_LINKS = { metric_a: 1, metric_b: 1, metric_c: 1, justification: "" };

async function scoreOneEntryJustLinks(
  context: string,
  companyName: string,
  companyWebsite: string
): Promise<{ metric_a: number; metric_b: number; metric_c: number; justification: string }> {
  const apiKey = process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Ranking requires GOOGLE_API_KEY. Get a key at https://aistudio.google.com/apikey and add it to .env"
    );
  }
  const { GoogleGenAI } = await import("@google/genai");
  const genai = new GoogleGenAI({ apiKey });

  const userPrompt = `Context (our technology and applications):\n${context}\n\nCompany to evaluate:\n- Name: ${companyName}\n- Website: ${companyWebsite || "(none)"}\n\n${METRICS_PROMPT_JUST_LINKS}`;

  const response = await genai.models.generateContent({
    model: MODEL_JUST_LINKS,
    contents: userPrompt,
    config: { temperature: TEMPERATURE_JUST_LINKS, tools: [{ googleSearch: {} }] },
  });

  let content = (response.text ?? "").trim();
  if (!content) {
    const res = response as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const parts = res.candidates?.[0]?.content?.parts;
    if (parts?.length) content = parts.map((p) => p.text).filter(Boolean).join("").trim();
  }
  if (!content) {
    return DEFAULT_SCORE_JUST_LINKS;
  }

  try {
    const jsonStr = extractJsonObject(content);
    const parsed = JSON.parse(jsonStr) as Record<string, unknown>;
    const justification = typeof parsed.justification === "string" ? parsed.justification.trim() : "";
    return {
      metric_a: clampScoreDefaultOne(Number(parsed.metric_a)),
      metric_b: clampScoreDefaultOne(Number(parsed.metric_b)),
      metric_c: clampScoreDefaultOne(Number(parsed.metric_c)),
      justification: justification || "",
    };
  } catch {
    return DEFAULT_SCORE_JUST_LINKS;
  }
}

/** Updated Prompt: score one dimension via GPT 5.2 + web search; returns metric_score and justification. */
async function scoreOneDimensionUpdatedPromptGPT(
  context: string,
  companyName: string,
  companyWebsite: string,
  promptBody: string
): Promise<{ metric_score: number; justification: string }> {
  const userPrompt = `Context (our technology and applications):\n${context}\n\nCompany to evaluate:\n- Name: ${companyName}\n- Website: ${companyWebsite || "(none)"}\n\n${promptBody}`;
  const response = await openai.responses.create({
    model: MODEL_UPDATED_PROMPT_GPT,
    input: [{ role: "user" as const, content: userPrompt }],
    tools: [{ type: "web_search" as const }],
    tool_choice: "auto",
    reasoning: { effort: "high" as const },
    text: { verbosity: "medium" as const },
    max_output_tokens: 4096,
  });
  const content = (response.output_text ?? "").trim();
  if (!content) return { metric_score: 1, justification: "" };
  try {
    const jsonStr = extractJsonObject(content);
    const parsed = JSON.parse(jsonStr) as Record<string, unknown>;
    const score = clampScoreDefaultOne(Number(parsed.metric_score));
    const justification = typeof parsed.justification === "string" ? String(parsed.justification).trim() : "";
    return { metric_score: score, justification: justification || "" };
  } catch {
    return { metric_score: 1, justification: "" };
  }
}

/** Remove null bytes so PostgreSQL JSONB/text accepts the string. */
function sanitizeForJsonb(s: string): string {
  if (typeof s !== "string") return "";
  return s.replace(/\u0000/g, "");
}

function buildContext(project: SuggestedPartnerProject): string {
  const apps =
    project.commercialApplications && Array.isArray(project.commercialApplications)
      ? project.commercialApplications
          .map(
            (a: { title?: string; description?: string }) =>
              `- ${a.title ?? ""}${a.description ? `: ${a.description}` : ""}`
          )
          .join("\n")
      : "";
  return `Disclosure summary:\n${project.disclosureSummary ?? ""}\n\nCommercial applications:\n${apps}`.trim();
}

export interface RunRankingInput {
  project: SuggestedPartnerProject;
  mergedCompanies: MergedCompany[];
  comparisonRows: ComparisonResult["rows"];
  /** When true, use Gemini 2.0 Flash, temp 1, and generate justification via web search; default scores 1,1,1 when none. */
  justLinks?: boolean;
  /** When true (Updated Prompt route only), run three independent prompts per company via GPT 5.2 + web search, each returning metric_score + justification; map to metric_a/b/c and justification_a/b/c; all companies in parallel. */
  updatedPrompt?: boolean;
}

export interface RunRankingOutput {
  mergedRanked: RankedMergedRow[];
  pastedRanked: RankedPastedRow[];
}

export async function runSuggestedPartnerRanking(input: RunRankingInput): Promise<RunRankingOutput> {
  const { project, mergedCompanies, comparisonRows, justLinks, updatedPrompt } = input;
  const context = buildContext(project);

  if (updatedPrompt) {
    const mergedPromises = (mergedCompanies ?? []).map(async (c) => {
      const [resA, resB, resC] = await Promise.all([
        scoreOneDimensionUpdatedPromptGPT(context, c.company_name, c.company_website ?? "", PROMPT_UPDATED_A),
        scoreOneDimensionUpdatedPromptGPT(context, c.company_name, c.company_website ?? "", PROMPT_UPDATED_B),
        scoreOneDimensionUpdatedPromptGPT(context, c.company_name, c.company_website ?? "", PROMPT_UPDATED_C),
      ]);
      return {
        company_name: sanitizeForJsonb(c.company_name),
        company_website: sanitizeForJsonb(c.company_website ?? ""),
        lists_present: c.lists_present ?? 1,
        justification_a: sanitizeForJsonb(resA.justification),
        justification_b: sanitizeForJsonb(resB.justification),
        justification_c: sanitizeForJsonb(resC.justification),
        metric_a: resA.metric_score,
        metric_b: resB.metric_score,
        metric_c: resC.metric_score,
        commercial_archetypes: c.commercial_archetypes,
      } satisfies RankedMergedRow;
    });

    const pastedPromises = (comparisonRows ?? []).map(async (r) => {
      const [resA, resB, resC] = await Promise.all([
        scoreOneDimensionUpdatedPromptGPT(context, r.company_name, r.company_website ?? "", PROMPT_UPDATED_A),
        scoreOneDimensionUpdatedPromptGPT(context, r.company_name, r.company_website ?? "", PROMPT_UPDATED_B),
        scoreOneDimensionUpdatedPromptGPT(context, r.company_name, r.company_website ?? "", PROMPT_UPDATED_C),
      ]);
      return {
        company_name: sanitizeForJsonb(r.company_name),
        company_website: sanitizeForJsonb(r.company_website ?? ""),
        justification_a: sanitizeForJsonb(resA.justification),
        justification_b: sanitizeForJsonb(resB.justification),
        justification_c: sanitizeForJsonb(resC.justification),
        in_merged_list: r.in_merged_list,
        metric_a: resA.metric_score,
        metric_b: resB.metric_score,
        metric_c: resC.metric_score,
      } satisfies RankedPastedRow;
    });

    const [mergedRanked, pastedRanked] = await Promise.all([
      Promise.all(mergedPromises),
      Promise.all(pastedPromises),
    ]);

    const sum = (row: { metric_a: number; metric_b: number; metric_c: number }) =>
      row.metric_a + row.metric_b + row.metric_c;

    mergedRanked.sort((a, b) => sum(b) - sum(a));
    pastedRanked.sort((a, b) => sum(b) - sum(a));

    return { mergedRanked, pastedRanked };
  }

  if (justLinks) {
    const mergedPromises = (mergedCompanies ?? []).map(async (c) => {
      const result = await scoreOneEntryJustLinks(context, c.company_name, c.company_website ?? "");
      return {
        company_name: c.company_name,
        company_website: c.company_website ?? "",
        lists_present: c.lists_present ?? 1,
        justification: result.justification,
        justification_a: result.justification,
        justification_b: "",
        justification_c: "",
        metric_a: result.metric_a,
        metric_b: result.metric_b,
        metric_c: result.metric_c,
        commercial_archetypes: c.commercial_archetypes,
      } satisfies RankedMergedRow;
    });

    const pastedPromises = (comparisonRows ?? []).map(async (r) => {
      const result = await scoreOneEntryJustLinks(context, r.company_name, r.company_website ?? "");
      return {
        company_name: r.company_name,
        company_website: r.company_website ?? "",
        justification: result.justification,
        justification_a: result.justification,
        justification_b: "",
        justification_c: "",
        in_merged_list: r.in_merged_list,
        metric_a: result.metric_a,
        metric_b: result.metric_b,
        metric_c: result.metric_c,
      } satisfies RankedPastedRow;
    });

    const [mergedRanked, pastedRanked] = await Promise.all([
      Promise.all(mergedPromises),
      Promise.all(pastedPromises),
    ]);

    const sum = (row: { metric_a: number; metric_b: number; metric_c: number }) =>
      row.metric_a + row.metric_b + row.metric_c;

    mergedRanked.sort((a, b) => sum(b) - sum(a));
    pastedRanked.sort((a, b) => sum(b) - sum(a));

    return { mergedRanked, pastedRanked };
  }

  const mergedPromises = (mergedCompanies ?? []).map(async (c) => {
    const scores = await scoreOneEntry(
      context,
      c.company_name,
      c.company_website ?? "",
      c.justification ?? ""
    );
    const just = c.justification ?? "";
    return {
      company_name: c.company_name,
      company_website: c.company_website ?? "",
      lists_present: c.lists_present ?? 1,
      justification: just,
      justification_a: just,
      justification_b: "",
      justification_c: "",
      commercial_archetypes: c.commercial_archetypes,
      ...scores,
    } satisfies RankedMergedRow;
  });

  const pastedPromises = (comparisonRows ?? []).map(async (r) => {
    const scores = await scoreOneEntry(
      context,
      r.company_name,
      r.company_website ?? "",
      r.justification ?? ""
    );
    const just = r.justification ?? "";
    return {
      company_name: r.company_name,
      company_website: r.company_website ?? "",
      justification: just,
      justification_a: just,
      justification_b: "",
      justification_c: "",
      in_merged_list: r.in_merged_list,
      ...scores,
    } satisfies RankedPastedRow;
  });

  const [mergedRanked, pastedRanked] = await Promise.all([
    Promise.all(mergedPromises),
    Promise.all(pastedPromises),
  ]);

  const sum = (row: { metric_a: number; metric_b: number; metric_c: number }) =>
    row.metric_a + row.metric_b + row.metric_c;

  mergedRanked.sort((a, b) => sum(b) - sum(a));
  pastedRanked.sort((a, b) => sum(b) - sum(a));

  return { mergedRanked, pastedRanked };
}
