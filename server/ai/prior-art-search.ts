/**
 * Legacy prior art search flow (search plan + patent search + NPL search).
 * NOT USED by the app: prior-art search is done only via the single prompt in document-analysis.ts (runPriorArtSearchSingle) using Perplexity Chat Completions. Do not wire this module to POST /api/projects/:id/prior-art/search.
 */

import { openai, extractJsonObject } from "./utils";

/** Normalize Chat Completions message content to string (handles array of parts from reasoning models). */
function getMessageText(content: string | Array<{ type: string; text?: string }> | null | undefined): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content))
    return content.filter((p) => p.type === "text").map((p) => p.text ?? "").join("");
  return "";
}

// Steps 2 & 3: GPT-5 with web search. Steps 2.5 & 3.5: GPT-4o, no web search.
const MODEL_SEARCH = process.env.PRIOR_ART_MODEL_SEARCH ?? "gpt-5";
const MODEL_CONVERT = process.env.PRIOR_ART_MODEL_CONVERT ?? "gpt-4o";

/** True when the search model supports reasoning.effort (e.g. gpt-5). */
const SEARCH_MODEL_SUPPORTS_REASONING = MODEL_SEARCH.startsWith("gpt-5") || MODEL_SEARCH.startsWith("o1") || MODEL_SEARCH.startsWith("o3");

export interface SearchPlanEntry {
  id_num: number;
  concept_name: string;
  optimal_boolean_search_strings: string[];
  synonyms: string[];
  exclusions: string[];
  cpc_suggestions: string[];
  likely_journals: string[];
}

export interface PriorArtReference {
  type: "patent" | "article";
  referenceId: string;
  title: string;
  description: string;
  conceptCount: number;
  conceptList: number[];
  overlapStrength: ("Explicit" | "Generic" | "Weak")[];
}

export interface PriorArtSearchResult {
  references: PriorArtReference[];
  searchPlan?: SearchPlanEntry[];
}

// --- Step 1: Create Search Plan (GPT, json_object, High reasoning, Medium verbosity) ---

const STEP1_SYSTEM = `You are a prior-art planning specialist.

Your assignment is to read the inventor-supplied materials and the concepts map and produce a structured "search plan" as a json object that will be subsequently used to evaluate novelty as part of a prior art search.

AGAIN, THIS IS A JSON OBJECT!`;

const STEP1_USER_INSTRUCTIONS = `Instructions:
You will be provided a Concept Map that describes a list of core inventive concepts for an invention. Each entry in the concept map will include:
- Concept ID Number (which is an integer)
- Concept Name
- Concept Description (what the concept does and how it is realized)

Your task is to generate a search plan for each concept in the Concepts Map. Please return a JSON object called search_plan_columns where each entry corresponds to a single concept and has the following fields:
- id_num = Concept ID Number (integer)
- concept_name = Concept Name (string)
- optimal_boolean_search_strings = Collection of optimal boolean search strings (array of strings)
- synonyms = Any synonyms/aliases for the concept (array of strings)
- exclusions = exclusions (array of strings)
- cpc_suggestions = CPC/IPC suggestions (array of strings)
- likely_journals = likely relevant journals (array of strings)

For a given field in search_plan_columns if nothing shows up as relevant, just make the entry for that field an empty array.

It is important that you remember that search_plan_columns is a json object.`;

async function createSearchPlan(
  concepts: { id: number; title: string; description?: string }[],
  _preferredModel?: string
): Promise<SearchPlanEntry[]> {

  const conceptMapText = concepts
    .map(
      (c) =>
        `Core Inventive Concept ${c.id}:\nConcept ID Number: ${c.id}\nConcept Name: ${c.title}\nConcept Description: ${c.description || c.title}`
    )
    .join("\n\n");

  const response = await openai.chat.completions.create({
    model: MODEL_SEARCH,
    max_completion_tokens: 4096,
    messages: [
      { role: "system", content: STEP1_SYSTEM },
      { role: "user", content: STEP1_USER_INSTRUCTIONS },
      { role: "user", content: `Concept Map:\n${conceptMapText}` },
      { role: "user", content: "search_plan_columns" },
    ],
    response_format: { type: "json_object" },
  });

  const content = getMessageText(response.choices[0]?.message?.content);
  if (!content.trim()) {
    throw new Error("No response from AI for search plan");
  }

  const parsed = JSON.parse(content);
  return parsed.search_plan_columns || parsed;
}

