/**
 * Innovation Cores chat: conversation over invention context + optional table updates.
 * Uses GPT 4.1, temperature 1. Two-step table updates: (1) plan what to change, (2) apply and return new table.
 */
import { openai } from "./utils";

const MODEL = "gpt-4.1";
const TEMPERATURE = 1;
const MAX_TOKENS = 8192;

export interface InnovationCoresChatContext {
  filedApplicationText: string;
  commercialDescriptions: string;
  problemStatement: string;
  coreInventionValue: string;
  /** Current Innovation Cores table (aspect_name, description, hierarchy_designation, commercial_alignment). */
  innovationCoresTable: { aspect_name: string; description: string; hierarchy_designation: string; commercial_alignment: string }[];
}

/** Table change operation for the plan. */
export interface TableChangeOp {
  op: "add" | "update" | "delete";
  row_index?: number;
  aspect_name?: string;
  description?: string;
  hierarchy_designation?: string;
  commercial_alignment?: string;
}

const SYSTEM_PROMPT = `You are an expert patent strategist assisting with an Invention Cores analysis. You have full context below: the filed application (specification), commercial applications/products, problem statement, core invention value, and the current Innovation Cores table.

Definition of "commercial_alignment" (for the table): Focus on potential monetary value in the marketplace—e.g. revenue potential, competitive differentiation, licensing value, or new market opportunities. Do NOT use commercial_alignment to describe how the aspect supports the problem statement, product descriptions, or other context; use it only for market/monetization value.

When to update the table:
- Update the table whenever the user's intent is to change the Innovation Cores table. Intent can be explicit (e.g. "add that", "remove X", "revise the table") or implicit (e.g. they described an aspect in detail and clearly want it captured; they are confirming or clarifying after you offered to update; they are narrowing scope like "just that part" or "only the error smoothing"). Do not require specific wording—infer intent from what they said and from the prior turn (e.g. if you asked "Would you like me to add this to the table?" and they respond in the affirmative or with a clarification of scope, treat it as a table update).
- If intent is ambiguous (e.g. they only asked for an explanation), answer and then offer once: "Would you like me to add this to the Innovation Cores table?" or "Would you like me to update the table to reflect this?" If they later confirm or clarify that they want the table updated, output a plan immediately—do not ask again.

When you will output a table change plan: your reply to the user must be exactly one short sentence: "Modifying the table now." Do not describe what you will change or list the plan in the chat. Then output exactly the line \`---TABLE_PLAN---\` (on its own line) and then a JSON array of operations. No other text after the delimiter.

Table change operations (JSON array after the delimiter):
- \`{ "op": "add", "aspect_name": "...", "description": "...", "hierarchy_designation": "Primary Innovation Core" | "Secondary/Implementation Feature" | "Untapped Potential", "commercial_alignment": "..." }\` (commercial_alignment = market/monetization value only)
- \`{ "op": "update", "row_index": 0, "aspect_name"?: "...", "description"?: "...", "hierarchy_designation"?: "...", "commercial_alignment"?: "..." }\` (only include fields to change; row_index is 0-based)
- \`{ "op": "delete", "row_index": 0 }\`

If the user's intent does not involve changing the table, do not output \`---TABLE_PLAN---\` at all.`;

export const TABLE_PLAN_DELIMITER = "---TABLE_PLAN---";

const ASSESSMENT_PROMPT = `Does this user message indicate an intent to add to, remove from, or otherwise modify the Innovation Cores table?

Consider: (1) Explicit requests to change the table in any wording. (2) Providing or referring to content that should become or update a row. (3) Any reply that confirms or narrows a prior offer to update the table (e.g. agreement, or scope like "just X" or "only that part"). Use conversation context: a short reply may refer to the previous assistant message.

Reply YES if the user's intent involves changing the table; reply NO only if the message is purely informational (e.g. a question about the invention with no indication they want the table changed). Reply with only YES or NO.`;

/** Quick assessment: does the user message require a table update? Used to strengthen the main prompt when YES. */
export async function assessInnovationCoresTableUpdateNeeded(userContent: string): Promise<boolean> {
  const content = String(userContent).trim();
  if (!content) return false;
  const response = await openai.chat.completions.create({
    model: MODEL,
    messages: [
      { role: "system", content: ASSESSMENT_PROMPT },
      { role: "user", content },
    ],
    temperature: 0,
    max_tokens: 10,
  });
  const text = (response.choices[0]?.message?.content ?? "").trim().toUpperCase();
  return text.startsWith("YES");
}

/** Build the messages array for the chat (for streaming or non-streaming). */
export function buildInnovationCoresChatMessages(
  context: InnovationCoresChatContext,
  conversationMessages: { role: "user" | "assistant"; content: string }[],
  userContent: string,
  options?: { tableUpdateRequired?: boolean }
): { role: "system" | "user" | "assistant"; content: string }[] {
  const contextBlock = buildContextBlock(context);
  let systemContent = `${SYSTEM_PROMPT}\n\n---\n\nCONTEXT:\n${contextBlock}`;
  if (options?.tableUpdateRequired) {
    systemContent += `\n\nIMPORTANT: The user's message requires updating the Innovation Cores table. You MUST output a table change plan. Your reply to the user must be exactly: "Modifying the table now." Then output the line ---TABLE_PLAN--- and the JSON array of operations.`;
  }
  return [
    { role: "system", content: systemContent },
    ...conversationMessages.map((m) => ({ ...m, role: m.role as "user" | "assistant" })),
    { role: "user", content: userContent },
  ];
}

