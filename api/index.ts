import type { IncomingMessage, ServerResponse } from "http";
import { getApp } from "../server/index";

/**
 * Vercel serverless handler: forwards every request to the Express app.
 * All routes (including /api/* and SPA fallback) are handled by Express.
 */
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
) {
  const app = await getApp();
  app(req, res);
}
