/**
 * Merge N partner-search text outputs into one JSON list of unique companies using GPT-4.1.
 * Temperature 0.2, maximum context window.
 * Supports 5 lists (default flows) or N lists (e.g. Commercial Split 5×M).
 */

import { openai, extractJsonObject } from "./utils";
import type { MergedCompany } from "@shared/schema";

const MODEL = "gpt-4.1";
const TEMPERATURE = 0.2;

const SYSTEM_PROMPT = `You are a precise data consolidation assistant. You will receive five separate lists of companies (each list is the output of a separate research run). Each entry in those lists typically includes: company name, company website link, and a brief description of why it's a likely fit.

Your task:
1. Merge all five lists into a single list of UNIQUE companies (the union across all lists). Uniqueness is determined by normalizing company identity (same company even if name/URL is slightly different). Deduplicate within each list and across lists.
2. For each unique company in your merged list, set lists_present to the number of the five original lists (1–5) in which that company appeared.
3. Produce a single combined justification (brief) for why the company is a likely fit; you may merge or pick the best from multiple run descriptions.
4. For list_counts: for each of the five lists, count how many DISTINCT companies appear in that list (deduplicate within that list—if the same company is mentioned twice in List 3, count it once). So list_counts = [distinct_count_list1, distinct_count_list2, ..., distinct_count_list5].
5. CRITICAL consistency rule: The total number of unique companies (length of "companies") must be at least the maximum of the five list_counts. No single list can have more distinct companies than the total unique companies in the merged list. So: length(companies) >= max(list_counts). If List 3 has 81 distinct companies, your merged "companies" array must contain at least 81 companies.
6. Output ONLY a valid JSON object, no markdown or explanation, with exactly two keys:
   - "companies": an array where each element has: company_name (string), company_website (string, URL), lists_present (number, 1–5), justification (string, brief)
   - "list_counts": an array of exactly 5 integers: [distinct_in_list1, distinct_in_list2, distinct_in_list3, distinct_in_list4, distinct_in_list5]`;

const SYSTEM_PROMPT_JUST_LINKS = `You are a precise data consolidation assistant. You will receive five separate lists of companies (each list is the output of a separate research run). Each entry in those lists contains ONLY: company name and company website link (no justification or description).

Your task:
1. Merge all five lists into a single list of UNIQUE companies (the union across all lists). Uniqueness is determined by normalizing company identity (same company even if name/URL is slightly different). Deduplicate within each list and across lists.
2. For each unique company in your merged list, set lists_present to the number of the five original lists (1–5) in which that company appeared.
3. Do NOT include a justification field; the input lists have no justifications. Output only company_name, company_website, and lists_present for each company.
4. For list_counts: for each of the five lists, count how many DISTINCT companies appear in that list (deduplicate within that list). So list_counts = [distinct_count_list1, distinct_count_list2, distinct_count_list3, distinct_count_list4, distinct_count_list5].
5. CRITICAL consistency rule: The total number of unique companies (length of "companies") must be at least the maximum of the five list_counts. So: length(companies) >= max(list_counts).
6. Output ONLY a valid JSON object, no markdown or explanation, with exactly two keys:
   - "companies": an array where each element has ONLY: company_name (string), company_website (string, URL), lists_present (number, 1–5). Do not include justification.
   - "list_counts": an array of exactly 5 integers: [distinct_in_list1, distinct_in_list2, distinct_in_list3, distinct_in_list4, distinct_in_list5]`;

function buildSystemPromptJustLinksN(n: number): string {
  return `You are a precise data consolidation assistant. You will receive ${n} separate lists of companies (each list is the output of a separate research run). Each entry in those lists contains ONLY: company name and company website link (no justification or description).

Your task:
1. Merge all ${n} lists into a single list of UNIQUE companies (the union across all lists). Uniqueness is determined by normalizing company identity (same company even if name/URL is slightly different). Deduplicate within each list and across lists.
2. For each unique company in your merged list, set lists_present to the number of the ${n} original lists (1–${n}) in which that company appeared, and set list_indices to an array of the 1-based list numbers (1 through ${n}) in which that company appeared. E.g. if a company appeared in List 2 and List 7, list_indices = [2, 7].
3. Do NOT include a justification field; the input lists have no justifications. Output company_name, company_website, lists_present, and list_indices for each company.
4. For list_counts: for each of the ${n} lists, count how many DISTINCT companies appear in that list (deduplicate within that list). So list_counts = [distinct_count_list1, distinct_count_list2, ..., distinct_count_list${n}].
5. CRITICAL consistency rule: The total number of unique companies (length of "companies") must be at least the maximum of the ${n} list_counts. So: length(companies) >= max(list_counts).
6. Output ONLY a valid JSON object, no markdown or explanation, with exactly two keys:
   - "companies": an array where each element has: company_name (string), company_website (string, URL), lists_present (number, 1–${n}), list_indices (array of integers, the 1-based list numbers 1–${n} where this company appeared).
   - "list_counts": an array of exactly ${n} integers: [distinct_in_list1, distinct_in_list2, ..., distinct_in_list${n}]`;
}

