import { sql } from "drizzle-orm";
import { pgTable, text, varchar, serial, integer, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Users table (keep existing)
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// Patent drafting project
export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().default("Untitled Project"),
  currentStep: integer("current_step").notNull().default(1),
  wantsPriorArt: boolean("wants_prior_art").default(false),
  claimBreadth: text("claim_breadth").default("medium"),
  preferredModel: text("preferred_model").default("openai"),
  isChatOption: boolean("is_chat_option").default(false),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertProjectSchema = createInsertSchema(projects).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertProject = z.infer<typeof insertProjectSchema>;
export type Project = typeof projects.$inferSelect;

// Uploaded files
export const files = pgTable("files", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  filename: text("filename").notNull(),
  originalName: text("original_name").notNull(),
  mimeType: text("mime_type").notNull(),
  size: integer("size").notNull(),
  selected: boolean("selected").default(true),
  content: text("content"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertFileSchema = createInsertSchema(files).omit({
  id: true,
  createdAt: true,
});

export type InsertFile = z.infer<typeof insertFileSchema>;
export type File = typeof files.$inferSelect;

// Elements classification table row (from decomposition output)
export type ElementsClassificationRow = { component: string; tag: string };

// Invention analysis results
export const inventionAnalysis = pgTable("invention_analysis", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  summary: text("summary").notNull().default(""),
  problem: text("problem").notNull().default(""),
  lastAnalyzedFileIds: text("last_analyzed_file_ids"),
  decompositionText: text("decomposition_text"),
  elementsClassificationTable: jsonb("elements_classification_table").$type<ElementsClassificationRow[]>(),
  abstractionLadderOutput: text("abstraction_ladder_output"),
  contextChassisOutput: text("context_chassis_output"),
  conceptRecommendation: text("concept_recommendation"),
  conceptRecommendationJustification: text("concept_recommendation_justification"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertInventionAnalysisSchema = createInsertSchema(inventionAnalysis).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertInventionAnalysis = z.infer<typeof insertInventionAnalysisSchema>;
export type InventionAnalysis = typeof inventionAnalysis.$inferSelect;

// Core inventive concepts
export const concepts = pgTable("concepts", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  selected: boolean("selected").default(true),
  order: integer("order").default(0),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertConceptSchema = createInsertSchema(concepts).omit({
  id: true,
  createdAt: true,
});

export type InsertConcept = z.infer<typeof insertConceptSchema>;
export type Concept = typeof concepts.$inferSelect;

// Prior art references
export const priorArtReferences = pgTable("prior_art_references", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  referenceType: text("reference_type").notNull(), // patent, article, file
  referenceId: text("reference_id"), // patent number or article URL
  title: text("title").notNull(),
  description: text("description"),
  filename: text("filename"),
  selected: boolean("selected").default(true),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertPriorArtReferenceSchema = createInsertSchema(priorArtReferences).omit({
  id: true,
  createdAt: true,
});

export type InsertPriorArtReference = z.infer<typeof insertPriorArtReferenceSchema>;
export type PriorArtReference = typeof priorArtReferences.$inferSelect;

// Prior art matrix - mapping of references to concepts
export const priorArtMatrix = pgTable("prior_art_matrix", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  referenceId: integer("reference_id").notNull().references(() => priorArtReferences.id, { onDelete: "cascade" }),
  conceptId: integer("concept_id").notNull().references(() => concepts.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("unknown"), // taught, not_taught, partially_taught, unknown
  explanation: text("explanation"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertPriorArtMatrixSchema = createInsertSchema(priorArtMatrix).omit({
  id: true,
  createdAt: true,
});

export type InsertPriorArtMatrix = z.infer<typeof insertPriorArtMatrixSchema>;
export type PriorArtMatrix = typeof priorArtMatrix.$inferSelect;

// Claim drafts
export const claimDrafts = pgTable("claim_drafts", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  claimText: text("claim_text").notNull().default(""),
  version: integer("version").default(1),
  breadth: text("breadth").default("medium"),
  selectedConceptIds: text("selected_concept_ids"),
  recommendation: text("recommendation"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertClaimDraftSchema = createInsertSchema(claimDrafts).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertClaimDraft = z.infer<typeof insertClaimDraftSchema>;
export type ClaimDraft = typeof claimDrafts.$inferSelect;

// Suggested Partner project (disclosure summary + commercial applications → prompts)
export const commercialApplicationSchema = z.object({
  title: z.string(),
  description: z.string().optional(),
});
export type CommercialApplication = z.infer<typeof commercialApplicationSchema>;

/** Single merged company from the partner-search runs. */
export const mergedCompanySchema = z.object({
  company_name: z.string(),
  company_website: z.string(),
  lists_present: z.number().min(1).max(100),
  justification: z.string(),
  /** For Commercial Split: archetype titles this company appeared under (from list indices). */
  commercial_archetypes: z.array(z.string()).optional(),
});
export type MergedCompany = z.infer<typeof mergedCompanySchema>;

/** Flow variant: "default" = Suggested Partners, "just_links" = Just Links, "updated_prompt" = Updated Prompt (same as just_links for now). */
export const suggestedPartnerVariantEnum = ["default", "just_links", "updated_prompt", "commercial_split"] as const;
export type SuggestedPartnerVariant = (typeof suggestedPartnerVariantEnum)[number];

export const suggestedPartnerProjects = pgTable("suggested_partner_projects", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().default("Untitled Suggested Partner"),
  /** "default" | "just_links" | "updated_prompt" — separates lists and prompts. */
  variant: text("variant").notNull().default("default"),
  disclosureSummary: text("disclosure_summary").notNull().default(""),
  commercialApplications: jsonb("commercial_applications").$type<CommercialApplication[]>().default([]),
  /** Results from running the GPT partner-search prompt 5 times in parallel (list of 5 text outputs). */
  partnerSearchRunOutputs: jsonb("partner_search_run_outputs").$type<string[]>().default([]),
  /** Merged unique companies from merge step (GPT-4.1). */
  mergedCompanies: jsonb("merged_companies").$type<MergedCompany[]>().default([]),
  /** Number of companies in each of the 5 partner-search run outputs (from merge step). */
  partnerSearchListCounts: jsonb("partner_search_list_counts").$type<number[]>(),
  /** User-pasted list for comparison on the next page. */
  comparisonListPaste: text("comparison_list_paste"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertSuggestedPartnerProjectSchema = createInsertSchema(suggestedPartnerProjects).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertSuggestedPartnerProject = z.infer<typeof insertSuggestedPartnerProjectSchema>;
export type SuggestedPartnerProject = typeof suggestedPartnerProjects.$inferSelect;

/** One row in a comparison result: pasted list entry reformatted + whether it appears in the merged list. */
export const comparisonRowSchema = z.object({
  company_name: z.string(),
  company_website: z.string(),
  justification: z.string(),
  in_merged_list: z.boolean(),
});
export type ComparisonRow = z.infer<typeof comparisonRowSchema>;

/** Result of comparing a pasted list to the merged companies list. */
export const comparisonResultSchema = z.object({
  total_in_pasted: z.number(),
  in_merged_count: z.number(),
  not_in_merged_count: z.number(),
  rows: z.array(comparisonRowSchema),
});
export type ComparisonResult = z.infer<typeof comparisonResultSchema>;

/** A single comparison run: user pasted a list, GPT reformatted and compared to merged list. */
export const suggestedPartnerComparisons = pgTable("suggested_partner_comparisons", {
  id: serial("id").primaryKey(),
  suggestedPartnerProjectId: integer("suggested_partner_project_id").notNull().references(() => suggestedPartnerProjects.id, { onDelete: "cascade" }),
  name: text("name"),
  pastedList: text("pasted_list").notNull(),
  result: jsonb("result").$type<ComparisonResult>().notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertSuggestedPartnerComparisonSchema = createInsertSchema(suggestedPartnerComparisons).omit({
  id: true,
  createdAt: true,
});

export type InsertSuggestedPartnerComparison = z.infer<typeof insertSuggestedPartnerComparisonSchema>;
export type SuggestedPartnerComparison = typeof suggestedPartnerComparisons.$inferSelect;

/** One ranked row: original merged company + metric scores 1-5. justification_* are per-metric; justification is legacy (Just Links single block). */
export const rankedMergedRowSchema = z.object({
  company_name: z.string(),
  company_website: z.string(),
  lists_present: z.number(),
  justification: z.string().optional(),
  justification_a: z.string().default(""),
  justification_b: z.string().default(""),
  justification_c: z.string().default(""),
  metric_a: z.number().min(1).max(5),
  metric_b: z.number().min(1).max(5),
  metric_c: z.number().min(1).max(5),
  commercial_archetypes: z.array(z.string()).optional(),
});
export type RankedMergedRow = z.infer<typeof rankedMergedRowSchema>;

/** One ranked row: original comparison row + metric scores 1-5. justification_* are per-metric; justification is legacy. */
export const rankedPastedRowSchema = z.object({
  company_name: z.string(),
  company_website: z.string(),
  justification: z.string().optional(),
  justification_a: z.string().default(""),
  justification_b: z.string().default(""),
  justification_c: z.string().default(""),
  in_merged_list: z.boolean(),
  metric_a: z.number().min(1).max(5),
  metric_b: z.number().min(1).max(5),
  metric_c: z.number().min(1).max(5),
});
export type RankedPastedRow = z.infer<typeof rankedPastedRowSchema>;

/** A single ranking run: merged list + (optionally) one comparison's pasted list, each scored and ordered by sum. suggestedPartnerComparisonId is null for "merged list only" runs (Updated Prompt flow). */
export const suggestedPartnerRankingRuns = pgTable("suggested_partner_ranking_runs", {
  id: serial("id").primaryKey(),
  suggestedPartnerProjectId: integer("suggested_partner_project_id").notNull().references(() => suggestedPartnerProjects.id, { onDelete: "cascade" }),
  suggestedPartnerComparisonId: integer("suggested_partner_comparison_id").references(() => suggestedPartnerComparisons.id, { onDelete: "cascade" }),
  mergedRanked: jsonb("merged_ranked").$type<RankedMergedRow[]>().notNull().default([]),
  pastedRanked: jsonb("pasted_ranked").$type<RankedPastedRow[]>().notNull().default([]),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertSuggestedPartnerRankingRunSchema = createInsertSchema(suggestedPartnerRankingRuns).omit({
  id: true,
  createdAt: true,
});

export type InsertSuggestedPartnerRankingRun = z.infer<typeof insertSuggestedPartnerRankingRunSchema>;
export type SuggestedPartnerRankingRun = typeof suggestedPartnerRankingRuns.$inferSelect;

/** Enrichment fields from Perplexity (Commercial Split only). All nullable for CSV blanks. */
export const companyEnrichmentSchema = z.object({
  is_public: z.boolean().nullable(),
  year_founded: z.number().int().nullable(),
  employee_count: z.string().nullable(),
  industry: z.string().nullable(),
  revenue: z.string().nullable(),
  headquartered_country: z.string().nullable(),
  root_domain: z.string().nullable(),
});
export type CompanyEnrichment = z.infer<typeof companyEnrichmentSchema>;

/** One row in the final enrichment table: ranked merged row + Perplexity enrichment. */
export const enrichedRankedRowSchema = rankedMergedRowSchema.merge(companyEnrichmentSchema);
export type EnrichedRankedRow = z.infer<typeof enrichedRankedRowSchema>;

/** A single enrichment run: one ranking run's merged list enriched via Perplexity (Commercial Split only). */
export const suggestedPartnerEnrichmentRuns = pgTable("suggested_partner_enrichment_runs", {
  id: serial("id").primaryKey(),
  suggestedPartnerProjectId: integer("suggested_partner_project_id").notNull().references(() => suggestedPartnerProjects.id, { onDelete: "cascade" }),
  suggestedPartnerRankingRunId: integer("suggested_partner_ranking_run_id").notNull().references(() => suggestedPartnerRankingRuns.id, { onDelete: "cascade" }),
  enrichedRows: jsonb("enriched_rows").$type<EnrichedRankedRow[]>().notNull().default([]),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertSuggestedPartnerEnrichmentRunSchema = createInsertSchema(suggestedPartnerEnrichmentRuns).omit({
  id: true,
  createdAt: true,
});
export type InsertSuggestedPartnerEnrichmentRun = z.infer<typeof insertSuggestedPartnerEnrichmentRunSchema>;
export type SuggestedPartnerEnrichmentRun = typeof suggestedPartnerEnrichmentRuns.$inferSelect;

// Export chat models for integration compatibility
export * from "./models/chat";
