import { sql } from "drizzle-orm";
import { pgTable, text, serial, integer, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Office Action Response project
export const officeResponsePriorArtItemSchema = z.object({
  is_patent: z.boolean(),
  patent_number: z.string().nullable(),
  reference_link: z.string(),
  reference_title: z.string(),
  reference_summary: z.string(),
});
export type OfficeResponsePriorArtItem = z.infer<typeof officeResponsePriorArtItemSchema>;

export const officeResponseInnovationCoreAspectSchema = z.object({
  aspect_name: z.string(),
  description: z.string(),
  hierarchy_designation: z.string(),
  commercial_alignment: z.string(),
});
export type OfficeResponseInnovationCoreAspect = z.infer<typeof officeResponseInnovationCoreAspectSchema>;

/** Single claim as filed: number (claim index) and full text. */
export const officeResponseClaimAsFiledSchema = z.object({
  number: z.number(),
  text: z.string(),
});
export type OfficeResponseClaimAsFiled = z.infer<typeof officeResponseClaimAsFiledSchema>;

export const officeResponseProjects = pgTable("office_response_projects", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().default("Untitled Office Response"),
  extractedPriorArt: jsonb("extracted_prior_art").$type<OfficeResponsePriorArtItem[]>(),
  officeResponseSummary: text("office_response_summary"),
  claimsAsFiled: text("claims_as_filed"),
  claimsAsFiledList: jsonb("claims_as_filed_list").$type<OfficeResponseClaimAsFiled[]>(),
  commercialApplicationsProducts: text("commercial_applications_products"),
  coreInventionValue: text("core_invention_value"),
  problemStatement: text("problem_statement"),
  innovationCoresTable: jsonb("innovation_cores_table").$type<OfficeResponseInnovationCoreAspect[]>(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  updatedAt: timestamp("updated_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertOfficeResponseProjectSchema = createInsertSchema(officeResponseProjects).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertOfficeResponseProject = z.infer<typeof insertOfficeResponseProjectSchema>;
export type OfficeResponseProject = typeof officeResponseProjects.$inferSelect;

export const officeResponseFileDocumentTypeEnum = ["office_action", "filed_application"] as const;
export type OfficeResponseFileDocumentType = (typeof officeResponseFileDocumentTypeEnum)[number];

export const officeResponseFiles = pgTable("office_response_files", {
  id: serial("id").primaryKey(),
  officeResponseProjectId: integer("office_response_project_id").notNull().references(() => officeResponseProjects.id, { onDelete: "cascade" }),
  documentType: text("document_type").notNull().default("office_action"),
  filename: text("filename").notNull(),
  originalName: text("original_name").notNull(),
  mimeType: text("mime_type").notNull(),
  size: integer("size").notNull(),
  selected: boolean("selected").default(true),
  content: text("content"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertOfficeResponseFileSchema = createInsertSchema(officeResponseFiles).omit({
  id: true,
  createdAt: true,
});

export type InsertOfficeResponseFile = z.infer<typeof insertOfficeResponseFileSchema>;
export type OfficeResponseFile = typeof officeResponseFiles.$inferSelect;

export const officeResponseConversations = pgTable("office_response_conversations", {
  id: serial("id").primaryKey(),
  officeResponseProjectId: integer("office_response_project_id").notNull().references(() => officeResponseProjects.id, { onDelete: "cascade" }),
  title: text("title").notNull().default("New Chat"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const officeResponseMessages = pgTable("office_response_messages", {
  id: serial("id").primaryKey(),
  conversationId: integer("conversation_id").notNull().references(() => officeResponseConversations.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const insertOfficeResponseConversationSchema = createInsertSchema(officeResponseConversations).omit({
  id: true,
  createdAt: true,
});
export type InsertOfficeResponseConversation = z.infer<typeof insertOfficeResponseConversationSchema>;
export type OfficeResponseConversation = typeof officeResponseConversations.$inferSelect;

export const insertOfficeResponseMessageSchema = createInsertSchema(officeResponseMessages).omit({
  id: true,
  createdAt: true,
});
export type InsertOfficeResponseMessage = z.infer<typeof insertOfficeResponseMessageSchema>;
export type OfficeResponseMessage = typeof officeResponseMessages.$inferSelect;
