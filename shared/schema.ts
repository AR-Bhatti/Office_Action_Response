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

// Export chat models for integration compatibility
export * from "./models/chat";
