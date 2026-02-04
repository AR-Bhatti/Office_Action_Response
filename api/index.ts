import type { IncomingMessage, ServerResponse } from "http";
import { getApp } from "../server/index";

/**
 * Vercel serverless handler. All requests are rewritten here so Express handles /api/* and SPA.
 */
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  try {
    const app = await getApp();
    app(req, res);
  } catch (err) {
    console.error("[api/index] getApp error:", err);
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ message: "Server initialization failed" }));
  }
}
