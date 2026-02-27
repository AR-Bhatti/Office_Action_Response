import OpenAI from "openai";

// Prefer Replit-style env vars; fall back to OPENAI_API_KEY for local dev. Use dummy so server starts without keys.
const openaiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY || process.env.OPENAI_API_KEY || "dummy";
export const openai = new OpenAI({
  apiKey: openaiKey,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

export const gemini = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_GEMINI_API_KEY || "dummy",
  baseURL: process.env.AI_INTEGRATIONS_GEMINI_BASE_URL,
});

// Direct OpenAI client for web search (uses user's API key, not Replit integration)
export const openaiDirect = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || "dummy",
});

/** Extract a JSON object from AI response that may be wrapped in markdown code blocks or have trailing text. */
export function extractJsonObject(raw: string): string {
  let text = raw.trim();
  // Strip markdown code block if present (```json ... ``` or ``` ... ```)
  const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    text = codeBlockMatch[1].trim();
  }
  const start = text.indexOf("{");
  if (start === -1) {
    throw new Error("No JSON object found in response");
  }
  // Find matching closing brace (handles nested objects)
  let depth = 0;
  let end = -1;
  for (let i = start; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}") {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end === -1) {
    throw new Error("Unbalanced braces in JSON response");
  }
  return text.slice(start, end + 1);
}

/** Extract a JSON array from AI response that may be wrapped in markdown code blocks or have trailing text. */
export function extractJsonArray(raw: string): string {
  let text = raw.trim();
  const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    text = codeBlockMatch[1].trim();
  }
  const start = text.indexOf("[");
  if (start === -1) {
    throw new Error("No JSON array found in response");
  }
  let depth = 0;
  let end = -1;
  for (let i = start; i < text.length; i++) {
    if (text[i] === "[" || text[i] === "{") depth++;
    else if (text[i] === "]" || text[i] === "}") {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end === -1) {
    throw new Error("Unbalanced brackets in JSON response");
  }
  return text.slice(start, end + 1);
}

/** Get client and model based on user preference (used by prompt modules). */
export function getAIClient(preferredModel?: string) {
  const isGeminiAvailable = !!(
    process.env.AI_INTEGRATIONS_GEMINI_API_KEY && process.env.AI_INTEGRATIONS_GEMINI_BASE_URL
  );

  if (preferredModel === "gemini" && isGeminiAvailable) {
    return { client: gemini, model: "gemini-3-pro-preview" };
  }

  return { client: openai, model: "gpt-5.2" };
}
