/**
 * AI module: prompts and inference by page/flow.
 *
 * - document-analysis: invention characterization from uploaded documents
 * - prior-art: single prior art search prompt (references matrix)
 * - matrix-analysis: prior art reference vs. concepts (taught/partially/not)
 * - claim-generation: independent claim drafting with breadth
 */

export { openai, gemini, openaiDirect, getAIClient, extractJsonObject, extractJsonArray } from "./utils";

export {
  generateProblemBackground,
  generateInventionDescription,
  generateCoreConceptsDecomposition,
  extractStructuredDecomposition,
  runAbstractionLadder,
  runContextChassis,
  runPriorArtSearchSingle,
  extractChassisLevel2Elements,
  summarizePatentTitles,
} from "./document-analysis";


export { analyzeReferenceAgainstConcepts } from "./matrix-analysis";
export type { MatrixAnalysisResult } from "./matrix-analysis";

export { runConceptRecommendation } from "./concept-recommendation";
export type { ConceptRecommendationInput, ConceptRecommendationResult } from "./concept-recommendation";

export { generateIndependentClaim } from "./claim-generation";
export type { ClaimGenerationResult } from "./claim-generation";

export { runSynthesisPhase } from "./synthesis-phase";
export type { SynthesisPhaseInput, SynthesisPhaseResult } from "./synthesis-phase";

export { runBluePencil } from "./blue-pencil";

export { runSuggestedPartnerSearchOnce, runSuggestedPartnerSearchOnceGeminiUpdatedPrompt, runSuggestedPartnerSearchOnceGeminiCommercialSplit } from "./suggested-partner-search";
export { mergePartnerLists } from "./suggested-partner-merge";
export { runSuggestedPartnerCompare } from "./suggested-partner-compare";
export { runSuggestedPartnerRanking } from "./suggested-partner-ranking";
export type { RunRankingInput, RunRankingOutput } from "./suggested-partner-ranking";
export { runCompanyEnrichment } from "./company-enrichment";
