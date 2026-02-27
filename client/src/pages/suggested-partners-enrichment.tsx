import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation, useRoute } from "wouter";
import { ArrowLeft, Download, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { SuggestedPartnerProject, SuggestedPartnerEnrichmentRun, EnrichedRankedRow } from "@shared/schema";
import { ThemeToggle } from "@/components/theme-toggle";
import { useToast } from "@/hooks/use-toast";
import { useSuggestedPartnersMode } from "@/hooks/use-suggested-partners-mode";

function escapeCsvCell(s: string | number | boolean | null | undefined): string {
  if (s == null || s === "") return "";
  const t = String(s);
  if (t.includes('"') || t.includes(",") || t.includes("\n")) return `"${t.replace(/"/g, '""')}"`;
  return t;
}

function archetypeTitlesToNumbers(
  applications: { title: string }[],
  archetypeTitles: string[] | undefined
): string {
  if (!archetypeTitles?.length) return "";
  const nums = archetypeTitles
    .map((title) => {
      const i = applications.findIndex((app) => app.title === title);
      return i >= 0 ? i + 1 : null;
    })
    .filter((n): n is number => n != null)
    .sort((a, b) => a - b);
  return nums.join(", ");
}

function downloadEnrichmentCsv(
  rows: EnrichedRankedRow[],
  filename: string,
  applications: { title: string }[] = []
) {
  const headers = [
    "Company",
    "Website",
    "Applications",
    "Commercial application(s)",
    "Justification A",
    "Justification B",
    "Justification C",
    "Metric A",
    "Metric B",
    "Metric C",
    "Sum",
    "Is public",
    "Year founded",
    "Employee count",
    "Industry",
    "Revenue",
    "Headquartered country",
    "Root domain",
  ];
  const lines = [
    headers.join(","),
    ...rows.map((r) => {
      const sum = r.metric_a + r.metric_b + r.metric_c;
      return [
        escapeCsvCell(r.company_name),
        escapeCsvCell(r.company_website),
        r.commercial_archetypes?.length ?? "",
        escapeCsvCell(archetypeTitlesToNumbers(applications, r.commercial_archetypes)),
        escapeCsvCell(r.justification_a ?? ""),
        escapeCsvCell(r.justification_b ?? ""),
        escapeCsvCell(r.justification_c ?? ""),
        r.metric_a,
        r.metric_b,
        r.metric_c,
        sum,
        escapeCsvCell(r.is_public != null ? (r.is_public ? "true" : "false") : ""),
        escapeCsvCell(r.year_founded ?? ""),
        escapeCsvCell(r.employee_count ?? ""),
        escapeCsvCell(r.industry ?? ""),
        escapeCsvCell(r.revenue ?? ""),
        escapeCsvCell(r.headquartered_country ?? ""),
        escapeCsvCell(r.root_domain ?? ""),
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

export default function SuggestedPartnersEnrichmentPage() {
  const [, setLocation] = useLocation();
  const [match, params] = useRoute("/suggested-partners-commercial-split/:id/rankings/:runId/enrichment");
  const projectId = params?.id != null ? parseInt(params.id, 10) : null;
  const runId = params?.runId != null ? parseInt(params.runId, 10) : null;
  const { basePath, apiPrefix } = useSuggestedPartnersMode();
  const { toast } = useToast();

  const { data: project } = useQuery<SuggestedPartnerProject>({
    queryKey: [apiPrefix, projectId],
    queryFn: async () => {
      const res = await apiRequest("GET", `${apiPrefix}/${projectId}`);
      if (!res.ok) throw new Error("Failed to load project");
      return res.json();
    },
    enabled: projectId != null && !isNaN(projectId),
  });
  const applications = Array.isArray(project?.commercialApplications) ? project.commercialApplications : [];

  const { data: enrichmentRun, isLoading, error, refetch } = useQuery<SuggestedPartnerEnrichmentRun | null>({
    queryKey: [apiPrefix, projectId, "rankings", runId, "enrichment"],
    queryFn: async () => {
      const url = `${apiPrefix}/${projectId}/rankings/${runId}/enrichment`;
      const res = await fetch(url, { method: "GET", credentials: "include" });
      if (res.status === 404) return null;
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || "Failed to load enrichment");
      }
      return res.json();
    },
    enabled: projectId != null && !isNaN(projectId) && runId != null && !isNaN(runId),
  });

  const runEnrichment = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `${apiPrefix}/${projectId}/rankings/${runId}/enrichment`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.details ?? err?.error ?? "Enrichment failed");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [apiPrefix, projectId, "rankings", runId, "enrichment"] });
      toast({ title: "Enrichment complete", description: "Company data has been enriched via Perplexity." });
      refetch();
    },
    onError: (e: Error) => {
      toast({ title: "Enrichment failed", description: e.message, variant: "destructive" });
    },
  });

  if (projectId == null || isNaN(projectId) || runId == null || isNaN(runId)) return null;

  const rows = enrichmentRun?.enrichedRows ?? [];
  const hasData = rows.length > 0;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLocation(`${basePath}/${projectId}/rankings/${runId}`)}
              aria-label="Back to rankings"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <h1 className="text-xl font-bold">Enriched company data</h1>
              <p className="text-sm text-muted-foreground">
                Perplexity-enriched fields for the scored merged list. Download as CSV (blanks for missing values).
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {hasData && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => downloadEnrichmentCsv(rows, `enriched-${runId}.csv`, applications)}
              >
                <Download className="w-4 h-4 mr-2" />
                Download CSV
              </Button>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6">
        {isLoading ? (
          <div className="text-center py-12 text-muted-foreground">Loading…</div>
        ) : error ? (
          <Card className="p-8 text-center">
            <p className="text-destructive mb-4">Failed to load enrichment data.</p>
            <Button variant="outline" onClick={() => setLocation(`${basePath}/${projectId}/rankings/${runId}`)}>
              Back to rankings
            </Button>
          </Card>
        ) : !hasData ? (
          <Card className="p-8 text-center">
            <p className="text-muted-foreground mb-4">
              No enrichment run yet. Run Perplexity enrichment on the merged list (runs in parallel for all companies).
            </p>
            <Button
              onClick={() => runEnrichment.mutate()}
              disabled={runEnrichment.isPending}
            >
              {runEnrichment.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Running enrichment…
                </>
              ) : (
                "Run enrichment"
              )}
            </Button>
            <Button variant="outline" className="ml-3" onClick={() => setLocation(`${basePath}/${projectId}/rankings/${runId}`)}>
              Back to rankings
            </Button>
          </Card>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => runEnrichment.mutate()}
                disabled={runEnrichment.isPending}
              >
                {runEnrichment.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Re-running…
                  </>
                ) : (
                  "Re-run enrichment"
                )}
              </Button>
            </div>
            <Card className="p-6 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2 pr-4 font-medium">Company</th>
                      <th className="text-left py-2 pr-4 font-medium">Website</th>
                      <th className="text-left py-2 pr-4 font-medium w-20">Applications</th>
                      <th className="text-left py-2 pr-4 font-medium w-24">Commercial app(s)</th>
                      <th className="text-right py-2 pr-2 font-medium w-16">A</th>
                      <th className="text-right py-2 pr-2 font-medium w-16">B</th>
                      <th className="text-right py-2 pr-2 font-medium w-16">C</th>
                      <th className="text-right py-2 font-medium w-12">Sum</th>
                      <th className="text-left py-2 pr-4 font-medium w-20">Is public</th>
                      <th className="text-left py-2 pr-4 font-medium w-24">Year founded</th>
                      <th className="text-left py-2 pr-4 font-medium">Employee count</th>
                      <th className="text-left py-2 pr-4 font-medium">Industry</th>
                      <th className="text-left py-2 pr-4 font-medium">Revenue</th>
                      <th className="text-left py-2 pr-4 font-medium">Headquarters</th>
                      <th className="text-left py-2 pr-4 font-medium">Root domain</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, i) => (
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
                              {row.company_website.replace(/^https?:\/\//i, "").slice(0, 30)}
                              {row.company_website.length > 30 ? "…" : ""}
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-2 pr-4">{row.commercial_archetypes?.length ?? 0}</td>
                        <td className="py-2 pr-4 text-muted-foreground">{archetypeTitlesToNumbers(applications, row.commercial_archetypes) || "—"}</td>
                        <td className="py-2 pr-2 text-right">{row.metric_a}</td>
                        <td className="py-2 pr-2 text-right">{row.metric_b}</td>
                        <td className="py-2 pr-2 text-right">{row.metric_c}</td>
                        <td className="py-2 text-right font-medium">{row.metric_a + row.metric_b + row.metric_c}</td>
                        <td className="py-2 pr-4 text-muted-foreground">{row.is_public != null ? (row.is_public ? "Yes" : "No") : ""}</td>
                        <td className="py-2 pr-4 text-muted-foreground">{row.year_founded ?? ""}</td>
                        <td className="py-2 pr-4 text-muted-foreground">{row.employee_count ?? ""}</td>
                        <td className="py-2 pr-4 text-muted-foreground">{row.industry ?? ""}</td>
                        <td className="py-2 pr-4 text-muted-foreground">{row.revenue ?? ""}</td>
                        <td className="py-2 pr-4 text-muted-foreground">{row.headquartered_country ?? ""}</td>
                        <td className="py-2 pr-4 text-muted-foreground">{row.root_domain ?? ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}
