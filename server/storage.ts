import { db } from "./db";
import {
  officeResponseProjects,
  officeResponseFiles,
  officeResponseConversations,
  officeResponseMessages,
  type OfficeResponseProject,
  type InsertOfficeResponseProject,
  type OfficeResponseFile,
  type InsertOfficeResponseFile,
  type OfficeResponseConversation,
  type InsertOfficeResponseConversation,
  type OfficeResponseMessage,
  type InsertOfficeResponseMessage,
} from "@shared/schema";
import { eq, asc, desc, and } from "drizzle-orm";

export interface IStorage {
  getAllOfficeResponseProjects(): Promise<OfficeResponseProject[]>;
  getOfficeResponseProject(id: number): Promise<OfficeResponseProject | undefined>;
  createOfficeResponseProject(data: InsertOfficeResponseProject): Promise<OfficeResponseProject>;
  updateOfficeResponseProject(id: number, data: Partial<InsertOfficeResponseProject>): Promise<OfficeResponseProject | undefined>;
  deleteOfficeResponseProject(id: number): Promise<void>;

  getFilesByOfficeResponseProject(projectId: number, documentType?: string): Promise<OfficeResponseFile[]>;
  getOfficeResponseFile(id: number): Promise<OfficeResponseFile | undefined>;
  createOfficeResponseFile(data: InsertOfficeResponseFile): Promise<OfficeResponseFile>;
  updateOfficeResponseFile(id: number, data: Partial<InsertOfficeResponseFile>): Promise<OfficeResponseFile | undefined>;
  deleteOfficeResponseFile(id: number): Promise<void>;

  getOfficeResponseConversation(id: number): Promise<OfficeResponseConversation | undefined>;
  getAllOfficeResponseConversations(projectId: number): Promise<OfficeResponseConversation[]>;
  createOfficeResponseConversation(data: InsertOfficeResponseConversation): Promise<OfficeResponseConversation>;
  updateOfficeResponseConversation(id: number, data: { title?: string }): Promise<OfficeResponseConversation | undefined>;
  deleteOfficeResponseConversation(id: number): Promise<void>;
  getOfficeResponseMessagesByConversation(conversationId: number): Promise<OfficeResponseMessage[]>;
  createOfficeResponseMessage(data: InsertOfficeResponseMessage): Promise<OfficeResponseMessage>;
}

export class DatabaseStorage implements IStorage {
  async getAllOfficeResponseProjects(): Promise<OfficeResponseProject[]> {
    return db.select().from(officeResponseProjects).orderBy(desc(officeResponseProjects.updatedAt));
  }

  async getOfficeResponseProject(id: number): Promise<OfficeResponseProject | undefined> {
    const [project] = await db.select().from(officeResponseProjects).where(eq(officeResponseProjects.id, id));
    return project;
  }

  async createOfficeResponseProject(data: InsertOfficeResponseProject): Promise<OfficeResponseProject> {
    const [project] = await db.insert(officeResponseProjects).values(data).returning();
    return project;
  }

  async updateOfficeResponseProject(id: number, data: Partial<InsertOfficeResponseProject>): Promise<OfficeResponseProject | undefined> {
    const [project] = await db
      .update(officeResponseProjects)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(officeResponseProjects.id, id))
      .returning();
    return project;
  }

  async deleteOfficeResponseProject(id: number): Promise<void> {
    await db.delete(officeResponseProjects).where(eq(officeResponseProjects.id, id));
  }

  async getFilesByOfficeResponseProject(projectId: number, documentType?: string): Promise<OfficeResponseFile[]> {
    const conditions = documentType
      ? and(
          eq(officeResponseFiles.officeResponseProjectId, projectId),
          eq(officeResponseFiles.documentType, documentType)
        )
      : eq(officeResponseFiles.officeResponseProjectId, projectId);
    return db
      .select()
      .from(officeResponseFiles)
      .where(conditions)
      .orderBy(asc(officeResponseFiles.id));
  }

  async getOfficeResponseFile(id: number): Promise<OfficeResponseFile | undefined> {
    const [file] = await db.select().from(officeResponseFiles).where(eq(officeResponseFiles.id, id));
    return file;
  }

  async createOfficeResponseFile(data: InsertOfficeResponseFile): Promise<OfficeResponseFile> {
    const [file] = await db.insert(officeResponseFiles).values(data).returning();
    return file;
  }

  async updateOfficeResponseFile(id: number, data: Partial<InsertOfficeResponseFile>): Promise<OfficeResponseFile | undefined> {
    const [file] = await db
      .update(officeResponseFiles)
      .set(data)
      .where(eq(officeResponseFiles.id, id))
      .returning();
    return file;
  }

  async deleteOfficeResponseFile(id: number): Promise<void> {
    await db.delete(officeResponseFiles).where(eq(officeResponseFiles.id, id));
  }

  async getOfficeResponseConversation(id: number): Promise<OfficeResponseConversation | undefined> {
    const [c] = await db.select().from(officeResponseConversations).where(eq(officeResponseConversations.id, id));
    return c;
  }

  async getAllOfficeResponseConversations(projectId: number): Promise<OfficeResponseConversation[]> {
    return db
      .select()
      .from(officeResponseConversations)
      .where(eq(officeResponseConversations.officeResponseProjectId, projectId))
      .orderBy(desc(officeResponseConversations.createdAt));
  }

  async createOfficeResponseConversation(data: InsertOfficeResponseConversation): Promise<OfficeResponseConversation> {
    const [c] = await db.insert(officeResponseConversations).values(data).returning();
    return c;
  }

  async updateOfficeResponseConversation(id: number, data: { title?: string }): Promise<OfficeResponseConversation | undefined> {
    if (Object.keys(data).length === 0) return this.getOfficeResponseConversation(id);
    const [c] = await db.update(officeResponseConversations).set(data).where(eq(officeResponseConversations.id, id)).returning();
    return c;
  }

  async deleteOfficeResponseConversation(id: number): Promise<void> {
    await db.delete(officeResponseMessages).where(eq(officeResponseMessages.conversationId, id));
    await db.delete(officeResponseConversations).where(eq(officeResponseConversations.id, id));
  }

  async getOfficeResponseMessagesByConversation(conversationId: number): Promise<OfficeResponseMessage[]> {
    return db
      .select()
      .from(officeResponseMessages)
      .where(eq(officeResponseMessages.conversationId, conversationId))
      .orderBy(asc(officeResponseMessages.createdAt));
  }

  async createOfficeResponseMessage(data: InsertOfficeResponseMessage): Promise<OfficeResponseMessage> {
    const [m] = await db.insert(officeResponseMessages).values(data).returning();
    return m;
  }
}

export const storage = new DatabaseStorage();
