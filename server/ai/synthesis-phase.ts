/**
 * Synthesis Phase: claim drafting prompt run when continuing from page 4 (Select Concepts) to step 5 (Claim Draft).
 * Uses Gemini gemini-3-pro-preview with temperature 1.
 */

const SYNTHESIS_SYSTEM_PROMPT = `1. Preparation: The Synthesis Phase
Before writing a single word of the claim, you must synthesize the provided inputs into a cohesive legal strategy.
1.1. Review the Chassis & Problem Statement
Action: Identify the statutory category of the invention (Method, System, Apparatus, CRM).
Goal: Determine the structural context. If the problem is "latency in database retrieval," the Chassis is likely "A computing system comprising a processor and memory."
Constraint: Ensure the Chassis is commercially relevant (i.e., target the infringer). Do not claim a system requiring components possessed by two different parties (avoid divided infringement).
1.2. Analyze the "Concept Combination" against the "102/103 Analysis"
Action: pinpoint the specific difference between the Concept Combination and the Closest Prior Art identified in the analysis.
Goal: Define the "Allowable Wedge." This is the minimum feature set required to overcome the art.
Mental Check: If Prior Art A teaches X, and Prior Art B teaches Y, and our combination is X+Y+Z, then element Z is your "Point of Novelty." Element Z must be drafted with precision; elements X and Y should be drafted broadly as context.
2. Drafting: The Construction Phase
The elements listed in the elements list are the structural limitations of the claim. Use the level 2 abstractions from the elements list as vocabulary.The elements list can also help with antecedent basis control - Use the output table as a checklist to ensure every element introduced in the claim body has a proper introduction.
Draft the claim components in the following order.
2.1. The Preamble (The Problem Context)
Source: The Problem Statement + The Chassis.
Instruction: Draft a preamble that sets the stage without over-limiting.
Guidance: Use the Problem Statement to define the environment, not the limitation. 
Bad: "A method for solving latency by caching data..." (Limits to specific purpose).
Good: "A computer-implemented method for data management..." (Broad).
Output: [Preamble] comprising: [Chassis Elements (e.g., receiving, by a processor...)]
2.2. The Contextual Elements (Setting the Scene)
Source: Summary of Invention (Non-Novel parts).
Instruction: Draft the initial steps/components necessary to establish the logical flow (Input -> Process).
Guidance: Use the highest level of abstraction possible.
Instead of "receiving a JSON file via HTTP," use "receiving a first data set."
Establish clear Antecedent Basis (e.g., "the first data set") for the novel elements to interact with later.
2.3. The "Novelty Wedge" (The Core Concepts)
Source: The Recommended Combination + 102/103 Analysis.
Instruction: This is the most critical section. Draft the specific steps or structural relationships that distinguish the invention from the Prior Art identified in the 102/103 analysis.
Technique: The "Configured To" Approach.
Do not just list the concept. Describe the transformation or unique interaction.
Reference the 102/103: If the Prior Art was cited because it lacked a specific "dynamic adjustment based on threshold X," your claim language must explicitly recite "dynamically adjusting... in response to the threshold X."
Crucial: This section should be narrower than the contextual elements but only as narrow as necessary to bypass the specific references cited in the analysis.
3. Review: The Stress Test Phase
Once the draft is written, perform the following distinct checks against the provided inputs.
3.1. The "Prior Art Read-On" Test
Input: 102/103 Analysis.
Action: Read your new claim against the abstract/summary of the primary reference cited in the analysis.
Question: Can you map every element of your claim to that reference?
Yes: You are too broad. You failed to incorporate the "Novelty Wedge" adequately. Tighten the core concept definitions.
No: You have established novelty. Proceed to 3.2.
3.2. The "Design-Around" Test
Input: Summary of Invention.
Action: Look at the limitations you added in Step 2.3.
Question: Can a competitor achieve the Problem Statement's solution by changing one minor variable (e.g., using a "lookup table" instead of an "algorithm")?
Yes: You are too narrow. Abstract the terminology (e.g., change "algorithm" to "determination logic").
3.3. The 112 Antecedent Check
Action: Ensure every "the [element]" or "said [element]" has a proper introduction ("a [element]").
Action: Ensure the "Chassis" supports the actions (e.g., if the claim is a method, ensure the preamble allows for the actions; if a system, ensure the processor is "configured to" perform the operations).
4. Final Output Generation
The associate will submit the claim with a brief "Defense Memorandum" justifying the scope.
Format:
Independent Claim Text: [The Draft]
Strategy Note: "This claim focuses on [Core Concept]. It overcomes Reference A (from the 102 analysis) by explicitly reciting [Key Feature], which Reference A lacks because it performs [Reference A's approach]."`;