function buildUserMessage(outputs: string[]): string {
  const parts = outputs.map((text, i) => `--- List ${i + 1} ---\n${text}`);
  return parts.join("\n\n");
}

export interface MergePartnerListsResult {
  companies: MergedCompany[];
  listCounts: number[];
  /** When N-list merge: 1-based list indices per company (same order as companies). Used to compute commercial_archetypes. */
  listIndicesByCompany?: number[][];
}

export async function mergePartnerLists(
  outputs: string[],
  options?: { justLinks?: boolean }
): Promise<MergePartnerListsResult> {
  if (!Array.isArray(outputs) || outputs.length === 0) {
    throw new Error("mergePartnerLists requires a non-empty array of run outputs");
  }

  const n = outputs.length;
  const useNListPrompt = options?.justLinks && n !== 5;
  const systemPrompt = useNListPrompt
    ? buildSystemPromptJustLinksN(n)
    : options?.justLinks
      ? SYSTEM_PROMPT_JUST_LINKS
      : SYSTEM_PROMPT;
  const userContent = buildUserMessage(outputs);

  const response = await openai.chat.completions.create({
    model: MODEL,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userContent },
    ],
    temperature: TEMPERATURE,
    max_tokens: 32768,
  });

  const content = response.choices[0]?.message?.content;
  if (content == null || typeof content !== "string") {
    throw new Error("No response from GPT for merge");
  }

  const jsonStr = extractJsonObject(content);
  const parsed = JSON.parse(jsonStr) as unknown;

  if (!parsed || typeof parsed !== "object" || !("companies" in parsed)) {
    throw new Error("Merge response missing companies array");
  }

  const companiesRaw = (parsed as { companies?: unknown }).companies;
  const listCountsRaw = (parsed as { list_counts?: unknown }).list_counts;

  const maxListPresent = useNListPrompt ? n : 5;
  const result: MergedCompany[] = [];
  const listIndicesByCompany: number[][] = [];
  const companiesArray = Array.isArray(companiesRaw) ? companiesRaw : [];
  for (let i = 0; i < companiesArray.length; i++) {
    const row = companiesArray[i];
    if (row && typeof row === "object" && "company_name" in row && "company_website" in row) {
      const listIndicesRaw = useNListPrompt && "list_indices" in row ? (row as { list_indices?: unknown }).list_indices : undefined;
      const listIndices: number[] = Array.isArray(listIndicesRaw)
        ? listIndicesRaw.map((x) => Math.max(1, Math.min(n, Math.floor(Number(x) || 0))))
        : [];
      result.push({
        company_name: String(row.company_name ?? ""),
        company_website: String(row.company_website ?? ""),
        lists_present: Math.min(maxListPresent, Math.max(1, Number(row.lists_present) || 1)),
        justification: String(row.justification ?? ""),
      });
      if (useNListPrompt) listIndicesByCompany.push(listIndices);
    }
  }

  let listCounts: number[] = [];
  const expectedCountLen = useNListPrompt ? n : 5;
  if (Array.isArray(listCountsRaw) && listCountsRaw.length >= expectedCountLen) {
    listCounts = listCountsRaw.slice(0, expectedCountLen).map((num) => Math.max(0, Number(num) || 0));
    // Sanity: no list can have more distinct companies than the merged total
    const total = result.length;
    if (total > 0 && listCounts.some((c) => c > total)) {
      listCounts = listCounts.map((c) => Math.min(c, total));
    }
  }

  return {
    companies: result,
    listCounts,
    listIndicesByCompany: useNListPrompt ? listIndicesByCompany : undefined,
  };
}