// --- Step 2: Run Patent Search (GPT Model 5, Text, High reasoning, Web Search) ---

const STEP2_SYSTEM = `You are an expert patent drafter and researcher conducting a prior art search. Use the following search plan to conduct an exhaustive, jurisdiction-agnostic patent search for each core concept. Exclusively search on patents.google.com.`;

const STEP2_MSG1 = `You will be provided with a Concepts Map which covers the inventive concepts for an invention, some of which will be core concepts and others will be in optional concepts. Each concept in the Concept Map will include:
- An ID number
- A name for the concept
- A concept description

You will also be provided a Search Plan for the prior art search. For each core concept, this search plan will include:
- Concept ID number (so you can compare it to the Concept Map)
- A list of optimal boolean search strings
- A list of synonyms/aliases for the concept
- A list of exclusion terms
- A list of CPC/IPC suggestions
- A list of likely relevant journals`;

const STEP2_MSG2_INSTRUCTIONS = `Instructions:
Use the Search Plan to conduct an exhaustive, jurisdiction-agnostic patent search for each core concept. Exclusively search on patents.google.com.

Build a list of the MOST similar patent families to the invention (pick a representative patent per family). Define most similar as the patent families that teach the largest number of the core (and then optional concepts) from the Concepts Map. Collect the following information for each patent family prior art result:
- Representative patent number
- Count of concepts taught
- List of concepts taught (just concept ID's)
- For each concept taught, which of the three categories this teaching of the concept falls into (each concept taught will only correspond to a SINGLE category):
1. **"Explicit":** The reference teaches the concept exactly as described in the invention.
2. **"Generic":** The reference teaches a broad version (e.g., "fastener" instead of "bolt").
3. **"Weak":** The concept is implied or mentioned in passing but not detailed.
- Concise summary of the reference's overlap with the invention overall

Please then present this as a list of patent family prior art results with the above information.`;

async function runPatentSearchText(
  concepts: { id: number; title: string; description?: string }[],
  searchPlan: SearchPlanEntry[]
): Promise<string> {
  const conceptMapText = concepts
    .map(
      (c) =>
        `Core Inventive Concept ${c.id}:\nConcept ID Number: ${c.id}\nConcept Name: ${c.title}\nConcept Description: ${c.description || c.title}`
    )
    .join("\n\n");

  const searchPlanText = searchPlan
    .map(
      (sp) =>
        `Core Inventive Concept ${sp.id_num}:\nConcept ID Number:\n${sp.id_num}\nOptimal Boolean Search Strings:\n${sp.optimal_boolean_search_strings.join(", ")}\nSynonyms/Aliases:\n${sp.synonyms.join(", ")}\nExclusion Terms:\n${sp.exclusions.join(", ")}\nCPC/IPC Suggestions:\n${sp.cpc_suggestions.join(", ")}\nRelevant Journals:\n${sp.likely_journals.join(", ")}`
    )
    .join("\n\n");

  const input = [
    { role: "user" as const, content: STEP2_MSG1 },
    { role: "user" as const, content: STEP2_MSG2_INSTRUCTIONS },
    { role: "user" as const, content: `Concept Map:\n${conceptMapText}` },
    { role: "user" as const, content: `Search Plan:\n${searchPlanText}` },
  ];

  const response = await openai.responses.create({
    model: MODEL_SEARCH,
    instructions: STEP2_SYSTEM,
    input,
    tools: [{ type: "web_search" }],
    tool_choice: "auto",
    ...(SEARCH_MODEL_SUPPORTS_REASONING && { reasoning: { effort: "high" } }),
    max_output_tokens: 16384,
  });

  const text = response.output_text;
  if (!text || typeof text !== "string") {
    throw new Error("No response from GPT for patent search");
  }
  return text;
}

