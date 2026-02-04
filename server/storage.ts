import { db } from "./db";
import {
  projects, files, inventionAnalysis, concepts,
  priorArtReferences, priorArtMatrix, claimDrafts,
  type Project, type InsertProject,
  type File as FileType, type InsertFile,
  type InventionAnalysis, type InsertInventionAnalysis,
  type Concept, type InsertConcept,
  type PriorArtReference, type InsertPriorArtReference,
  type PriorArtMatrix as PriorArtMatrixType, type InsertPriorArtMatrix,
  type ClaimDraft, type InsertClaimDraft,
} from "@shared/schema";
import { eq, asc, desc, and, sql } from "drizzle-orm";

export interface IStorage {
  // Projects
  getAllProjects(): Promise<Project[]>;
  getProject(id: number): Promise<Project | undefined>;
  createProject(data: InsertProject): Promise<Project>;
  updateProject(id: number, data: Partial<InsertProject>): Promise<Project | undefined>;
  deleteProject(id: number): Promise<void>;

  // Files
  getFilesByProject(projectId: number): Promise<FileType[]>;
  getFile(id: number): Promise<FileType | undefined>;
  createFile(data: InsertFile): Promise<FileType>;
  updateFile(id: number, data: Partial<InsertFile>): Promise<FileType | undefined>;
  deleteFile(id: number): Promise<void>;

  // Analysis
  getAnalysisByProject(projectId: number): Promise<InventionAnalysis | undefined>;
  createAnalysis(data: InsertInventionAnalysis): Promise<InventionAnalysis>;
  updateAnalysis(projectId: number, data: Partial<InsertInventionAnalysis>): Promise<InventionAnalysis | undefined>;

  // Concepts
  getConceptsByProject(projectId: number): Promise<Concept[]>;
  getConcept(id: number): Promise<Concept | undefined>;
  createConcept(data: InsertConcept): Promise<Concept>;
  updateConcept(id: number, data: Partial<InsertConcept>): Promise<Concept | undefined>;
  deleteConcept(id: number): Promise<void>;
  deleteConceptsByProject(projectId: number): Promise<void>;
  deselectAllConceptsByProject(projectId: number): Promise<void>;

  // Prior Art References
  getPriorArtByProject(projectId: number): Promise<PriorArtReference[]>;
  getPriorArtReference(id: number): Promise<PriorArtReference | undefined>;
  createPriorArtReference(data: InsertPriorArtReference): Promise<PriorArtReference>;
  updatePriorArtReference(id: number, data: Partial<InsertPriorArtReference>): Promise<PriorArtReference | undefined>;
  deletePriorArtReference(id: number): Promise<void>;
  deletePriorArtReferencesByProject(projectId: number): Promise<void>;

  // Prior Art Matrix
  getMatrixByProject(projectId: number): Promise<PriorArtMatrixType[]>;
  createMatrixEntry(data: InsertPriorArtMatrix): Promise<PriorArtMatrixType>;
  upsertMatrixEntry(data: InsertPriorArtMatrix): Promise<PriorArtMatrixType>;
  deleteMatrixByProject(projectId: number): Promise<void>;

  // Claim Drafts
  getClaimByProject(projectId: number): Promise<ClaimDraft | undefined>;
  createClaim(data: InsertClaimDraft): Promise<ClaimDraft>;
  updateClaim(projectId: number, data: Partial<InsertClaimDraft>): Promise<ClaimDraft | undefined>;
}

export class DatabaseStorage implements IStorage {
  // Projects
  async getAllProjects(): Promise<Project[]> {
    return db.select().from(projects).orderBy(desc(projects.updatedAt));
  }

  async getProject(id: number): Promise<Project | undefined> {
    const [project] = await db.select().from(projects).where(eq(projects.id, id));
    return project;
  }

  async createProject(data: InsertProject): Promise<Project> {
    const [project] = await db.insert(projects).values(data).returning();
    return project;
  }

