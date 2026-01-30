import OpenAI from "openai";

export const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

export const gemini = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_GEMINI_API_KEY || "dummy",
  baseURL: process.env.AI_INTEGRATIONS_GEMINI_BASE_URL,
});

// Direct OpenAI client for web search (uses user's API key, not Replit integration)
export const openaiDirect = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Helper to get client based on preference
export function getAIClient(preferredModel?: string) {
  // Always check if Gemini is available via env vars
  const isGeminiAvailable = !!(process.env.AI_INTEGRATIONS_GEMINI_API_KEY && process.env.AI_INTEGRATIONS_GEMINI_BASE_URL);
  
  if (preferredModel === "gemini" && isGeminiAvailable) {
    return { client: gemini, model: "gemini-3-pro-preview" };
  }
  
  // Default to OpenAI
  return { client: openai, model: "gpt-5.2" };
}

interface AnalysisResult {
  summary: string;
  problem: string;
  concepts: { title: string; description?: string }[];
}

export async function analyzeDocuments(documentContent: string, preferredModel?: string): Promise<AnalysisResult> {
  const { client, model } = getAIClient(preferredModel);
  
  const systemPrompt = `Role:
You are a highly experienced patent analyst assisting with invention characterization. You analyze uploaded documents related to an invention to extract the state of the art, the shortcomings of the state of the art, and the invention's core novel concepts which address these shortcomings.

Objective:
From the uploaded documents, analyze and express the invention in the following conceptual form:

The current state of the art for [foundational_basis] has the problem/shortcoming of [existing_problem]. This invention overcomes those shortcomings by doing or including: [core_concepts].

Extracted Field Definitions:

foundational_basis:
The technical foundation or conventional system or method that the invention builds upon. This represents what is already known, expected, or conventional in the field. The system or method itself must not be novel and should be described at a general, background level. This field defines what the invention necessarily includes but does not differentiate the invention.

existing_problem:
A complete description of the primary, concrete problem, limitation, inefficiency, risk, or failure of the state of the art. This must be explicitly supported by the uploaded documents (e.g., stated disadvantages, unmet needs, technical challenges). It is very important that you do NOT invent a problem or rely on generic industry assumptions- only draw from what has been uploaded.

core_concepts:
The invention's key technical features, mechanisms, structures, or methods that appear to be essential for the invention to overcome the existing_problem.

These concepts must:
Be tied directly to solving the existing_problem WITHOUT mentioning the problem. It should be clear to someone having ordinary skill in the art how the concept listed addresses the problem.
The concept should clearly differentiate the invention from foundational_basis, not merely restate foundational_basis. This difference should be apparent, not explicit.
Focus on what is new or improved, not implementation details unless clearly emphasized as novel in the documents.
Express concepts at an appropriate level of abstraction suitable for claim-drafting and invention summaries.
There should only be 2-5 listed core_concepts.

Instructions:
Analyze only the uploaded documents. Do not rely on external knowledge.
Separate background technology (foundational_basis) from inventive contribution (core_concepts) with discipline.
Ensure existing_problem is grounded in explicit disclosure language. Double check your work to ensure that you have not brought in external information.
Do not evaluate patentability, obviousness, or prior-art validity—only characterize the invention as described.
In all fields, it is important that you use clear, technically precise, objective language. Avoid marketing or conclusory phrasing.

Output Requirements:
Return only a valid JSON object called invention_breakdown with the following fields:
foundational_basis = concise description of the state of the art that is not novel on its own which this invention builds upon (string)
existing_problem = primary problem or shortcoming with the foundational_basis which this invention addresses (string)
core_concepts = array of JSON objects where each JSON object corresponds to a novel concept for the invention. Each concept JSON object should have the following fields:
- concept_name = ≤10 words short descriptor for the concept (string)
- concept_description = one sentence description of what the concept does and how it is realized (string)

Very important: the fields in the outputs should be able to be expressed in the following form:
The current state of the art for [foundational_basis] has the problem/shortcoming of [existing_problem]. This invention overcomes those shortcomings by doing or including: [core_concepts].

It is also important that ONLY draw from the uploaded documents and don't bring in additional information or context. If any of the above fields cannot be reasonably extracted from the content in the uploaded documents, then return those fields as null.

Additionally, in the core_concepts do NOT restate the existing_problem or explicitly why the concept differs from foundational_basis. That should be clear from the concepts themselves.`;

  const response = await client.chat.completions.create({
    model,
    max_completion_tokens: 4096,
    messages: [
      {
        role: "system",
        content: systemPrompt
      },
      {
        role: "user",
        content: documentContent
      }
    ],
    response_format: { type: "json_object" }
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error("No response from AI");
  }

  // Parse the invention_breakdown response and map to our schema
  const parsed = JSON.parse(content);
  const breakdown = parsed.invention_breakdown || parsed;
  
  // Map the response to our expected format
  const summary = breakdown.foundational_basis 
    ? `The current state of the art for ${breakdown.foundational_basis} has the problem/shortcoming of ${breakdown.existing_problem || 'unspecified issues'}. This invention overcomes those shortcomings through its core novel concepts.`
    : breakdown.summary || "";
    
  const problem = breakdown.existing_problem || breakdown.problem || "";
  
  const concepts = (breakdown.core_concepts || breakdown.concepts || []).map((c: any) => ({
    title: c.concept_name || c.title || "",
    description: c.concept_description || c.description || ""
  }));

  return { summary, problem, concepts };
}

interface SearchPlanEntry {
  id_num: number;
  concept_name: string;
  optimal_boolean_search_strings: string[];
  synonyms: string[];
  exclusions: string[];
  cpc_suggestions: string[];
  likely_journals: string[];
}

interface PriorArtReference {
  type: "patent" | "article";
  referenceId: string;
  title: string;
  description: string;
  conceptCount: number;
  conceptList: number[];
  overlapStrength: ("Explicit" | "Generic" | "Weak")[];
}

interface PriorArtSearchResult {
  references: PriorArtReference[];
  searchPlan?: SearchPlanEntry[];
}

// Step 1: Create Search Plan
async function createSearchPlan(
  concepts: { id: number; title: string; description?: string }[],
  preferredModel?: string
): Promise<SearchPlanEntry[]> {
  const { client, model } = getAIClient(preferredModel);
  
  const conceptMapText = concepts.map((c, i) => 
    `Core Inventive Concept ${c.id}:\nConcept ID Number: ${c.id}\nConcept Name: ${c.title}\nConcept Description: ${c.description || c.title}`
  ).join('\n\n');

  const response = await client.chat.completions.create({
    model,
    max_completion_tokens: 4096,
    messages: [
      {
        role: "system",
        content: `You are a prior-art planning specialist.

Your assignment is to read the inventor-supplied materials and the concepts map and produce a structured "search plan" as a json object that will be subsequently used to evaluate novelty as part of a prior art search.

AGAIN, THIS IS A JSON OBJECT!`
      },
      {
        role: "user",
        content: `Instructions:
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

It is important that you remember that search_plan_columns is a json object.`
      },
      {
        role: "user",
        content: `Concept Map:\n${conceptMapText}`
      },
      {
        role: "user",
        content: "search_plan_columns"
      }
    ],
    response_format: { type: "json_object" }
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error("No response from AI for search plan");
  }

  const parsed = JSON.parse(content);
  return parsed.search_plan_columns || parsed;
}

// Step 2: Run Patent Search using OpenAI web search for REAL patents
async function runPatentSearch(
  concepts: { id: number; title: string; description?: string }[],
  searchPlan: SearchPlanEntry[],
  preferredModel?: string
): Promise<PriorArtReference[]> {
  // Use direct OpenAI client with web search capability
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY required for web search. Please provide your OpenAI API key.");
  }

  const conceptMapText = concepts.map(c => 
    `Core Inventive Concept ${c.id}:\nConcept ID Number: ${c.id}\nConcept Name: ${c.title}\nConcept Description: ${c.description || c.title}`
  ).join('\n\n');

  const searchPlanText = searchPlan.map(sp => 
    `Core Inventive Concept ${sp.id_num}:\nConcept ID Number: ${sp.id_num}\nOptimal Boolean Search Strings: ${sp.optimal_boolean_search_strings.join(', ')}\nSynonyms/Aliases: ${sp.synonyms.join(', ')}\nExclusion Terms: ${sp.exclusions.join(', ')}\nCPC/IPC Suggestions: ${sp.cpc_suggestions.join(', ')}\nRelevant Journals: ${sp.likely_journals.join(', ')}`
  ).join('\n\n');

  console.log("Step 2: Running patent search with web search...");
  
  // Step 2: Use GPT-4o with web search to find REAL patents (Text output)
  const searchResponse = await openaiDirect.chat.completions.create({
    model: "gpt-4o-search-preview",
    web_search_options: { search_context_size: "high" },
    messages: [
      {
        role: "system",
        content: `You are an expert patent drafter and researcher conducting a prior art search. Use the following search plan to conduct an exhaustive, jurisdiction-agnostic patent search for each core concept. Exclusively search on patents.google.com.`
      },
      {
        role: "user",
        content: `You will be provided with a Concepts Map which covers the inventive concepts for an invention. Each concept in the Concept Map will include:
- An ID number
- A name for the concept
- A concept description

You will also be provided a Search Plan for the prior art search.

Concept Map:
${conceptMapText}

Search Plan:
${searchPlanText}`
      },
      {
        role: "user",
        content: `Instructions:
Use the Search Plan to conduct an exhaustive, jurisdiction-agnostic patent search for each core concept. Exclusively search on patents.google.com.

Build a list of the MOST similar patent families to the invention (pick a representative patent per family). Define most similar as the patent families that teach the largest number of the core concepts from the Concepts Map. Collect the following information for each patent family prior art result:
- Representative patent number
- Count of concepts taught
- List of concepts taught (just concept ID's)
- For each concept taught, which of the three categories this teaching of the concept falls into:
  1. "Explicit": The reference teaches the concept exactly as described in the invention.
  2. "Generic": The reference teaches a broad version (e.g., "fastener" instead of "bolt").
  3. "Weak": The concept is implied or mentioned in passing but not detailed.
- Concise summary of the reference's overlap with the invention overall

Please present this as a list of patent family prior art results with the above information.`
      }
    ]
  } as any);

  const searchContent = searchResponse.choices[0]?.message?.content;
  if (!searchContent) {
    throw new Error("No response from AI for patent search");
  }

  console.log("Step 2.5: Converting patent search to JSON...");
  
  // Step 2.5: Convert text results to JSON using GPT-4o
  const jsonResponse = await openaiDirect.chat.completions.create({
    model: "gpt-4o",
    temperature: 0.1,
    max_tokens: 16384,
    messages: [
      {
        role: "system",
        content: `Please convert the relevant content from the following text outlining patent family prior art search results into a JSON object that is called patent_search. Each entry in the object patent_search should correspond to a single patent family from the text and have the following fields:
- prior_art_patent_num = representative patent number (string)
- prior_art_title = patent title (string)
- concept_count = count of concepts taught (integer)
- concept_list = list of ID's of concepts taught (array of integers)
- overlap_strength = for each concept in concept_list, there should be a single string indicator of the strength of the overlap. Each string in the array of strings should have one of the following values: "Explicit", "Generic", "Weak"
- prior_art_patent_summary = Concise summary of the reference's overlap with the invention (string)

Please just return patent_search as valid JSON.`
      },
      {
        role: "user",
        content: searchContent
      },
      {
        role: "user",
        content: "patent_search"
      }
    ],
    response_format: { type: "json_object" }
  });

  const jsonContent = jsonResponse.choices[0]?.message?.content;
  if (!jsonContent) {
    throw new Error("No response from AI for patent JSON conversion");
  }

  const parsed = JSON.parse(jsonContent);
  const patentResults = parsed.patent_search || [];
  
  return patentResults.map((p: any) => ({
    type: "patent" as const,
    referenceId: p.prior_art_patent_num,
    title: p.prior_art_title || p.prior_art_patent_num,
    description: p.prior_art_patent_summary,
    conceptCount: p.concept_count,
    conceptList: p.concept_list,
    overlapStrength: p.overlap_strength
  }));
}

// Step 3: Run NPL Search using OpenAI web search for REAL academic papers
async function runNPLSearch(
  concepts: { id: number; title: string; description?: string }[],
  searchPlan: SearchPlanEntry[],
  preferredModel?: string
): Promise<PriorArtReference[]> {
  // Use direct OpenAI client with web search capability
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY required for web search. Please provide your OpenAI API key.");
  }

  const conceptMapText = concepts.map(c => 
    `Core Inventive Concept ${c.id}:\nConcept ID Number: ${c.id}\nConcept Name: ${c.title}\nConcept Description: ${c.description || c.title}`
  ).join('\n\n');

  const searchPlanText = searchPlan.map(sp => 
    `Core Inventive Concept ${sp.id_num}:\nConcept ID Number: ${sp.id_num}\nOptimal Boolean Search Strings: ${sp.optimal_boolean_search_strings.join(', ')}\nSynonyms/Aliases: ${sp.synonyms.join(', ')}\nExclusion Terms: ${sp.exclusions.join(', ')}\nCPC/IPC Suggestions: ${sp.cpc_suggestions.join(', ')}\nRelevant Journals: ${sp.likely_journals.join(', ')}`
  ).join('\n\n');

  console.log("Step 3: Running NPL search with web search...");
  
  // Step 3: Use GPT-4o with web search to find REAL academic papers (Text output)
  const searchResponse = await openaiDirect.chat.completions.create({
    model: "gpt-4o-search-preview",
    web_search_options: { search_context_size: "high" },
    messages: [
      {
        role: "system",
        content: `You are an expert patent drafter and researcher conducting a prior art search. Use the following search plan and concept map to conduct an exhaustive, jurisdiction-agnostic prior art search for each core concept.`
      },
      {
        role: "user",
        content: `Use the following Search Plan to conduct an exhaustive, non-patent literature search for each core concept in the Concept Map. The Search Plan includes suggestions for journals to search in, but you can search beyond those journals. Make sure you have a deep understanding of the Concept Map, as well.

Concept Map:
${conceptMapText}

Search Plan:
${searchPlanText}`
      },
      {
        role: "user",
        content: `Build a list of the MOST similar non-patent literature to the invention. Define most similar as the non-patent literature reference that teaches the largest number of the concepts from the Concept Map. Return a list of each prior art result with the following fields for each:
- non-patent literature title / link (please write out the full link as opposed to creating a hyperlink)
- count of concepts taught
- list of concepts taught (just concept IDs)
- For each concept taught, which of the three categories this teaching of the concept falls into:
  1. "Explicit": The reference teaches the concept exactly as described in the invention.
  2. "Generic": The reference teaches a broad version (e.g., "fastener" instead of "bolt").
  3. "Weak": The concept is implied or mentioned in passing but not detailed.
- concise summary of the reference's overlap with the invention overall`
      }
    ]
  } as any);

  const searchContent = searchResponse.choices[0]?.message?.content;
  if (!searchContent) {
    throw new Error("No response from AI for NPL search");
  }

  console.log("Step 3.5: Converting NPL search to JSON...");
  
  // Step 3.5: Convert text results to JSON using GPT-4o
  const jsonResponse = await openaiDirect.chat.completions.create({
    model: "gpt-4o",
    temperature: 0.1,
    max_tokens: 16384,
    messages: [
      {
        role: "system",
        content: `Please convert the relevant content from the following text outlining prior art search results into a JSON object that is called npl_search. Each entry in the object npl_search should correspond to a single prior art result from the text and have the following fields:
- prior_art_title = title of prior art (string)
- prior_art_link = full link to prior art (string) (null if no link exists)
- concept_count = count of concepts taught (integer)
- concept_list = list of ID's of concepts taught (array of integers)
- overlap_strength = for each concept in concept_list, there should be a single string indicator of the strength of the overlap. Each string in the array of strings should have one of the following values: "Explicit", "Generic", "Weak"
- prior_art_npl_summary = Concise summary of the reference's overlap with the invention (string)

Please just return npl_search as valid JSON.`
      },
      {
        role: "user",
        content: searchContent
      },
      {
        role: "user",
        content: "npl_search"
      }
    ],
    response_format: { type: "json_object" }
  });

  const jsonContent = jsonResponse.choices[0]?.message?.content;
  if (!jsonContent) {
    throw new Error("No response from AI for NPL JSON conversion");
  }

  const parsed = JSON.parse(jsonContent);
  const nplResults = parsed.npl_search || [];
  
  return nplResults.map((n: any) => {
    return {
      type: "article" as const,
      referenceId: n.prior_art_link || n.prior_art_title,
      title: n.prior_art_title,
      description: n.prior_art_npl_summary,
      conceptCount: n.concept_count,
      conceptList: n.concept_list,
      overlapStrength: n.overlap_strength
    };
  });
}

