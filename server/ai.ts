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
  const response = await client.chat.completions.create({
    model,
    max_completion_tokens: 4096,
    messages: [
      {
        role: "system",
        content: `You are an expert patent attorney assistant. Analyze the provided invention documents and extract:
1. A comprehensive invention summary (2-3 paragraphs)
2. The core problem that this invention solves (1-2 paragraphs)
3. A list of 3-7 core inventive concepts that are novel and patentable

Return your response as a JSON object with this exact structure:
{
  "summary": "...",
  "problem": "...",
  "concepts": [
    { "title": "Short concept name", "description": "Brief description of this concept" }
  ]
}

Focus on technical details that would be relevant for patent claims. Identify unique technical features that distinguish this invention from prior art.`
      },
      {
        role: "user",
        content: `Please analyze the following invention documents:\n\n${documentContent}`
      }
    ],
    response_format: { type: "json_object" }
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error("No response from AI");
  }

  return JSON.parse(content) as AnalysisResult;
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