  async updateProject(id: number, data: Partial<InsertProject>): Promise<Project | undefined> {
    const [project] = await db
      .update(projects)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(projects.id, id))
      .returning();
    return project;
  }

  async deleteProject(id: number): Promise<void> {
    await db.delete(projects).where(eq(projects.id, id));
  }

  // Files
  async getFilesByProject(projectId: number): Promise<FileType[]> {
    return db.select().from(files).where(eq(files.projectId, projectId)).orderBy(asc(files.id));
  }

  async getFile(id: number): Promise<FileType | undefined> {
    const [file] = await db.select().from(files).where(eq(files.id, id));
    return file;
  }

  async createFile(data: InsertFile): Promise<FileType> {
    const [file] = await db.insert(files).values(data).returning();
    return file;
  }

  async updateFile(id: number, data: Partial<InsertFile>): Promise<FileType | undefined> {
    const [file] = await db.update(files).set(data).where(eq(files.id, id)).returning();
    return file;
  }

  async deleteFile(id: number): Promise<void> {
    await db.delete(files).where(eq(files.id, id));
  }

  // Analysis
  async getAnalysisByProject(projectId: number): Promise<InventionAnalysis | undefined> {
    const [analysis] = await db.select().from(inventionAnalysis).where(eq(inventionAnalysis.projectId, projectId));
    return analysis;
  }

  async createAnalysis(data: InsertInventionAnalysis): Promise<InventionAnalysis> {
    const [analysis] = await db.insert(inventionAnalysis).values(data).returning();
    return analysis;
  }

  async updateAnalysis(projectId: number, data: Partial<InsertInventionAnalysis>): Promise<InventionAnalysis | undefined> {
    const [analysis] = await db
      .update(inventionAnalysis)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(inventionAnalysis.projectId, projectId))
      .returning();
    return analysis;
  }

  // Concepts
  async getConceptsByProject(projectId: number): Promise<Concept[]> {
    return db.select().from(concepts).where(eq(concepts.projectId, projectId)).orderBy(concepts.order);
  }

  async getConcept(id: number): Promise<Concept | undefined> {
    const [concept] = await db.select().from(concepts).where(eq(concepts.id, id));
    return concept;
  }

  async createConcept(data: InsertConcept): Promise<Concept> {
    const [concept] = await db.insert(concepts).values(data).returning();
    return concept;
  }

  async updateConcept(id: number, data: Partial<InsertConcept>): Promise<Concept | undefined> {
    const [concept] = await db.update(concepts).set(data).where(eq(concepts.id, id)).returning();
    return concept;
  }

  async deleteConcept(id: number): Promise<void> {
    await db.delete(concepts).where(eq(concepts.id, id));
  }

  async deleteConceptsByProject(projectId: number): Promise<void> {
    await db.delete(concepts).where(eq(concepts.projectId, projectId));
  }

  async deselectAllConceptsByProject(projectId: number): Promise<void> {
    await db.update(concepts).set({ selected: false }).where(eq(concepts.projectId, projectId));
  }

  // Prior Art References
  async getPriorArtByProject(projectId: number): Promise<PriorArtReference[]> {
    return db
      .select()
      .from(priorArtReferences)
      .where(eq(priorArtReferences.projectId, projectId))
      .orderBy(asc(priorArtReferences.id));
  }

  async getPriorArtReference(id: number): Promise<PriorArtReference | undefined> {
    const [ref] = await db.select().from(priorArtReferences).where(eq(priorArtReferences.id, id));
    return ref;
  }

  async createPriorArtReference(data: InsertPriorArtReference): Promise<PriorArtReference> {
    const [ref] = await db.insert(priorArtReferences).values(data).returning();
    return ref;
  }

  async updatePriorArtReference(id: number, data: Partial<InsertPriorArtReference>): Promise<PriorArtReference | undefined> {
    const [ref] = await db.update(priorArtReferences).set(data).where(eq(priorArtReferences.id, id)).returning();
    return ref;
  }

  async deletePriorArtReference(id: number): Promise<void> {
    await db.delete(priorArtReferences).where(eq(priorArtReferences.id, id));
  }

  async deletePriorArtReferencesByProject(projectId: number): Promise<void> {
    await db.delete(priorArtReferences).where(eq(priorArtReferences.projectId, projectId));
  }

  // Prior Art Matrix
  async getMatrixByProject(projectId: number): Promise<PriorArtMatrixType[]> {
    return db.select().from(priorArtMatrix).where(eq(priorArtMatrix.projectId, projectId));
  }

  async createMatrixEntry(data: InsertPriorArtMatrix): Promise<PriorArtMatrixType> {
    const [entry] = await db.insert(priorArtMatrix).values(data).returning();
    return entry;
  }

  async upsertMatrixEntry(data: InsertPriorArtMatrix): Promise<PriorArtMatrixType> {
    // Check if entry exists
    const [existing] = await db.select().from(priorArtMatrix)
      .where(and(
        eq(priorArtMatrix.referenceId, data.referenceId),
        eq(priorArtMatrix.conceptId, data.conceptId)
      ));

    if (existing) {
      const [updated] = await db.update(priorArtMatrix)
        .set({ status: data.status, explanation: data.explanation })
        .where(eq(priorArtMatrix.id, existing.id))
        .returning();
      return updated;
    }

    return this.createMatrixEntry(data);
  }

  async deleteMatrixByProject(projectId: number): Promise<void> {
    await db.delete(priorArtMatrix).where(eq(priorArtMatrix.projectId, projectId));
  }

  // Claim Drafts
  async getClaimByProject(projectId: number): Promise<ClaimDraft | undefined> {
    const [claim] = await db.select().from(claimDrafts).where(eq(claimDrafts.projectId, projectId));
    return claim;
  }

  async createClaim(data: InsertClaimDraft): Promise<ClaimDraft> {
    const [claim] = await db.insert(claimDrafts).values(data).returning();
    return claim;
  }

  async updateClaim(projectId: number, data: Partial<InsertClaimDraft>): Promise<ClaimDraft | undefined> {
    const [claim] = await db
      .update(claimDrafts)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(claimDrafts.projectId, projectId))
      .returning();
    return claim;
  }
}

export const storage = new DatabaseStorage();
