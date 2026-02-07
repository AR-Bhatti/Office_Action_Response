import { db } from "../../db";
import { conversations, messages } from "@shared/schema";
import { eq, desc, isNull } from "drizzle-orm";

export interface IChatStorage {
  getConversation(id: number): Promise<typeof conversations.$inferSelect | undefined>;
  getAllConversations(projectId?: number | null): Promise<(typeof conversations.$inferSelect)[]>;
  createConversation(title: string, projectId?: number | null): Promise<typeof conversations.$inferSelect>;
  updateConversation(id: number, data: { title?: string }): Promise<typeof conversations.$inferSelect | undefined>;
  deleteConversation(id: number): Promise<void>;
  deleteConversationsByProject(projectId: number): Promise<void>;
  getMessagesByConversation(conversationId: number): Promise<(typeof messages.$inferSelect)[]>;
  createMessage(conversationId: number, role: string, content: string): Promise<typeof messages.$inferSelect>;
}

export const chatStorage: IChatStorage = {
  async getConversation(id: number) {
    const [conversation] = await db.select().from(conversations).where(eq(conversations.id, id));
    return conversation;
  },

  async getAllConversations(projectId?: number | null) {
    if (projectId != null) {
      return db.select().from(conversations).where(eq(conversations.projectId, projectId)).orderBy(desc(conversations.createdAt));
    }
    return db.select().from(conversations).where(isNull(conversations.projectId)).orderBy(desc(conversations.createdAt));
  },

  async createConversation(title: string, projectId?: number | null) {
    const [conversation] = await db.insert(conversations).values({ title, projectId: projectId ?? null }).returning();
    return conversation;
  },

  async updateConversation(id: number, data: { title?: string }) {
    if (Object.keys(data).length === 0) return this.getConversation(id);
    const [conversation] = await db.update(conversations).set(data).where(eq(conversations.id, id)).returning();
    return conversation;
  },

  async deleteConversation(id: number) {
    await db.delete(messages).where(eq(messages.conversationId, id));
    await db.delete(conversations).where(eq(conversations.id, id));
  },

  async deleteConversationsByProject(projectId: number) {
    const list = await db.select({ id: conversations.id }).from(conversations).where(eq(conversations.projectId, projectId));
    for (const c of list) {
      await db.delete(messages).where(eq(messages.conversationId, c.id));
    }
    await db.delete(conversations).where(eq(conversations.projectId, projectId));
  },

  async getMessagesByConversation(conversationId: number) {
    return db.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(messages.createdAt);
  },

  async createMessage(conversationId: number, role: string, content: string) {
    const [message] = await db.insert(messages).values({ conversationId, role, content }).returning();
    return message;
  },
};

