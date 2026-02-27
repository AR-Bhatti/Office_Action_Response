/**
 * Commercial Split: enrich ranked companies via Perplexity (web-grounded), then normalize to structured fields with a bridge prompt.
 * Uses a concurrency limit to avoid Perplexity 429 rate limits.
 */

import pLimit from "p-limit";
import type { RankedMergedRow, EnrichedRankedRow, CompanyEnrichment } from "@shared/schema";
import { openai, extractJsonObject } from "./utils";

const PERPLEXITY_CONCURRENCY = 1;
/** Delay between each request to stay under rate limit (ms). */
const PERPLEXITY_DELAY_BETWEEN_REQUESTS_MS = 2500;
const PERPLEXITY_429_MAX_RETRIES = 6;
const PERPLEXITY_429_INITIAL_MS = 8000;

const PERPLEXITY_ENRICHMENT_PROMPT = `Given the company name and company website link below, identify the following fields:
- is_public = whether the company is public (boolean)
- year_founded = what year the company was founded (integer)
- employee_count = approximate number of employees (if the only explicit data you find is a range then return that range) (string)
- industry = industry of the company (string)
- revenue = most recent annual revenue (in whatever currency is listed for the company and then converted to USD if possible) (string)
- headquartered_country = country the company is headquartered in (string)
- root_domain = root domain of the company website from the URL website link provided (string)

ONLY return those fields (no additional justification or context). If you cannot find AND confirm the information for any of those fields, return null for that field. It is very important that you do not hallucinate.

Company Name: [Insert company name]
Company Website: [Insert company website]`;

const BRIDGE_SYSTEM = `You are a strict data extractor. You will receive raw text from a web search about a company. Extract exactly these fields as a JSON object with only these keys (use null for any missing or unconfirmed value):
- is_public (boolean or null)
- year_founded (integer or null)
- employee_count (string or null)
- industry (string or null)
- revenue (string or null)
- headquartered_country (string or null)
- root_domain (string or null)

Output ONLY a single JSON object, no markdown, no explanation.`;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callPerplexity(prompt: string): Promise<string> {
  const apiKey = process.env.PERPLEXITY_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Company enrichment requires PERPLEXITY_API_KEY. Get a key at https://www.perplexity.ai/settings/api and add it to .env"
    );
  }
  let lastError: Error | null = null;
  for (let attempt = 0; attempt <= PERPLEXITY_429_MAX_RETRIES; attempt++) {
    const res = await fetch("https://api.perplexity.ai/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "sonar",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.1,
        max_tokens: 1024,
      }),
    });
    if (res.status === 429 && attempt < PERPLEXITY_429_MAX_RETRIES) {
      const waitMs = PERPLEXITY_429_INITIAL_MS * Math.pow(2, attempt);
      console.warn(`[enrichment] Perplexity 429, waiting ${waitMs}ms before retry (${attempt + 1}/${PERPLEXITY_429_MAX_RETRIES})`);
      await sleep(waitMs);
      continue;
    }
    if (!res.ok) {
      const err = await res.text();
      lastError = new Error(`Perplexity API error ${res.status}: ${err || res.statusText}`);
      throw lastError;
    }
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) throw new Error("No response from Perplexity");
    return content;
  }
  throw lastError ?? new Error("Perplexity rate limit exceeded after retries");
}

function parseEnrichmentFromRaw(raw: string): CompanyEnrichment {
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  const isPublic =
    parsed.is_public === true || parsed.is_public === "true"
      ? true
      : parsed.is_public === false || parsed.is_public === "false"
        ? false
        : null;
  const yearFounded =
    typeof parsed.year_founded === "number" && Number.isInteger(parsed.year_founded)
      ? parsed.year_founded
      : typeof parsed.year_founded === "string"
        ? (() => {
            const n = parseInt(parsed.year_founded as string, 10);
            return Number.isInteger(n) ? n : null;
          })()
        : null;
  return {
    is_public: isPublic,
    year_founded: yearFounded,
    employee_count: typeof parsed.employee_count === "string" ? parsed.employee_count : null,
    industry: typeof parsed.industry === "string" ? parsed.industry : null,
    revenue: typeof parsed.revenue === "string" ? parsed.revenue : null,
    headquartered_country: typeof parsed.headquartered_country === "string" ? parsed.headquartered_country : null,
    root_domain: typeof parsed.root_domain === "string" ? parsed.root_domain : null,
  };
}

async function enrichOneCompany(row: RankedMergedRow): Promise<EnrichedRankedRow> {
  await sleep(PERPLEXITY_DELAY_BETWEEN_REQUESTS_MS);
  const prompt = PERPLEXITY_ENRICHMENT_PROMPT
    .replace("[Insert company name]", (row.company_name ?? "").trim() || "(unknown)")
    .replace("[Insert company website]", (row.company_website ?? "").trim() || "");
  const raw = await callPerplexity(prompt);
  let enrichment: CompanyEnrichment;
  try {
    const jsonStr = extractJsonObject(raw);
    enrichment = parseEnrichmentFromRaw(jsonStr);
  } catch {
    const bridgeRes = await openai.chat.completions.create({
      model: "gpt-4.1",
      messages: [
        { role: "system", content: BRIDGE_SYSTEM },
        { role: "user", content: `Extract the required fields from this text:\n\n${raw.slice(0, 4000)}` },
      ],
      temperature: 0,
      max_tokens: 512,
    });
    const bridgeContent = bridgeRes.choices[0]?.message?.content?.trim();
    if (!bridgeContent) {
      enrichment = {
        is_public: null,
        year_founded: null,
        employee_count: null,
        industry: null,
        revenue: null,
        headquartered_country: null,
        root_domain: null,
      };
    } else {
      try {
        const jsonStr = extractJsonObject(bridgeContent);
        enrichment = parseEnrichmentFromRaw(jsonStr);
      } catch {
        enrichment = {
          is_public: null,
          year_founded: null,
          employee_count: null,
          industry: null,
          revenue: null,
          headquartered_country: null,
          root_domain: null,
        };
      }
    }
  }
  return { ...row, ...enrichment };
}

/**
 * Run Perplexity enrichment for all companies with limited concurrency to avoid 429 rate limits.
 */
export async function runCompanyEnrichment(rows: RankedMergedRow[]): Promise<EnrichedRankedRow[]> {
  if (!rows.length) return [];
  const limit = pLimit(PERPLEXITY_CONCURRENCY);
  const results = await Promise.all(rows.map((row) => limit(() => enrichOneCompany(row))));
  return results;
}