function buildContextBlock(ctx: InnovationCoresChatContext): string {
  const tableJson =
    ctx.innovationCoresTable.length === 0
      ? "(Table is empty.)"
      : JSON.stringify(ctx.innovationCoresTable, null, 2);
  return `
## Filed application (specification)
${ctx.filedApplicationText.slice(0, 80_000) || "(None provided.)"}

## Commercial applications / products
${ctx.commercialDescriptions || "(None provided.)"}

## Problem statement
${ctx.problemStatement || "(None provided.)"}

## Core invention value
${ctx.coreInventionValue || "(None provided.)"}

## Current Innovation Cores table (JSON)
${tableJson}
`.trim();
}

/**
 * Run one chat turn: conversation history + new user message → reply text and optional table plan.
 */
export async function runInnovationCoresChatTurn(
  context: InnovationCoresChatContext,
  conversationMessages: { role: "user" | "assistant"; content: string }[],
  userContent: string
): Promise<{ reply: string; tablePlan: TableChangeOp[] | null }> {
  const contextBlock = buildContextBlock(context);
  const systemContent = `${SYSTEM_PROMPT}\n\n---\n\nCONTEXT:\n${contextBlock}`;
  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "system", content: systemContent },
    ...conversationMessages.map((m) => ({ ...m, role: m.role as "user" | "assistant" })),
    { role: "user", content: userContent },
  ];

  const response = await openai.chat.completions.create({
    model: MODEL,
    messages,
    temperature: TEMPERATURE,
    max_tokens: MAX_TOKENS,
  });

  const raw = response.choices[0]?.message?.content?.trim() ?? "";
  const delimiterIdx = raw.indexOf(TABLE_PLAN_DELIMITER);
  let reply = raw;
  let tablePlan: TableChangeOp[] | null = null;

  if (delimiterIdx !== -1) {
    reply = raw.slice(0, delimiterIdx).trim();
    const afterDelimiter = raw.slice(delimiterIdx + TABLE_PLAN_DELIMITER.length).trim();
    try {
      const parsed = JSON.parse(afterDelimiter) as unknown;
      if (Array.isArray(parsed) && parsed.length > 0) {
        tablePlan = parsed.filter(
          (x): x is TableChangeOp =>
            x != null &&
            typeof x === "object" &&
            typeof (x as TableChangeOp).op === "string" &&
            ["add", "update", "delete"].includes((x as TableChangeOp).op)
        ) as TableChangeOp[];
      }
    } catch {
      // ignore parse errors
    }
  }

  return { reply, tablePlan };
}

const APPLY_SYSTEM = `You are a precise assistant. You will receive the current Innovation Cores table (JSON array) and a list of operations (add, update, delete). Apply the operations in order and output ONLY the resulting full table as a single JSON array. No explanation, no markdown fences. Each element must have: aspect_name, description, hierarchy_designation, commercial_alignment.`;

/**
 * Apply a table change plan to the current table; returns the new full table.
 */
export async function applyInnovationCoresTablePlan(
  currentTable: InnovationCoresChatContext["innovationCoresTable"],
  plan: TableChangeOp[]
): Promise<InnovationCoresChatContext["innovationCoresTable"]> {
  if (plan.length === 0) return currentTable;

  const userContent = `Current table:\n\`\`\`json\n${JSON.stringify(currentTable, null, 2)}\n\`\`\`\n\nOperations to apply (in order):\n\`\`\`json\n${JSON.stringify(plan, null, 2)}\n\`\`\`\n\nOutput the full new table as a single JSON array only.`;

  const response = await openai.chat.completions.create({
    model: MODEL,
    messages: [
      { role: "system", content: APPLY_SYSTEM },
      { role: "user", content: userContent },
    ],
    temperature: 0.2,
    max_tokens: 8192,
  });

  const text = response.choices[0]?.message?.content?.trim() ?? "";
  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) return currentTable;
  try {
    const parsed = JSON.parse(jsonMatch[0]) as unknown;
    if (!Array.isArray(parsed)) return currentTable;
    return parsed
      .filter(
        (x): x is InnovationCoresChatContext["innovationCoresTable"][number] =>
          x != null &&
          typeof x === "object" &&
          typeof (x as { aspect_name?: unknown }).aspect_name === "string" &&
          typeof (x as { description?: unknown }).description === "string" &&
          typeof (x as { hierarchy_designation?: unknown }).hierarchy_designation === "string" &&
          typeof (x as { commercial_alignment?: unknown }).commercial_alignment === "string"
      )
      .map((x) => ({
        aspect_name: String((x as { aspect_name: string }).aspect_name),
        description: String((x as { description: string }).description),
        hierarchy_designation: String((x as { hierarchy_designation: string }).hierarchy_designation),
        commercial_alignment: String((x as { commercial_alignment: string }).commercial_alignment),
      }));
  } catch {
    return currentTable;
  }
}