// --- Step 2.5: Convert Patent Search to JSON (GPT 4o, temp 0.10, max 16384) ---

const STEP2_5_SYSTEM = `Please convert the relevant content from the following text outlining patent family prior art search results into a JSON object that is called patent_search. Each entry in the object patent_search should correspond to a single patent family from the text and have the following fields:
- prior_art_patent_num = representative patent number (string)
- prior_art_title = patent title if available, otherwise same as prior_art_patent_num (string)
- concept_count = count of concepts taught (integer)
- concept_list = list of ID's of concepts taught (array of integers)
- overlap_strength = for each concept in concept_list, there should be a single string indicator of the strength of the overlap. Each string in the array of strings should have one of the following values: "Explicit", "Generic", "Weak"
- prior_art_patent_summary = Concise summary of the reference's overlap with the invention (string)

Please just return patent_search.`;

async function convertPatentSearchToJson(step2Output: string): Promise<PriorArtReference[]> {
  const response = await openai.chat.completions.create({
    model: MODEL_CONVERT,
    temperature: 0.1,
    max_completion_tokens: 16384,
    messages: [
      { role: "system", content: STEP2_5_SYSTEM },
      { role: "user", content: step2Output },
      { role: "user", content: "patent_search" },
    ],
    response_format: { type: "json_object" },
  });

  const content = getMessageText(response.choices[0]?.message?.content);
  if (!content.trim()) {
    throw new Error("No response from AI for patent search JSON conversion");
  }

  const jsonStr = extractJsonObject(content);
  const parsed = JSON.parse(jsonStr);
  const patentResults = Array.isArray(parsed.patent_search) ? parsed.patent_search : [];

  return patentResults.map((p: any) => ({
    type: "patent" as const,
    referenceId: p.prior_art_patent_num ?? "",
    title: p.prior_art_title ?? p.prior_art_patent_num ?? "",
    description: p.prior_art_patent_summary ?? "",
    conceptCount: p.concept_count ?? 0,
    conceptList: Array.isArray(p.concept_list) ? p.concept_list : [],
    overlapStrength: Array.isArray(p.overlap_strength) ? p.overlap_strength : [],
  }));
}

// --- Step 3: Run NPL Search (GPT Model 5, Text, High reasoning, Web Search) ---

const STEP3_SYSTEM = `You are an expert patent drafter and researcher conducting a prior art search. Use the following search plan and concept map to conduct an exhaustive, jurisdiction-agnostic prior art search for each core concept.`;

const STEP3_MSG1 = `Use the following Search Plan to conduct an exhaustive, non-patent literature search for each core concept in the Concept Map. The Search Plan includes suggestions for journals to search in, but you can search beyond those journals. Make sure you have a deep understanding of the Concept Map, as well.

Build a list of the MOST similar non-patent literature to the invention. Define most similar as the non-patent literature reference that teaches the largest number of the concepts from the Concept Map. Return a list of each prior art result with the following fields for each:
- non-patent literature title / link (please write out the full link as opposed to creating a hyperlink)
- count of concepts taught
- list of concepts taught (just concept IDs)
- For each concept taught, which of the three categories this teaching of the concept falls into (each concept taught will only correspond to a SINGLE category):
1. **"Explicit":** The reference teaches the concept exactly as described in the invention.
2. **"Generic":** The reference teaches a broad version (e.g., "fastener" instead of "bolt").
3. **"Weak":** The concept is implied or mentioned in passing but not detailed.
- concise summary of the reference's overlap with the invention overall`;