async function callGeminiSynthesis(prompt: string, temperature: number): Promise<string> {
  const apiKey = process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Synthesis phase requires GOOGLE_API_KEY. Get a key at https://aistudio.google.com/apikey and add it to .env"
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
  if (!content) throw new Error("No response from Gemini (synthesis phase)");
  return content;
}

export interface SynthesisPhaseInput {
  problemStatement: string;
  chassisLevel2: string;
  conceptCombination: { title: string; description?: string }[];
  matrix102103: string;
  elementsList: string;
  summaryOfInvention: string;
}

export interface SynthesisPhaseResult {
  claim: string;
  strategyNote: string;
}

function buildUserPrompt(input: SynthesisPhaseInput): string {
  const conceptText = input.conceptCombination
    .map((c) => `${c.title}${c.description ? `: ${c.description}` : ""}`)
    .join("\n");

  return `Problem Statement:
${input.problemStatement}

Chassis:
${input.chassisLevel2}

Concept Combination:
${conceptText}

102/103 Analysis:
${input.matrix102103}

Elements List:
${input.elementsList}

Summary of Invention (for contextual elements and design-around test):
${input.summaryOfInvention}`;
}

/** Parse "Independent Claim Text: ..." and "Strategy Note: ..." from synthesis response. */
function parseSynthesisResponse(raw: string): SynthesisPhaseResult {
  let claim = "";
  let strategyNote = "";

  const claimMatch = raw.match(/Independent\s+Claim\s+Text\s*:\s*([\s\S]*?)(?=Strategy\s+Note\s*:|$)/i);
  if (claimMatch) {
    claim = claimMatch[1].replace(/\n+$/, "").trim();
  }

  const noteMatch = raw.match(/Strategy\s+Note\s*:\s*"?([\s\S]*?)"?\s*$/im)
    || raw.match(/Strategy\s+Note\s*:\s*([\s\S]*?)$/im);
  if (noteMatch) {
    strategyNote = noteMatch[1].replace(/\n+$/, "").trim();
  }

  if (!claim) {
    claim = raw.trim();
  }
  return { claim, strategyNote };
}

/**
 * Runs the synthesis-phase claim drafting prompt (gemini-3-pro-preview, temperature 1).
 * Called when the user continues from page 4 (Select Concepts) to step 5 (Claim Draft).
 */
export async function runSynthesisPhase(input: SynthesisPhaseInput): Promise<SynthesisPhaseResult> {
  const userContent = buildUserPrompt(input);
  const fullPrompt = `${SYNTHESIS_SYSTEM_PROMPT}

---
Input for this prompt:

${userContent}`;
  console.log("[AI Synthesis Phase] --- FULL PROMPT ---\n", fullPrompt);
  const raw = await callGeminiSynthesis(fullPrompt, 1);
  console.log("[AI Synthesis Phase] --- RAW RESPONSE ---\n", raw);
  const result = parseSynthesisResponse(raw);
  console.log("[AI Synthesis Phase] --- PARSED RESULT ---\n", JSON.stringify(result, null, 2));
  return result;
}
