/**
 * Blue Pencil phase: runs immediately after the synthesis phase in the same flow.
 * Tightens the draft claim for broadest scope with fewest words.
 * Uses Gemini gemini-3-pro-preview (same chain as synthesis).
 */

const BLUE_PENCIL_PROMPT = `The goal is the fewest words necessary to secure the broadest scope.

The "Blue Pencil" Test: Review your claims draft. Strike through every adjective and adverb.
Ask: Does the claim still solve the Problem Statement without this word?
If YES: Delete it.
If NO: Keep it, but check if a broader term exists.
Example: Change "cylindrical rotating shaft" to "shaft" (unless the cylindrical shape is the only thing solving the problem).

Remove "Result" Clauses: Look for "thereby," "so as to," or "configured to" clauses that describe a result rather than a structure.
If the structure implies the result, delete the result clause.
Example: Change "A logic circuit configured to compare X and Y to determine a match" to "A logic circuit configured to compare X and Y."

Check for Redundancy: Ensure you haven't introduced the same element twice using different names.

Output: Return ONLY the revised independent claim text. No preamble, no explanation, no "Revised claim:" label—just the claim itself.`;

async function callGeminiBluePencil(prompt: string, temperature: number): Promise<string> {
  const apiKey = process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Blue pencil phase requires GOOGLE_API_KEY. Get a key at https://aistudio.google.com/apikey and add it to .env"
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
  if (!content) throw new Error("No response from Gemini (blue pencil phase)");
  return content;
}

/**
 * Runs the Blue Pencil tightening step on the draft claim (gemini-3-pro-preview, temp 0.3).
 * Called immediately after runSynthesisPhase in the same generate-claim flow.
 * Returns the refined claim text.
 */
export async function runBluePencil(
  draftClaimText: string,
  problemStatement: string
): Promise<string> {
  const prompt = `${BLUE_PENCIL_PROMPT}

Problem Statement:
${problemStatement}

Claims draft to revise:
${draftClaimText}`;
  console.log("[AI Blue Pencil] --- PROMPT ---\n", prompt);
  const raw = await callGeminiBluePencil(prompt, 0.3);
  console.log("[AI Blue Pencil] --- RAW RESPONSE ---\n", raw);
  return raw.trim();
}