async function runNPLSearchText(
  concepts: { id: number; title: string; description?: string }[],
  searchPlan: SearchPlanEntry[]
): Promise<string> {
  const conceptMapText = concepts
    .map(
      (c) =>
        `Core Inventive Concept ${c.id}:\nConcept ID Number: ${c.id}\nConcept Name: ${c.title}\nConcept Description: ${c.description || c.title}`
    )
    .join("\n\n");

  const searchPlanText = searchPlan
    .map(
      (sp) =>
        `Core Inventive Concept ${sp.id_num}:\nConcept ID Number:\n${sp.id_num}\nOptimal Boolean Search Strings:\n${sp.optimal_boolean_search_strings.join(", ")}\nSynonyms/Aliases:\n${sp.synonyms.join(", ")}\nExclusion Terms:\n${sp.exclusions.join(", ")}\nCPC/IPC Suggestions:\n${sp.cpc_suggestions.join(", ")}\nRelevant Journals:\n${sp.likely_journals.join(", ")}`
    )
    .join("\n\n");

  const input = [
    { role: "user" as const, content: STEP3_MSG1 },
    { role: "user" as const, content: `Concept Map:\n${conceptMapText}` },
    { role: "user" as const, content: `Search Plan:\n${searchPlanText}` },
  ];

  const response = await openai.responses.create({
    model: MODEL_SEARCH,
    instructions: STEP3_SYSTEM,
    input,
    tools: [{ type: "web_search" }],
    tool_choice: "auto",
    ...(SEARCH_MODEL_SUPPORTS_REASONING && { reasoning: { effort: "high" } }),
    max_output_tokens: 16384,
  });

  const text = response.output_text;
  if (!text || typeof text !== "string") {
    throw new Error("No response from GPT for NPL search");
  }
  return text;
}

// --- Step 3.5: Convert NPL Search to JSON (GPT 4o, temp 0.10, max 16384) ---

const STEP3_5_SYSTEM = `Please convert the relevant content from the following text outlining prior art search results into a JSON object that is called npl_search. Each entry in the object npl_search should correspond to a single prior art result from the text and have the following fields:
- prior_art_title = title of prior art (string)
- prior_art_link = full link to prior art (string) (null if no link exists)
- concept_count = count of concepts taught (integer)
- concept_list = list of ID's of concepts taught (array of integers)
- overlap_strength = for each concept in concept_list, there should be a single string indicator of the strength of the overlap. Each string in the array of strings should have one of the following values: "Explicit", "Generic", "Weak"
- prior_art_npl_summary = Concise summary of the reference's overlap with the invention (string)

Please just return npl_search.`;

async function convertNPLSearchToJson(step3Output: string): Promise<PriorArtReference[]> {
  const response = await openai.chat.completions.create({
    model: MODEL_CONVERT,
    temperature: 0.1,
    max_completion_tokens: 16384,
    messages: [
      { role: "system", content: STEP3_5_SYSTEM },
      { role: "user", content: step3Output },
      { role: "user", content: "npl_search" },
    ],
    response_format: { type: "json_object" },
  });

  const content = getMessageText(response.choices[0]?.message?.content);
  if (!content.trim()) {
    throw new Error("No response from AI for NPL search JSON conversion");
  }

  const jsonStr = extractJsonObject(content);
  const parsed = JSON.parse(jsonStr);
  const nplResults = Array.isArray(parsed.npl_search) ? parsed.npl_search : [];

  return nplResults.map((n: any) => ({
    type: "article" as const,
    referenceId: n.prior_art_link ?? n.prior_art_title ?? "",
    title: n.prior_art_title ?? "",
    description: n.prior_art_npl_summary ?? "",
    conceptCount: n.concept_count ?? 0,
    conceptList: Array.isArray(n.concept_list) ? n.concept_list : [],
    overlapStrength: Array.isArray(n.overlap_strength) ? n.overlap_strength : [],
  }));
}

