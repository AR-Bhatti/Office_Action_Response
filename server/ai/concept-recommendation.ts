/**
 * Concept recommendation (102/103 check) between Prior Art (step 3) and Select Concepts (step 4).
 * Uses Gemini gemini-3-pro-preview at temperature 1.
 */

const CONCEPT_RECOMMENDATION_SYSTEM = `Prerequisites:
Problem Statement: The specific technical challenge the invention solves.
Chassis: The known structural framework or platform (preamble + base elements).
Core Concepts: The list of novel features (C1, C2,...Cn).
Prior Art Matrix: A table mapping search results (Rows) to Core Concepts (Columns).

Phase 1: Analyze the Prior Art Matrix (The 102 Check)
Before combining concepts, identify the "Novelty Gaps" in the matrix.
Identify "White Space" Concepts:
Scan the matrix columns. Is there any single Core Concept that is not taught by any single search result?
Action: If yes, this is a Class A Concept. Proceed immediately to Phase 2, Scenario A.
Note: If multiple Class A concepts exist, list them for the client to choose the most commercially valuable one.
Identify "Combination" Candidates:
If every single concept is taught by at least one reference, you are in Class B (Combination Required).
Action: You must combine concepts. Proceed to Phase 2, Scenario B.

Phase 2: Concept Selection Logic
Use the following logic flow to determine the specific combination of concepts.

Scenario A: The "Golden Ticket" (Single Novel Concept)
If a single concept is untaught by the prior art:
Instruction: List the concept(s) and stop.

Scenario B: The "Strategic Combination" (Multiple Concepts Required)
If every concept is taught somewhere, follow this hierarchy to select the smallest valid combination:
Step 1: The "102 Breaker" Test
Identify the smallest subset of concepts (e.g., C1+C2) such that no single reference in the matrix contains both.

Method: Look for "disjointed" rows. If Reference X teaches C1 but not C2, and Reference Y teaches C2 but not C1, then {C1,C2} overcomes § 102.

Step 2: The "103 Synergistic" Filter
A § 102 breaker is not enough; it must withstand § 103. From your valid subsets in Step 1, select the combination that best fits one of these "Non-Obvious" profiles:
The "Unpredictable Result" Combination:
Does combining C1 and C2 create a result greater than the sum of its parts? (e.g., C1 is for speed, C2 is for cooling, but together they enable a new mode of operation).
The "Teaching Away" Combination:
Does Reference X (teaching C1) explicitly criticize or discourage the use of features like C2?
The "Missing Link" Check:
Ensure there is no "bridge" reference. If Reference Z teaches combining the types of features found in X and Y, this combination is weak.
Step 3: The "Problem-Solution" Alignment
Crucial Check: Does your selected combination (C1+C2) directly solve the Problem Statement?
Strong: The combination solves the problem because of the interaction between C1 and C2.
Weak: The combination is just an aggregation of features (e.g., "A chassis with a novel hinge AND a novel coating," where the hinge and coating don't interact). Avoid this.
Phase 3: The Obviousness Stress Test (The "Why" Test)
Before finalizing the selection, assume an Examiner will try to combine the references that teach your selected concepts. You must be able to articulate why they wouldn't.

Outputs:
Recommended novel concept or combination of novel concepts
1-2 sentence justification on why that concept or combination of concepts was chosen

You must end your response with exactly two sections, on separate lines:
## Recommendation
<your recommended concept(s) here>

## Justification
<brief justification here>`;

export interface ConceptRecommendationInput {
  problemStatement: string;
  chassisLevel2: string;
  coreConcepts: { id: number; title: string; description?: string | null }[];
  priorArtMatrixText: string;
}

export interface ConceptRecommendationResult {
  recommendation: string;
  justification: string;
  /** 1-based indices into the core concepts list (e.g. [1, 3] for C1 and C3). */
  recommendedConceptNumbers: number[];
}

async function callGemini(prompt: string, temperature: number): Promise<string> {
  const apiKey = process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Concept recommendation requires GOOGLE_API_KEY. Get a key at https://aistudio.google.com/apikey and add it to .env"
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
  if (!content) throw new Error("No response from Gemini for concept recommendation");
  return content;
}

