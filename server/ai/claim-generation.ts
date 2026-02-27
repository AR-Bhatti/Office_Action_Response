/**
 * Claim drafting (claim editor page).
 * Prompts for generating independent claims with configurable breadth.
 */

import { getAIClient } from "./utils";

export interface ClaimGenerationResult {
  claim: string;
  recommendation: string;
}

const BREADTH_INSTRUCTIONS: Record<string, string> = {
  broad:
    "Write a broad claim with minimal limitations. Focus on the essential elements that define the invention at its highest level of abstraction.",
  medium:
    "Write a balanced claim with moderate specificity. Include key technical features while maintaining reasonable claim scope.",
  narrow:
    "Write a narrow claim with specific limitations. Include detailed technical features to ensure defensibility against prior art.",
};

const SYSTEM_PROMPT_TEMPLATE = `You are an expert patent attorney drafting independent claims. Follow these guidelines:

1. Start with a preamble identifying the invention type (method, system, apparatus, etc.)
2. Use proper claim language (comprising, wherein, configured to, etc.)
3. Include all selected inventive concepts as claim elements
4. Use proper indentation and numbering for claim elements
5. {{breadthInstruction}}

Return as JSON:
{
  "claim": "The complete independent claim text",
  "recommendation": "Brief explanation of why this claim scope is appropriate given the selected concepts and breadth setting"
}`;

export async function generateIndependentClaim(
  summary: string,
  problem: string,
  concepts: { title: string; description?: string }[],
  breadth: string,
  preferredModel?: string
): Promise<ClaimGenerationResult> {
  const { client, model } = getAIClient(preferredModel);

  const breadthInstruction =
    BREADTH_INSTRUCTIONS[breadth] ?? BREADTH_INSTRUCTIONS.medium;
  const systemPrompt = SYSTEM_PROMPT_TEMPLATE.replace(
    "{{breadthInstruction}}",
    breadthInstruction
  );

  const conceptsText = concepts
    .map(
      (c, i) =>
        `${i + 1}. ${c.title}${c.description ? `: ${c.description}` : ""}`
    )
    .join("\n");

  const userContent = `Please draft an independent claim for this invention:

Summary: ${summary}

Problem Solved: ${problem}

Selected Inventive Concepts:
${conceptsText}

Claim Breadth: ${breadth}`;

  console.log("[AI Claim Generation] --- SYSTEM PROMPT ---\n", systemPrompt);
  console.log("[AI Claim Generation] --- USER MESSAGE ---\n", userContent);

  const response = await client.chat.completions.create({
    model,
    max_completion_tokens: 4096,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userContent },
    ],
    response_format: { type: "json_object" },
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error("No response from AI");
  }

  console.log("[AI Claim Generation] --- RAW RESPONSE ---\n", content);
  const result = JSON.parse(content) as ClaimGenerationResult;
  console.log("[AI Claim Generation] --- PARSED RESULT ---\n", JSON.stringify(result, null, 2));
  return result;
}
