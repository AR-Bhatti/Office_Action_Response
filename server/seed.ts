/**
 * Seed database so a fresh deploy (e.g. Replit) has one Office Action Response project
 * with the same data as the local demo (prior art, claims as filed, summary).
 */
import { storage } from "./storage";
import {
  OFFICE_RESPONSE_SEED_PROJECT_NAME,
  OFFICE_RESPONSE_SEED_PRIOR_ART,
  OFFICE_RESPONSE_SEED_CLAIMS_AS_FILED,
  OFFICE_RESPONSE_SEED_SUMMARY,
} from "@shared/office-response-seed-data";

export async function seedDatabase() {
  const projects = await storage.getAllOfficeResponseProjects();
  if (projects.length > 0) {
    return;
  }
  await storage.createOfficeResponseProject({
    name: OFFICE_RESPONSE_SEED_PROJECT_NAME,
    extractedPriorArt: OFFICE_RESPONSE_SEED_PRIOR_ART,
    claimsAsFiledList: OFFICE_RESPONSE_SEED_CLAIMS_AS_FILED,
    officeResponseSummary: OFFICE_RESPONSE_SEED_SUMMARY,
  });
  console.log("[seed] Created default Office Action Response project with prior art, claims, and summary.");
}