/** Extraction prompt (temp 0.1): identify which concept numbers are recommended from the recommendation text. */
const EXTRACT_CONCEPT_NUMBERS_SYSTEM = `You are given a "Recommendation" text from a patent analyst and a numbered list of Core Concepts (1-based: 1 = first concept, 2 = second, etc.).
Your task: identify which concept numbers are explicitly recommended in the text.
- The recommendation may refer to "Core Concept 1", "C1", "concept 1", or the concept by name (e.g. "RTK-Enhanced Spatial Resolution").
- Match by concept number or by matching the concept title/name to the list below.
- Return ONLY a JSON object with a single key "recommendedConceptNumbers" whose value is an array of 1-based integers (e.g. [1, 3] for concepts 1 and 3).
- Do not include any other text, explanation, or markdown. Only the JSON object.`;

/**
 * Second step: extract recommended concept numbers (1-based) from the recommendation text using Gemini at temp 0.1.
 * Does not use regex on the recommendation; the model identifies which concepts are listed.
 */
async function extractRecommendedConceptNumbers(
  recommendationText: string,
  coreConcepts: { id: number; title: string }[]
): Promise<number[]> {
  const conceptsList = coreConcepts
    .map((c, i) => `${i + 1}. ${c.title}`)
    .join("\n");
  const prompt = `${EXTRACT_CONCEPT_NUMBERS_SYSTEM}

Numbered Core Concepts:
${conceptsList}

Recommendation text:
${recommendationText}

Return only the JSON object with key "recommendedConceptNumbers".`;

  console.log("[AI Concept Recommendation - Extract Concept Numbers] --- PROMPT ---\n", prompt);
  const raw = await callGemini(prompt, 0.1);
  console.log("[AI Concept Recommendation - Extract Concept Numbers] --- RAW RESPONSE ---\n", raw);
  const trimmed = raw.trim();
  const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return [];
  try {
    const obj = JSON.parse(jsonMatch[0]) as { recommendedConceptNumbers?: unknown };
    const arr = obj.recommendedConceptNumbers;
    if (!Array.isArray(arr)) return [];
    const numbers = arr
      .map((n) => (typeof n === "number" ? n : parseInt(String(n), 10)))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= coreConcepts.length);
    return Array.from(new Set(numbers));
  } catch {
    return [];
  }
}

/**
 * Runs the concept recommendation prompt (102/103 check) using Gemini gemini-3-pro-preview at temperature 1.
 * Parses ## Recommendation and ## Justification from the response.
 */
export async function runConceptRecommendation(input: ConceptRecommendationInput): Promise<ConceptRecommendationResult> {
  const userContent = `Problem Statement:
${input.problemStatement || "(None provided)"}

Chassis:
${input.chassisLevel2 || "(None provided)"}

Core Concepts:
${input.coreConcepts
  .map((c, i) => `${i + 1}. ${c.title}${c.description ? `: ${c.description}` : ""}`)
  .join("\n")}

Prior Art Matrix:
${input.priorArtMatrixText || "(No matrix provided)"}`;

  const fullPrompt = `${CONCEPT_RECOMMENDATION_SYSTEM}\n\n---\n\n${userContent}`;
  console.log("[AI Concept Recommendation] --- FULL PROMPT ---\n", fullPrompt);
  const raw = await callGemini(fullPrompt, 1);
  console.log("[AI Concept Recommendation] --- RAW RESPONSE ---\n", raw);

  const recMatch = raw.match(/##\s*Recommendation\s*\n([\s\S]*?)(?=\n##\s*Justification|$)/i);
  const justMatch = raw.match(/##\s*Justification\s*\n([\s\S]*?)$/im);
  const recommendation = recMatch ? recMatch[1].trim() : raw;
  const justification = justMatch ? justMatch[1].trim() : "";

  const recommendedConceptNumbers = await extractRecommendedConceptNumbers(recommendation, input.coreConcepts);

  const result = { recommendation, justification, recommendedConceptNumbers };
  console.log("[AI Concept Recommendation] --- PARSED RESULT ---\n", JSON.stringify(result, null, 2));
  return result;
}
