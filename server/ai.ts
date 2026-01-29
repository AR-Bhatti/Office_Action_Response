import OpenAI from "openai";

export const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

export const gemini = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_GEMINI_API_KEY || "dummy",
  baseURL: process.env.AI_INTEGRATIONS_GEMINI_BASE_URL,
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

interface PriorArtSearchResult {
  references: {
    type: "patent" | "article";
    referenceId: string;
    title: string;
    description: string;
  }[];
}

export async function searchPriorArt(summary: string, concepts: string[], preferredModel?: string): Promise<PriorArtSearchResult> {
  const { client, model } = getAIClient(preferredModel);
  const response = await client.chat.completions.create({
    model,
    max_completion_tokens: 4096,
    messages: [
      {
        role: "system",
        content: `You are an expert patent searcher. Based on the invention summary and core concepts provided, identify potential prior art references that might be relevant.

Generate 3-5 plausible prior art references that would typically be found in a patent search for this type of invention. Include a mix of patents and journal articles.

Return your response as a JSON object:
{
  "references": [
    {
      "type": "patent",
      "referenceId": "US-XXXXXXX-XX",
      "title": "Patent title",
      "description": "Brief description of what this patent covers"
    },
    {
      "type": "article",
      "referenceId": "https://journal.example.com/article",
      "title": "Article title",
      "description": "Brief description of the article"
    }
  ]
}`
      },
      {
        role: "user",
        content: `Invention Summary:\n${summary}\n\nCore Concepts:\n${concepts.map((c, i) => `${i + 1}. ${c}`).join('\n')}`
      }
    ],
    response_format: { type: "json_object" }
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error("No response from AI");
  }

  return JSON.parse(content) as PriorArtSearchResult;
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