// --- Gemini fallback (when OpenAI Responses API / web search is unavailable) ---

async function runPatentSearchGemini(
  concepts: { id: number; title: string; description?: string }[],
  searchPlan: SearchPlanEntry[]
): Promise<PriorArtReference[]> {
  if (!process.env.GOOGLE_API_KEY) throw new Error("GOOGLE_API_KEY required for Gemini fallback.");
  const { GoogleGenAI } = await import("@google/genai");
  const genai = new GoogleGenAI({ apiKey: process.env.GOOGLE_API_KEY });
  const conceptMapText = concepts
    .map(
      (c) =>
        `Core Inventive Concept ${c.id}:\nConcept ID Number: ${c.id}\nConcept Name: ${c.title}\nConcept Description: ${c.description || c.title}`
    )
    .join("\n\n");
  const searchPlanText = searchPlan
    .map(
      (sp) =>
        `Core Inventive Concept ${sp.id_num}:\nConcept ID Number: ${sp.id_num}\nOptimal Boolean Search Strings: ${sp.optimal_boolean_search_strings.join(", ")}\nSynonyms/Aliases: ${sp.synonyms.join(", ")}\nExclusion Terms: ${sp.exclusions.join(", ")}\nCPC/IPC Suggestions: ${sp.cpc_suggestions.join(", ")}\nRelevant Journals: ${sp.likely_journals.join(", ")}`
    )
    .join("\n\n");
  const prompt = `You are an expert patent drafter conducting a prior art search. Use the search plan to search on patents.google.com.

Concept Map:\n${conceptMapText}

Search Plan:\n${searchPlanText}

Return ONLY a JSON object with key "patent_search": array of { "prior_art_patent_num", "prior_art_title", "concept_count", "concept_list", "overlap_strength" (array of "Explicit"|"Generic"|"Weak"), "prior_art_patent_summary" }. No markdown.`;
  const response = await genai.models.generateContent({
    model: "gemini-2.0-flash",
    contents: prompt,
    config: { tools: [{ googleSearch: {} }], temperature: 0.2 },
  });
  const content = response.text;
  if (!content) throw new Error("No response from Gemini for patent search");
  let parsed: { patent_search?: unknown[] };
  try {
    const jsonStr = extractJsonObject(content);
    parsed = JSON.parse(jsonStr);
  } catch {
    try {
      parsed = JSON.parse(content.trim());
    } catch {
      console.warn("Gemini patent search: response contained no valid JSON, returning no results.");
      return [];
    }
  }
  const list = Array.isArray(parsed.patent_search) ? parsed.patent_search : [];
  return list.map((p: any) => ({
    type: "patent" as const,
    referenceId: p.prior_art_patent_num ?? "",
    title: p.prior_art_title ?? p.prior_art_patent_num ?? "",
    description: p.prior_art_patent_summary ?? "",
    conceptCount: p.concept_count ?? 0,
    conceptList: Array.isArray(p.concept_list) ? p.concept_list : [],
    overlapStrength: Array.isArray(p.overlap_strength) ? p.overlap_strength : [],
  }));
}

