import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useRoute } from "wouter";
import { ArrowLeft, Download, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiRequest } from "@/lib/queryClient";
import type { SuggestedPartnerProject, SuggestedPartnerRankingRun, RankedMergedRow, RankedPastedRow } from "@shared/schema";
import type { SuggestedPartnerComparison } from "@shared/schema";
import { ThemeToggle } from "@/components/theme-toggle";
import { useSuggestedPartnersMode } from "@/hooks/use-suggested-partners-mode";

/** "merged" = current run's merged list; "pasted-{runId}" = that run's pasted list */
type ListKey = string;

function escapeCsvCell(s: string): string {
  const t = String(s);
  if (t.includes('"') || t.includes(",") || t.includes("\n")) return `"${t.replace(/"/g, '""')}"`;
  return t;
}

function getMergedJustifications(r: RankedMergedRow) {
  return {
    a: r.justification_a ?? r.justification ?? "",
    b: r.justification_b ?? "",
    c: r.justification_c ?? "",
  };
}
function getPastedJustifications(r: RankedPastedRow) {
  return {
    a: r.justification_a ?? r.justification ?? "",
    b: r.justification_b ?? "",
    c: r.justification_c ?? "",
  };
}

function downloadCsvMerged(
  rows: RankedMergedRow[],
  filename: string,
  options?: { applications?: { title: string }[] }
) {
  const hasArchetypes = rows.some((r) => r.commercial_archetypes?.length);
  const applications = options?.applications ?? [];
  const archetypesToNumbers = (titles: string[] | undefined): string => {
    if (!titles?.length) return "";
    const nums = titles
      .map((title) => {
        const i = applications.findIndex((app) => app.title === title);
        return i >= 0 ? i + 1 : null;
      })
      .filter((n): n is number => n != null)
      .sort((a, b) => a - b);
    return nums.join(", ");
  };
  const headers = [
    "Company",
    "Website",
    hasArchetypes ? "Applications" : "Lists present",
    ...(hasArchetypes ? ["Commercial application(s)"] : []),
    "Justification A (Need)",
    "Justification B (Behavior)",
    "Justification C (Ability)",
    "Metric A",
    "Metric B",
    "Metric C",
    "Sum",
  ];
  const lines = [
    headers.join(","),
    ...rows.map((r) => {
      const j = getMergedJustifications(r);
      return [
        escapeCsvCell(r.company_name),
        escapeCsvCell(r.company_website),
        hasArchetypes ? (r.commercial_archetypes?.length ?? 0) : r.lists_present,
        ...(hasArchetypes ? [escapeCsvCell(archetypesToNumbers(r.commercial_archetypes))] : []),
        escapeCsvCell(j.a),
        escapeCsvCell(j.b),
        escapeCsvCell(j.c),
        r.metric_a,
        r.metric_b,
        r.metric_c,
        r.metric_a + r.metric_b + r.metric_c,
      ].join(",");
    }),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

function downloadCsvPasted(rows: RankedPastedRow[], filename: string) {
  const headers = ["Company", "Website", "Justification A (Need)", "Justification B (Behavior)", "Justification C (Ability)", "In merged list", "Metric A", "Metric B", "Metric C", "Sum"];
  const lines = [
    headers.join(","),
    ...rows.map((r) => {
      const j = getPastedJustifications(r);
      return [
        escapeCsvCell(r.company_name),
        escapeCsvCell(r.company_website),
        escapeCsvCell(j.a),
        escapeCsvCell(j.b),
        escapeCsvCell(j.c),
        r.in_merged_list ? "Yes" : "No",
        r.metric_a,
        r.metric_b,
        r.metric_c,
        r.metric_a + r.metric_b + r.metric_c,
      ].join(",");
    }),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function SuggestedPartnersRankingsPage() {
  const [, setLocation] = useLocation();
  const [matchWithRunDefault, paramsWithRunDefault] = useRoute("/suggested-partners/:id/rankings/:runId");
  const [matchNoRunDefault, paramsNoRunDefault] = useRoute("/suggested-partners/:id/rankings");
  const [matchWithRunJust, paramsWithRunJust] = useRoute("/suggested-partners-just-links/:id/rankings/:runId");
  const [matchNoRunJust, paramsNoRunJust] = useRoute("/suggested-partners-just-links/:id/rankings");
  const [matchWithRunUpdated, paramsWithRunUpdated] = useRoute("/suggested-partners-updated-prompt/:id/rankings/:runId");
  const [matchNoRunUpdated, paramsNoRunUpdated] = useRoute("/suggested-partners-updated-prompt/:id/rankings");
  const [matchWithRunCommercial, paramsWithRunCommercial] = useRoute("/suggested-partners-commercial-split/:id/rankings/:runId");
  const [matchNoRunCommercial, paramsNoRunCommercial] = useRoute("/suggested-partners-commercial-split/:id/rankings");
  const matchWithRun = matchWithRunDefault || matchWithRunJust || matchWithRunUpdated || matchWithRunCommercial;
  const matchNoRun = matchNoRunDefault || matchNoRunJust || matchNoRunUpdated || matchNoRunCommercial;
  const paramsWithRun =
    matchWithRunDefault ? paramsWithRunDefault
    : matchWithRunJust ? paramsWithRunJust
    : matchWithRunUpdated ? paramsWithRunUpdated
    : paramsWithRunCommercial;
  const paramsNoRun =
    matchNoRunDefault ? paramsNoRunDefault
    : matchNoRunJust ? paramsNoRunJust
    : matchNoRunUpdated ? paramsNoRunUpdated
    : paramsNoRunCommercial;
  const params = matchWithRun ? paramsWithRun : paramsNoRun;
  const projectId = params?.id ? parseInt(params.id, 10) : null;
  const runIdParam =
    matchWithRun && paramsWithRun?.runId != null && paramsWithRun.runId !== ""
      ? parseInt(paramsWithRun.runId, 10)
      : null;
  const { basePath, apiPrefix, isUpdatedPrompt, isCommercialSplit } = useSuggestedPartnersMode();
  const [listKey, setListKey] = useState<ListKey>("merged");

  const { data: runs = [] } = useQuery<SuggestedPartnerRankingRun[]>({
    queryKey: [apiPrefix, projectId, "rankings"],
    queryFn: async () => {
      const res = await apiRequest("GET", `${apiPrefix}/${projectId}/rankings`);
      if (!res.ok) throw new Error("Failed to load rankings");
      return res.json();
    },
    enabled: projectId != null && !isNaN(projectId),
  });

  const { data: project } = useQuery<SuggestedPartnerProject>({
    queryKey: [apiPrefix, projectId],
    queryFn: async () => {
      const res = await apiRequest("GET", `${apiPrefix}/${projectId}`);
      if (!res.ok) throw new Error("Failed to load project");
      return res.json();
    },
    enabled: projectId != null && !isNaN(projectId) && isCommercialSplit,
  });

  const { data: comparisons = [] } = useQuery<SuggestedPartnerComparison[]>({
    queryKey: [apiPrefix, projectId, "comparisons"],
    queryFn: async () => {
      const res = await apiRequest("GET", `${apiPrefix}/${projectId}/comparisons`);
      if (!res.ok) throw new Error("Failed to load comparisons");
      return res.json();
    },
    enabled: projectId != null && !isNaN(projectId) && runs.length > 0,
  });

  const applications = Array.isArray(project?.commercialApplications) ? project.commercialApplications : [];
  function archetypeTitlesToNumbers(archetypeTitles: string[] | undefined): string {
    if (!archetypeTitles?.length) return "—";
    const nums = archetypeTitles
      .map((title) => {
        const i = applications.findIndex((app) => app.title === title);
        return i >= 0 ? i + 1 : null;
      })
      .filter((n): n is number => n != null)
      .sort((a, b) => a - b);
    return nums.length ? nums.join(", ") : "—";
  }

  const currentRunId = useMemo(() => {
    if (runIdParam != null && !isNaN(runIdParam) && runs.some((r) => r.id === runIdParam)) return runIdParam;
    const first = runs[0];
    return first?.id ?? null;
  }, [runIdParam, runs]);

  const currentRun = useMemo(
    () => (currentRunId != null ? runs.find((r) => r.id === currentRunId) ?? null : null),
    [currentRunId, runs]
  );

  const comparisonIdToName = useMemo(() => {
    const m: Record<number, string> = {};
    for (const c of comparisons) {
      m[c.id] = c.name ?? "Unnamed comparison";
    }
    return m;
  }, [comparisons]);

  const runLabel = (r: SuggestedPartnerRankingRun) => {
    if (r.suggestedPartnerComparisonId == null) return "Scored merged list";
    return comparisonIdToName[r.suggestedPartnerComparisonId] ?? `Run ${r.id}`;
  };

  if (projectId == null || isNaN(projectId)) return null;

  if (runs.length === 0) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Card className="p-8 text-center">
          <p className="text-muted-foreground">
            {isUpdatedPrompt
              ? "No ranking runs yet. Run metric scoring on the merged list from the Comparison results page."
              : "No ranking runs yet. Run \"Continue\" from a comparison to score and rank the merged and pasted lists."}
          </p>
          <Button variant="outline" className="mt-4" onClick={() => setLocation(`${basePath}/${projectId}/compare`)}>
            Back to comparisons
          </Button>
        </Card>
      </div>
    );
  }

  if (!currentRun || (!currentRun.mergedRanked?.length && !currentRun.pastedRanked?.length)) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Card className="p-8 text-center">
          <p className="text-muted-foreground">No ranked data for this run.</p>
          <Button variant="outline" className="mt-4" onClick={() => setLocation(`${basePath}/${projectId}/compare`)}>
            Back to comparisons
          </Button>
        </Card>
      </div>
    );
  }

  const { mergedRows, pastedRows, rows, isPasted } = (() => {
    if (listKey === "merged") {
      const merged = currentRun!.mergedRanked ?? [];
      return { mergedRows: merged, pastedRows: currentRun!.pastedRanked ?? [], rows: merged, isPasted: false };
    }
    const match = listKey.startsWith("pasted-") ? listKey.slice(7) : "";
    const runId = parseInt(match, 10);
    const run = !isNaN(runId) ? runs.find((r) => r.id === runId) : null;
    const pasted = run?.pastedRanked ?? [];
    return {
      mergedRows: currentRun!.mergedRanked ?? [],
      pastedRows: pasted,
      rows: pasted,
      isPasted: true,
    };
  })();
  const sum = (row: { metric_a: number; metric_b: number; metric_c: number }) => row.metric_a + row.metric_b + row.metric_c;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLocation(`${basePath}/${projectId}/compare`)}
              aria-label="Back to comparisons"
            >
              <ArrowLeft className="w-4 h-4" />
            </Button>
            <div>
              <h1 className="text-xl font-bold">Ranked Lists</h1>
              <p className="text-sm text-muted-foreground">Ordered by sum of metrics (A + B + C).</p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Select
            value={currentRunId != null ? String(currentRunId) : ""}
            onValueChange={(v) => {
              const id = parseInt(v, 10);
              if (!isNaN(id)) setLocation(`${basePath}/${projectId}/rankings/${id}`);
            }}
          >
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Select run" />
            </SelectTrigger>
            <SelectContent>
              {runs.map((r) => (
                <SelectItem key={r.id} value={String(r.id)}>
                  {runLabel(r)} · {new Date(r.createdAt).toLocaleDateString()}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={listKey} onValueChange={(v) => setListKey(v)}>
            <SelectTrigger className="w-[280px]">
              <SelectValue placeholder="Select list" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="merged">Merged list</SelectItem>
              {runs.filter((r) => r.suggestedPartnerComparisonId != null).map((r) => (
                <SelectItem key={r.id} value={`pasted-${r.id}`}>
                  Pasted: {comparisonIdToName[r.suggestedPartnerComparisonId!] ?? `Run ${r.id}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const base = isPasted ? "pasted-ranked" : "merged-ranked";
              const runId = isPasted && listKey.startsWith("pasted-") ? listKey.slice(7) : currentRunId;
              const name = `${base}-${runId}.csv`;
              if (isPasted) downloadCsvPasted(rows, name);
              else downloadCsvMerged(rows, name, isCommercialSplit ? { applications } : undefined);
            }}
          >
            <Download className="w-4 h-4 mr-2" />
            Download CSV
          </Button>
          {isCommercialSplit && !isPasted && currentRunId != null && (
            <Button
              variant="default"
              size="sm"
              onClick={() => setLocation(`${basePath}/${projectId}/rankings/${currentRunId}/enrichment`)}
            >
              Run enrichment
            </Button>
          )}
        </div>

        <Card className="p-6 overflow-hidden">
          <div className="overflow-x-auto">
            {!isPasted ? (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-2 pr-4 font-medium">Company</th>
                    <th className="text-left py-2 pr-4 font-medium">Website</th>
                    <th className="text-left py-2 pr-4 font-medium w-24">
                      {isCommercialSplit ? "Applications" : "Lists"}
                    </th>
                    {isCommercialSplit && (
                      <th className="text-left py-2 pr-4 font-medium">Commercial application(s)</th>
                    )}
                    <th className="text-left py-2 pr-4 font-medium max-w-[200px]">Justification A (Need)</th>
                    <th className="text-left py-2 pr-4 font-medium max-w-[200px]">Justification B (Behavior)</th>
                    <th className="text-left py-2 pr-4 font-medium max-w-[200px]">Justification C (Ability)</th>
                    <th className="text-right py-2 pr-2 font-medium w-20">A</th>
                    <th className="text-right py-2 pr-2 font-medium w-20">B</th>
                    <th className="text-right py-2 pr-2 font-medium w-20">C</th>
                    <th className="text-right py-2 font-medium w-14">Sum</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => {
                    const j = getMergedJustifications(row);
                    const mergedRow = row as RankedMergedRow;
                    return (
                      <tr key={i} className="border-b last:border-0">
                        <td className="py-2 pr-4 font-medium">{row.company_name}</td>
                        <td className="py-2 pr-4">
                          {row.company_website ? (
                            <a
                              href={row.company_website.startsWith("http") ? row.company_website : `https://${row.company_website}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:underline inline-flex items-center gap-1"
                            >
                              {row.company_website.replace(/^https?:\/\//i, "").slice(0, 36)}
                              {row.company_website.length > 36 ? "…" : ""}
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-2 pr-4">
                          {isCommercialSplit
                            ? (mergedRow.commercial_archetypes?.length ?? 0)
                            : row.lists_present}
                        </td>
                        {isCommercialSplit && (
                          <td className="py-2 pr-4 text-muted-foreground">
                            {archetypeTitlesToNumbers(mergedRow.commercial_archetypes)}
                          </td>
                        )}
                        <td className="py-2 pr-4 text-muted-foreground max-w-[200px] align-top">{j.a}</td>
                        <td className="py-2 pr-4 text-muted-foreground max-w-[200px] align-top">{j.b}</td>
                        <td className="py-2 pr-4 text-muted-foreground max-w-[200px] align-top">{j.c}</td>
                        <td className="py-2 pr-2 text-right">{row.metric_a}</td>
                        <td className="py-2 pr-2 text-right">{row.metric_b}</td>
                        <td className="py-2 pr-2 text-right">{row.metric_c}</td>
                        <td className="py-2 text-right font-medium">{sum(row)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-left py-2 pr-4 font-medium">Company</th>
                    <th className="text-left py-2 pr-4 font-medium">Website</th>
                    <th className="text-left py-2 pr-4 font-medium max-w-[200px]">Justification A (Need)</th>
                    <th className="text-left py-2 pr-4 font-medium max-w-[200px]">Justification B (Behavior)</th>
                    <th className="text-left py-2 pr-4 font-medium max-w-[200px]">Justification C (Ability)</th>
                    <th className="text-left py-2 pr-4 font-medium w-28">In merged list</th>
                    <th className="text-right py-2 pr-2 font-medium w-20">A</th>
                    <th className="text-right py-2 pr-2 font-medium w-20">B</th>
                    <th className="text-right py-2 pr-2 font-medium w-20">C</th>
                    <th className="text-right py-2 font-medium w-14">Sum</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => {
                    const j = getPastedJustifications(row);
                    return (
                      <tr key={i} className="border-b last:border-0">
                        <td className="py-2 pr-4 font-medium">{row.company_name}</td>
                        <td className="py-2 pr-4">
                          {row.company_website ? (
                            <a
                              href={row.company_website.startsWith("http") ? row.company_website : `https://${row.company_website}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:underline inline-flex items-center gap-1"
                            >
                              {row.company_website.replace(/^https?:\/\//i, "").slice(0, 36)}
                              {row.company_website.length > 36 ? "…" : ""}
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-2 pr-4 text-muted-foreground max-w-[200px] align-top">{j.a}</td>
                        <td className="py-2 pr-4 text-muted-foreground max-w-[200px] align-top">{j.b}</td>
                        <td className="py-2 pr-4 text-muted-foreground max-w-[200px] align-top">{j.c}</td>
                        <td className="py-2 pr-4">{row.in_merged_list ? "Yes" : "No"}</td>
                        <td className="py-2 pr-2 text-right">{row.metric_a}</td>
                        <td className="py-2 pr-2 text-right">{row.metric_b}</td>
                        <td className="py-2 pr-2 text-right">{row.metric_c}</td>
                        <td className="py-2 text-right font-medium">{sum(row)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </Card>
      </main>
    </div>
  );
}
