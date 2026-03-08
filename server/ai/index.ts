/**
 * AI module for Office Action Response flow.
 */

export { openai, gemini, openaiDirect, getAIClient, extractJsonObject, extractJsonArray } from "./utils";

export {
  runOfficeActionSummary,
  runOfficeActionPriorArtExtraction,
  runOfficeActionResponseSummary,
  runInnovationCoresAudit,
  extractClaimsAsFiled,
} from "./office-action-prior-art";
export type {
  PriorArtItem,
  OfficeActionPriorArtInput,
  OfficeActionResponseSummaryInput,
  InnovationCoreAspect,
  InnovationCoresAuditInput,
} from "./office-action-prior-art";
