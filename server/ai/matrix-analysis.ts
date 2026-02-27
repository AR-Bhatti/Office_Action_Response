/**
 * Prior art matrix / concept teaching analysis (matrix page).
 * Prompts for analyzing how a prior art reference teaches each inventive concept.
 */

import { getAIClient } from "./utils";

export interface MatrixAnalysisResult {
  entries: {
    conceptTitle: string;
    status: "taught" | "not_taught" | "partially_taught";
    explanation: string;
  }[];
}

const SYSTEM_PROMPT = `You are an expert patent examiner. Analyze how a prior art reference teaches each inventive concept.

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
}`;

export async function analyzeReferenceAgainstConcepts(
  reference: { title: string; description?: string },
  concepts: { id: number; title: string }[],
  preferredModel?: string
): Promise<MatrixAnalysisResult> {
  const { client, model } = getAIClient(preferredModel);

  const userContent = `Prior Art Reference:\nTitle: ${reference.title}\nDescription: ${reference.description || "N/A"}\n\nConcepts to analyze:\n${concepts.map((c, i) => `${i + 1}. ${c.title}`).join("\n")}`;

  console.log("[AI Matrix Analysis - Reference vs Concepts] --- SYSTEM PROMPT ---\n", SYSTEM_PROMPT);
  console.log("[AI Matrix Analysis - Reference vs Concepts] --- USER MESSAGE ---\n", userContent);

  const response = await client.chat.completions.create({
    model,
    max_completion_tokens: 2048,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userContent },
    ],
    response_format: { type: "json_object" },
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error("No response from AI");
  }

  console.log("[AI Matrix Analysis - Reference vs Concepts] --- RAW RESPONSE ---\n", content);
  const result = JSON.parse(content) as MatrixAnalysisResult;
  console.log("[AI Matrix Analysis - Reference vs Concepts] --- PARSED RESULT ---\n", JSON.stringify(result, null, 2));
  return result;
}