async function runNPLSearchGemini(
  concepts: { id: number; title: string; description?: string }[],
  searchPlan: SearchPlanEntry[]
): Promise<PriorArtReference[]> {
  if (!process.env.GOOGLE_API_KEY) throw new Error("GOOGLE_API_KEY required for Gemini fallback.");
  const { GoogleGenAI } = await import("@google/genai");
  const genai = new GoogleGenAI({ apiKey: process.env.GOOGLE_API_KEY });
  const conceptMapText = concepts
    .map(
      (c) =>
        `Core Inventive Concept ${c.id}:\nConcept ID Number: ${c.id}\nConcept Name: ${c.title}\nConcept Description: ${c.description || c.title}`
    )
    .join("\n\n");
  const searchPlanText = searchPlan
    .map(
      (sp) =>
        `Core Inventive Concept ${sp.id_num}:\nConcept ID Number: ${sp.id_num}\nOptimal Boolean Search Strings: ${sp.optimal_boolean_search_strings.join(", ")}\nSynonyms/Aliases: ${sp.synonyms.join(", ")}\nExclusion Terms: ${sp.exclusions.join(", ")}\nCPC/IPC Suggestions: ${sp.cpc_suggestions.join(", ")}\nRelevant Journals: ${sp.likely_journals.join(", ")}`
    )
    .join("\n\n");
  const prompt = `You are an expert patent drafter conducting a non-patent literature prior art search.

Concept Map:\n${conceptMapText}

Search Plan:\n${searchPlanText}

Return ONLY a JSON object with key "npl_search": array of { "prior_art_title", "prior_art_link", "concept_count", "concept_list", "overlap_strength" (array of "Explicit"|"Generic"|"Weak"), "prior_art_npl_summary" }. No markdown.`;
  const response = await genai.models.generateContent({
    model: "gemini-2.0-flash",
    contents: prompt,
    config: { tools: [{ googleSearch: {} }], temperature: 0.2 },
  });
  const content = response.text;
  if (!content) throw new Error("No response from Gemini for NPL search");
  let parsed: { npl_search?: unknown[] };
  try {
    const jsonStr = extractJsonObject(content);
    parsed = JSON.parse(jsonStr);
  } catch {
    try {
      parsed = JSON.parse(content.trim());
    } catch {
      console.warn("Gemini NPL search: response contained no valid JSON, returning no results.");
      return [];
    }
  }
  const list = Array.isArray(parsed.npl_search) ? parsed.npl_search : [];
  return list.map((n: any) => ({
    type: "article" as const,
    referenceId: n.prior_art_link ?? n.prior_art_title ?? "",
    title: n.prior_art_title ?? "",
    description: n.prior_art_npl_summary ?? "",
    conceptCount: n.concept_count ?? 0,
    conceptList: Array.isArray(n.concept_list) ? n.concept_list : [],
    overlapStrength: Array.isArray(n.overlap_strength) ? n.overlap_strength : [],
  }));
}

async function runPatentChain(
  concepts: { id: number; title: string; description?: string }[],
  searchPlan: SearchPlanEntry[]
): Promise<PriorArtReference[]> {
  try {
    const text = await runPatentSearchText(concepts, searchPlan);
    return convertPatentSearchToJson(text);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (process.env.GOOGLE_API_KEY) {
      console.warn("OpenAI patent search failed:", msg, "- using Gemini fallback.");
      return runPatentSearchGemini(concepts, searchPlan);
    }
    throw err;
  }
}

async function runNPLChain(
  concepts: { id: number; title: string; description?: string }[],
  searchPlan: SearchPlanEntry[]
): Promise<PriorArtReference[]> {
  try {
    const text = await runNPLSearchText(concepts, searchPlan);
    return convertNPLSearchToJson(text);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (process.env.GOOGLE_API_KEY) {
      console.warn("OpenAI NPL search failed:", msg, "- using Gemini fallback.");
      return runNPLSearchGemini(concepts, searchPlan);
    }
    throw err;
  }
}

// --- Main orchestrator: Step 1, then (Step 2 → 2.5) || (Step 3 → 3.5) ---

export async function searchPriorArt(
  _summary: string,
  concepts: { id: number; title: string; description?: string }[],
  preferredModel?: string
): Promise<PriorArtSearchResult> {
  const searchPlan = await createSearchPlan(concepts, preferredModel);

  const [patentResults, nplResults] = await Promise.all([
    runPatentChain(concepts, searchPlan),
    runNPLChain(concepts, searchPlan),
  ]);

  return {
    references: [...patentResults, ...nplResults],
    searchPlan,
  };
}