// Main search function that orchestrates the multi-step process
export async function searchPriorArt(
  summary: string, 
  concepts: { id: number; title: string; description?: string }[], 
  preferredModel?: string
): Promise<PriorArtSearchResult> {
  console.log("Starting prior art search - Step 1: Creating search plan...");
  
  // Step 1: Create Search Plan
  const searchPlan = await createSearchPlan(concepts, preferredModel);
  console.log("Search plan created with", searchPlan.length, "entries");

  // Steps 2 & 3 run in parallel: Patent Search and NPL Search
  console.log("Running patent and NPL searches in parallel...");
  const [patentResults, nplResults] = await Promise.all([
    runPatentSearch(concepts, searchPlan, preferredModel),
    runNPLSearch(concepts, searchPlan, preferredModel)
  ]);

  console.log("Found", patentResults.length, "patents and", nplResults.length, "NPL references");

  // Combine results
  const allReferences = [...patentResults, ...nplResults];

  return {
    references: allReferences,
    searchPlan
  };
}

interface MatrixAnalysisResult {
  entries: {
    conceptTitle: string;
    status: "taught" | "not_taught" | "partially_taught";
    explanation: string;
  }[];
}

export async function analyzeReferenceAgainstConcepts(
  reference: { title: string; description?: string },
  concepts: { id: number; title: string }[],
  preferredModel?: string
): Promise<MatrixAnalysisResult> {
  const { client, model } = getAIClient(preferredModel);
  const response = await client.chat.completions.create({
    model,
    max_completion_tokens: 2048,
    messages: [
      {
        role: "system",
        content: `You are an expert patent examiner. Analyze how a prior art reference teaches each inventive concept.

For each concept, determine if the reference:
- "taught": Explicitly teaches this concept
- "partially_taught": Suggests or partially covers this concept
- "not_taught": Does not teach this concept

Return as JSON:
{
  "entries": [
    {
      "conceptTitle": "exact concept title",
      "status": "taught|partially_taught|not_taught",
      "explanation": "Brief explanation"
    }
  ]
}`
      },
      {
        role: "user",
        content: `Prior Art Reference:\nTitle: ${reference.title}\nDescription: ${reference.description || "N/A"}\n\nConcepts to analyze:\n${concepts.map((c, i) => `${i + 1}. ${c.title}`).join('\n')}`
      }
    ],
    response_format: { type: "json_object" }
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error("No response from AI");
  }

  return JSON.parse(content) as MatrixAnalysisResult;
}

interface ClaimGenerationResult {
  claim: string;
  recommendation: string;
}

export async function generateIndependentClaim(
  summary: string,
  problem: string,
  concepts: { title: string; description?: string }[],
  breadth: string,
  preferredModel?: string
): Promise<ClaimGenerationResult> {
  const breadthInstructions = {
    broad: "Write a broad claim with minimal limitations. Focus on the essential elements that define the invention at its highest level of abstraction.",
    medium: "Write a balanced claim with moderate specificity. Include key technical features while maintaining reasonable claim scope.",
    narrow: "Write a narrow claim with specific limitations. Include detailed technical features to ensure defensibility against prior art."
  };

  const { client, model } = getAIClient(preferredModel);
  const response = await client.chat.completions.create({
    model,
    max_completion_tokens: 4096,
    messages: [
      {
        role: "system",
        content: `You are an expert patent attorney drafting independent claims. Follow these guidelines:

1. Start with a preamble identifying the invention type (method, system, apparatus, etc.)
2. Use proper claim language (comprising, wherein, configured to, etc.)
3. Include all selected inventive concepts as claim elements
4. Use proper indentation and numbering for claim elements
5. ${breadthInstructions[breadth as keyof typeof breadthInstructions] || breadthInstructions.medium}

Return as JSON:
{
  "claim": "The complete independent claim text",
  "recommendation": "Brief explanation of why this claim scope is appropriate given the selected concepts and breadth setting"
}`
      },
      {
        role: "user",
        content: `Please draft an independent claim for this invention:

Summary: ${summary}

Problem Solved: ${problem}

Selected Inventive Concepts:
${concepts.map((c, i) => `${i + 1}. ${c.title}${c.description ? `: ${c.description}` : ''}`).join('\n')}

Claim Breadth: ${breadth}`
      }
    ],
    response_format: { type: "json_object" }
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error("No response from AI");
  }

  return JSON.parse(content) as ClaimGenerationResult;
}
