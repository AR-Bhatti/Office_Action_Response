import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation, useRoute } from "wouter";
import { ArrowLeft, ExternalLink, BarChart3, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { SuggestedPartnerProject, MergedCompany } from "@shared/schema";
import { ThemeToggle } from "@/components/theme-toggle";
import { useToast } from "@/hooks/use-toast";
import { useSuggestedPartnersMode } from "@/hooks/use-suggested-partners-mode";

function frequencyCounts(companies: MergedCompany[], maxLists: number): Record<number, number> {
  const counts: Record<number, number> = {};
  for (let i = 1; i <= maxLists; i++) counts[i] = 0;
  for (const c of companies) {
    const n = Math.min(maxLists, Math.max(1, c.lists_present));
    counts[n] = (counts[n] ?? 0) + 1;
  }
  return counts;
}

/** For Commercial Split: frequency by how many commercial applications (archetypes) each company appears in. */
function frequencyCountsByArchetypes(companies: MergedCompany[], numApplications: number): Record<number, number> {
  const counts: Record<number, number> = {};
  for (let i = 1; i <= numApplications; i++) counts[i] = 0;
  for (const c of companies) {
    const n = Math.min(numApplications, Math.max(0, c.commercial_archetypes?.length ?? 0));
    if (n >= 1) counts[n] = (counts[n] ?? 0) + 1;
  }
  return counts;
}

export default function SuggestedPartnersResultsBreakdownPage() {
  const [, setLocation] = useLocation();
  const [matchDefault, paramsDefault] = useRoute("/suggested-partners/:id/results/breakdown");
  const [matchJust, paramsJust] = useRoute("/suggested-partners-just-links/:id/results/breakdown");
  const [matchUpdated, paramsUpdated] = useRoute("/suggested-partners-updated-prompt/:id/results/breakdown");
  const [matchCommercial, paramsCommercial] = useRoute("/suggested-partners-commercial-split/:id/results/breakdown");
  const params = matchDefault ? paramsDefault : matchJust ? paramsJust : matchUpdated ? paramsUpdated : matchCommercial ? paramsCommercial : undefined;
  const projectId = params?.id ? parseInt(params.id, 10) : null;
  const { basePath, apiPrefix, title, isJustLinks, isCommercialSplit } = useSuggestedPartnersMode();
  const { toast } = useToast();
  const [comparisonPaste, setComparisonPaste] = useState("");
  const [comparisonName, setComparisonName] = useState("");

  const { data: project, isLoading, error } = useQuery<SuggestedPartnerProject>({
    queryKey: [apiPrefix, projectId],
    queryFn: async () => {
      const res = await apiRequest("GET", `${apiPrefix}/${projectId}`);
      if (!res.ok) throw new Error("Failed to load project");
      return res.json();
    },
    enabled: projectId != null && !isNaN(projectId),
  });

  const runComparison = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `${apiPrefix}/${projectId}/compare`, {
        pastedList: comparisonPaste,
        name: comparisonName.trim() || undefined,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.details ?? err?.error ?? "Comparison failed");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [apiPrefix, projectId] });
      queryClient.invalidateQueries({ queryKey: [apiPrefix, projectId, "comparisons"] });
      toast({ title: "Comparison complete", description: "View results in Comparison results." });
      setLocation(`${basePath}/${projectId}/compare`);
    },
    onError: (e: Error) => {
      toast({ title: "Comparison failed", description: e.message, variant: "destructive" });
    },
  });

  const outputs = project?.partnerSearchRunOutputs ?? [];
  const hasResults = Array.isArray(outputs) && outputs.length > 0;
  const merged = project?.mergedCompanies ?? [];
  const hasMerged = Array.isArray(merged) && merged.length > 0;

  useEffect(() => {
    if (project?.comparisonListPaste !== undefined) {
      setComparisonPaste(project.comparisonListPaste ?? "");
    }
  }, [project?.id, project?.comparisonListPaste]);

  const listCounts: number[] | null = (() => {
    const stored = project?.partnerSearchListCounts;
    if (Array.isArray(stored) && stored.length > 0) return stored;
    if (!hasResults || !outputs.length) return null;
    return outputs.map((text) => {
      const lines = text.split(/\n/).filter((line) => line.trim());
      const withUrl = lines.filter((line) => /https?:\/\//i.test(line) || /\.com\b|www\./i.test(line));
      return withUrl.length > 0 ? withUrl.length : Math.max(1, lines.length);
    });
  })();

  const applications = Array.isArray(project?.commercialApplications) ? project.commercialApplications : [];
  const numApplications = applications.length;

  const numLists = listCounts?.length ?? (hasMerged ? Math.max(1, ...merged.map((c) => c.lists_present)) : 5);
  const maxLists = Math.max(5, numLists);

  const perAppUniqueCounts: number[] | null =
    isCommercialSplit && hasMerged && numApplications > 0
      ? applications.map((app) => merged.filter((c) => c.commercial_archetypes?.includes(app.title)).length)
      : null;

  const freq = hasMerged
    ? isCommercialSplit && numApplications > 0
      ? frequencyCountsByArchetypes(merged, numApplications)
      : frequencyCounts(merged, maxLists)
    : null;
  const freqMaxN = isCommercialSplit && numApplications > 0 ? numApplications : maxLists;
  const maxFreq = freq ? Math.max(...Object.values(freq), 1) : 1;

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

  if (projectId == null || isNaN(projectId)) {
    return null;
  }

  if (error || (!isLoading && !project)) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Card className="p-8 text-center">
          <p className="text-destructive">Project not found.</p>
          <Button variant="outline" className="mt-4" onClick={() => setLocation(basePath)}>
            Back to {title}
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLocation(`${basePath}/${projectId}/results`)}
              className="flex-shrink-0"
              aria-label="Back to results"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <h1 className="text-xl font-bold">{project?.name ?? "Suggested Partner"} — Breakdown</h1>
              <p className="text-sm text-muted-foreground">
                Merged unique companies, frequency graph, and comparison list.
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6">
        {isLoading ? (
          <div className="text-center py-12 text-muted-foreground">Loading…</div>
        ) : !hasMerged ? (
          <Card className="p-8 text-center">
            <p className="text-muted-foreground mb-4">
              Run <strong>Continue</strong> on the results page first to merge the lists with GPT-4.1. Then the breakdown will appear here.
            </p>
            <Button variant="outline" onClick={() => setLocation(`${basePath}/${projectId}/results`)}>
              Back to results
            </Button>
          </Card>
        ) : (
          <div className="space-y-8">
            <Card className="p-6">
              <h2 className="text-lg font-semibold mb-4">Summary</h2>
              <ul className="grid gap-2 text-sm">
                <li>
                  <span className="font-medium">Number of unique companies:</span>{" "}
                  <span className="text-muted-foreground">{merged.length}</span>
                </li>
                {isCommercialSplit && perAppUniqueCounts && perAppUniqueCounts.length > 0 ? (
                  <li>
                    <span className="font-medium">Number of unique companies per commercial application:</span>{" "}
                    <span className="text-muted-foreground">
                      {perAppUniqueCounts.map((count, i) => `Application ${i + 1}: ${count}`).join(" · ")}
                    </span>
                  </li>
                ) : listCounts && listCounts.length > 0 ? (
                  <li>
                    <span className="font-medium">Number of companies in each list (length of each run):</span>{" "}
                    <span className="text-muted-foreground">
                      {listCounts.map((count, i) => `List ${i + 1}: ${count}`).join(" · ")}
                    </span>
                  </li>
                ) : null}
                <li>
                  <span className="font-medium">Frequency:</span>{" "}
                  <span className="text-muted-foreground">
                    {isCommercialSplit && numApplications > 0
                      ? `The graph below shows how many companies appear in 1 to ${numApplications} commercial application(s).`
                      : `The graph below shows how many companies appear in 1 to ${maxLists} of those lists.`}
                  </span>
                </li>
              </ul>
            </Card>

            {freq && (
              <Card className="p-6">
                <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                  <BarChart3 className="w-5 h-5" />
                  {isCommercialSplit && numApplications > 0
                    ? "Companies by frequency (how many commercial applications they appear in)"
                    : "Companies by frequency (how many lists they appear in)"}
                </h2>
                <div className="space-y-3">
                  {Array.from({ length: freqMaxN }, (_, i) => i + 1).map((n) => (
                    <div key={n} className="flex items-center gap-3">
                      <span className="w-24 text-sm font-medium">
                        {isCommercialSplit && numApplications > 0
                          ? `In ${n} application${n > 1 ? "s" : ""}`
                          : `In ${n} list${n > 1 ? "s" : ""}`}
                      </span>
                      <div className="flex-1 h-6 bg-muted rounded overflow-hidden">
                        <div
                          className="h-full bg-primary rounded transition-all"
                          style={{ width: `${((freq[n] ?? 0) / maxFreq) * 100}%`, minWidth: (freq[n] ?? 0) > 0 ? "2rem" : 0 }}
                        />
                      </div>
                      <span className="w-10 text-sm text-muted-foreground text-right">{freq[n] ?? 0}</span>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            <Card className="p-6 overflow-hidden">
              <h2 className="text-lg font-semibold mb-4">Merged companies</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left py-2 pr-4 font-medium">Company</th>
                      <th className="text-left py-2 pr-4 font-medium">Website</th>
                      <th className="text-left py-2 pr-4 font-medium w-24">
                        {isCommercialSplit ? "Archetypes" : "Lists"}
                      </th>
                      {isCommercialSplit && (
                        <th className="text-left py-2 pr-4 font-medium">Commercial archetype(s)</th>
                      )}
                      {!isJustLinks && <th className="text-left py-2 font-medium">Justification</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {merged.map((row, i) => (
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
                              {row.company_website.replace(/^https?:\/\//i, "").slice(0, 40)}
                              {row.company_website.length > 40 ? "…" : ""}
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-2 pr-4 text-muted-foreground">
                          {isCommercialSplit
                            ? (row.commercial_archetypes?.length ?? 0)
                            : row.lists_present}
                        </td>
                        {isCommercialSplit && (
                          <td className="py-2 pr-4 text-muted-foreground">
                            {archetypeTitlesToNumbers(row.commercial_archetypes)}
                          </td>
                        )}
                        {!isJustLinks && <td className="py-2 text-muted-foreground">{row.justification}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card className="p-6">
              <h2 className="text-lg font-semibold mb-2">List for comparison</h2>
              <p className="text-sm text-muted-foreground mb-4">
                Paste a list (company names, URLs, or mixed). GPT-4.1 will reformat it into the same columns as the merged list,
                add whether each is in the merged list, and show counts. Results appear on the Comparison results page.
              </p>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="comparison-name">Name (optional)</Label>
                  <Input
                    id="comparison-name"
                    placeholder="e.g. Q1 targets"
                    value={comparisonName}
                    onChange={(e) => setComparisonName(e.target.value)}
                    className="max-w-xs"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="comparison-list-paste">Pasted list</Label>
                  <Textarea
                    id="comparison-list-paste"
                    placeholder="Paste your list here (e.g. company names or URLs, one per line)..."
                    value={comparisonPaste}
                    onChange={(e) => setComparisonPaste(e.target.value)}
                    className="min-h-[120px] font-mono text-sm"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    onClick={() => runComparison.mutate()}
                    disabled={!comparisonPaste.trim() || runComparison.isPending}
                  >
                    {runComparison.isPending ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Running comparison…
                      </>
                    ) : (
                      "Run comparison"
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setLocation(`${basePath}/${projectId}/compare`)}
                  >
                    View all comparison results
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}
