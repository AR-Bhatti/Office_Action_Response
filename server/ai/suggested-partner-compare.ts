/**
 * Compare a pasted list to the merged companies list using GPT-4.1 (temperature 0.3).
 * Reformat pasted list into same columns as merged list + in_merged_list; produce counts.
 */

import { openai, extractJsonObject } from "./utils";
import type { MergedCompany } from "@shared/schema";
import type { ComparisonResult } from "@shared/schema";

const MODEL = "gpt-4.1";
const TEMPERATURE = 0.3;

function buildSystemPrompt(mergedCompanies: MergedCompany[]): string {
  const mergedJson = JSON.stringify(
    mergedCompanies.map((c) => ({
      company_name: c.company_name,
      company_website: c.company_website,
      justification: c.justification,
    })),
    null,
    2
  );
  return `You are a precise data analyst. You will receive:
1. A "merged list" of companies (each with company_name, company_website, justification) from a prior GPT merge.
2. A "pasted list" - raw text that the user pasted (may be company names, URLs, or mixed format, one per line or in paragraphs).

Your tasks:
1. Parse the pasted list and identify each distinct company/entry. Normalize names and URLs where possible. If the same company is clearly listed more than once (identical or near-identical name, same URL, or obvious duplicate), treat it as one company and output only one row for it—eliminate redundancy so each company appears at most once in your output.
2. For each distinct company (after deduplication), determine whether it appears in the merged list. Match by normalizing: same company even if name/URL is slightly different (e.g. "Acme Corp" vs "Acme Corporation", or http vs https).
3. Reformat each distinct pasted-list entry into the same structure as the merged list: company_name, company_website (URL if you can infer or find it, otherwise empty string), justification (brief reason it might be a fit, or "From pasted list" if no context).
4. Add in_merged_list: true or false for each row.
5. Count: total distinct companies in the pasted list (after deduplication), how many of those are in the merged list, how many are not.

Output ONLY a valid JSON object, no markdown or explanation, with exactly these keys:
- "total_in_pasted" (number): total distinct companies in the pasted list after eliminating duplicates (same company listed multiple times counts as one)
- "in_merged_count" (number): how many of those appear in the merged list
- "not_in_merged_count" (number): how many do not appear in the merged list
- "rows" (array): each element has company_name (string), company_website (string), justification (string), in_merged_list (boolean)

Merged list (for reference):
${mergedJson}`;
}

function buildSystemPromptJustLinks(mergedCompanies: MergedCompany[]): string {
  const mergedJson = JSON.stringify(
    mergedCompanies.map((c) => ({
      company_name: c.company_name,
      company_website: c.company_website,
    })),
    null,
    2
  );
  return `You are a precise data analyst. You will receive:
1. A "merged list" of companies (each with company_name and company_website only; no justification).
2. A "pasted list" - raw text that the user pasted (may be company names, URLs, or mixed format, one per line or in paragraphs).

Your tasks:
1. Parse the pasted list and identify each distinct company/entry. Normalize names and URLs where possible. If the same company is clearly listed more than once (identical or near-identical name, same URL, or obvious duplicate), treat it as one company and output only one row for it—eliminate redundancy so each company appears at most once in your output.
2. For each distinct company (after deduplication), determine whether it appears in the merged list. Match by normalizing: same company even if name/URL is slightly different (e.g. "Acme Corp" vs "Acme Corporation", or http vs https).
3. Reformat each distinct pasted-list entry into: company_name, company_website (URL if you can infer or find it, otherwise empty string). Do NOT include or invent any justification; disregard any justification text in the pasted list.
4. Add in_merged_list: true or false for each row.
5. Count: total distinct companies in the pasted list (after deduplication), how many of those are in the merged list, how many are not.

Output ONLY a valid JSON object, no markdown or explanation, with exactly these keys:
- "total_in_pasted" (number): total distinct companies in the pasted list after eliminating duplicates
- "in_merged_count" (number): how many of those appear in the merged list
- "not_in_merged_count" (number): how many do not appear in the merged list
- "rows" (array): each element has company_name (string), company_website (string), in_merged_list (boolean). Do NOT include justification.

Merged list (for reference):
${mergedJson}`;
}

export async function runSuggestedPartnerCompare(
  mergedCompanies: MergedCompany[],
  pastedList: string,
  options?: { justLinks?: boolean }
): Promise<ComparisonResult> {
  if (!Array.isArray(mergedCompanies) || mergedCompanies.length === 0) {
    throw new Error("runSuggestedPartnerCompare requires a non-empty merged companies list");
  }
  const pasted = (pastedList || "").trim();
  if (!pasted) {
    throw new Error("runSuggestedPartnerCompare requires non-empty pasted list");
  }

  const systemPrompt = options?.justLinks
    ? buildSystemPromptJustLinks(mergedCompanies)
    : buildSystemPrompt(mergedCompanies);

  const response = await openai.chat.completions.create({
    model: MODEL,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: `Pasted list:\n\n${pasted}` },
    ],
    temperature: TEMPERATURE,
    max_tokens: 32768,
  });

  const content = response.choices[0]?.message?.content;
  if (content == null || typeof content !== "string") {
    throw new Error("No response from GPT for comparison");
  }

  const jsonStr = extractJsonObject(content);
  const parsed = JSON.parse(jsonStr) as unknown;

  if (!parsed || typeof parsed !== "object") {
    throw new Error("Invalid comparison response");
  }

  const rowsRaw = (parsed as Record<string, unknown>).rows;
  const rows: ComparisonResult["rows"] = [];

  if (Array.isArray(rowsRaw)) {
    for (const row of rowsRaw) {
      if (row && typeof row === "object" && "company_name" in row) {
        const r = row as Record<string, unknown>;
        rows.push({
          company_name: String(r.company_name ?? ""),
          company_website: String(r.company_website ?? ""),
          justification: String(r.justification ?? ""),
          in_merged_list: Boolean(r.in_merged_list),
        });
      }
    }
  }

  // Reconcile counts from actual rows so they always match the table (e.g. after deduplication)
  const total_in_pasted = rows.length;
  const in_merged_count = rows.filter((row) => row.in_merged_list).length;
  const not_in_merged_count = rows.filter((row) => !row.in_merged_list).length;

  return {
    total_in_pasted,
    in_merged_count,
    not_in_merged_count,
    rows,
  };
}
