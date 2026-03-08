/**
 * Clears all data from the Office Action Response tables (this branch's tables).
 * Run with: npm run db:clear-office-response
 */
import "dotenv/config";
import { db } from "../server/db";
import {
  officeResponseMessages,
  officeResponseConversations,
  officeResponseFiles,
  officeResponseProjects,
} from "@shared/schema";

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required");
  }

  console.log("Clearing Office Action Response data...");

  await db.delete(officeResponseMessages);
  console.log("  Cleared office_response_messages");

  await db.delete(officeResponseConversations);
  console.log("  Cleared office_response_conversations");

  await db.delete(officeResponseFiles);
  console.log("  Cleared office_response_files");

  await db.delete(officeResponseProjects);
  console.log("  Cleared office_response_projects");

  console.log("Done. You can start from scratch.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
