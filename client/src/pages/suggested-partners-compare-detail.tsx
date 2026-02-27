import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation, useRoute } from "wouter";
import { ArrowLeft, ExternalLink, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { SuggestedPartnerComparison, SuggestedPartnerRankingRun } from "@shared/schema";
import { ThemeToggle } from "@/components/theme-toggle";
import { useToast } from "@/hooks/use-toast";
import { useSuggestedPartnersMode } from "@/hooks/use-suggested-partners-mode";

export default function SuggestedPartnersCompareDetailPage() {
  const [, setLocation] = useLocation();
  const [matchDefault, paramsDefault] = useRoute("/suggested-partners/:id/compare/:comparisonId");
  const [matchJust, paramsJust] = useRoute("/suggested-partners-just-links/:id/compare/:comparisonId");
  const [matchUpdated, paramsUpdated] = useRoute("/suggested-partners-updated-prompt/:id/compare/:comparisonId");
  const params = matchDefault ? paramsDefault : matchJust ? paramsJust : paramsUpdated;
  const projectId = params?.id ? parseInt(params.id, 10) : null;
  const comparisonId = params?.comparisonId ? parseInt(params.comparisonId, 10) : null;
  const { basePath, apiPrefix, title, isJustLinks } = useSuggestedPartnersMode();
  const { toast } = useToast();
  const [editingName, setEditingName] = useState(false);
  const [nameValue, setNameValue] = useState("");

  const { data: comparison, isLoading, error } = useQuery<SuggestedPartnerComparison>({
    queryKey: [apiPrefix, projectId, "comparisons", comparisonId],
    queryFn: async () => {
      const res = await apiRequest("GET", `${apiPrefix}/${projectId}/comparisons/${comparisonId}`);
      if (!res.ok) throw new Error("Failed to load comparison");
      return res.json();
    },
    enabled: projectId != null && comparisonId != null && !isNaN(projectId) && !isNaN(comparisonId),
  });

  const updateName = useMutation({
    mutationFn: async (name: string | null) => {
      const res = await apiRequest("PATCH", `${apiPrefix}/${projectId}/comparisons/${comparisonId}`, { name });
      if (!res.ok) throw new Error("Failed to update");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [apiPrefix, projectId, "comparisons"] });
      queryClient.invalidateQueries({ queryKey: [apiPrefix, projectId, "comparisons", comparisonId] });
      setEditingName(false);
    },
    onError: () => toast({ title: "Failed to update name", variant: "destructive" }),
  });

  const runRanking = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `${apiPrefix}/${projectId}/rankings`, { comparisonId });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.details ?? err.error ?? "Failed to run ranking");
      }
      return res.json() as Promise<SuggestedPartnerRankingRun>;
    },
    onSuccess: (run) => {
      queryClient.invalidateQueries({ queryKey: [apiPrefix, projectId, "rankings"] });
      setLocation(`${basePath}/${projectId}/rankings/${run.id}`);
      toast({ title: "Ranking complete" });
    },
    onError: (e) => toast({ title: e instanceof Error ? e.message : "Failed to run ranking", variant: "destructive" }),
  });

  if (projectId == null || comparisonId == null || isNaN(projectId) || isNaN(comparisonId)) return null;

  if (error) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Card className="p-8 text-center">
          <p className="text-destructive">Comparison not found.</p>
          <Button variant="outline" className="mt-4" onClick={() => setLocation(`${basePath}/${projectId}/compare`)}>
            Back to comparisons
          </Button>
        </Card>
      </div>
    );
  }

  if (isLoading && !comparison) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Card className="p-8 text-center text-muted-foreground">Loading…</Card>
      </div>
    );
  }

  const result = comparison?.result;
  if (!comparison || result == null || !Array.isArray(result.rows)) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Card className="p-8 text-center">
          <p className="text-destructive">Comparison not found.</p>
          <Button variant="outline" className="mt-4" onClick={() => setLocation(`${basePath}/${projectId}/compare`)}>
            Back to comparisons
          </Button>
        </Card>
      </div>
    );
  }

  const r = result;
  const name = comparison.name ?? "Unnamed comparison";

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-6 py-4 flex flex-wrap items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setLocation(`${basePath}/${projectId}/compare`)}
            aria-label="Back to comparisons"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="min-w-0 flex-1">
            {editingName ? (
              <div className="flex items-center gap-2">
                <Input
                  value={nameValue}
                  onChange={(e) => setNameValue(e.target.value)}
                  onBlur={() => updateName.mutate(nameValue.trim() || null)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") updateName.mutate(nameValue.trim() || null);
                    if (e.key === "Escape") setEditingName(false);
                  }}
                  className="max-w-xs"
                  autoFocus
                />
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold truncate">{name}</h1>
                <Button size="icon" variant="ghost" className="h-8 w-8 flex-shrink-0" onClick={() => { setEditingName(true); setNameValue(name); }}>
                  <Pencil className="w-4 h-4" />
                </Button>
              </div>
            )}
            <p className="text-sm text-muted-foreground">
              {r.total_in_pasted} in pasted list · {r.in_merged_count} in merged list · {r.not_in_merged_count} not in merged
            </p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <Button
              variant="default"
              onClick={() => runRanking.mutate()}
              disabled={runRanking.isPending}
            >
              {runRanking.isPending ? "Running…" : "Continue"}
            </Button>
            <Button
              variant="outline"
              onClick={() => setLocation(`${basePath}/${projectId}/rankings`)}
            >
              See Ranked Lists
            </Button>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6">
        <Card className="p-6 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2 pr-4 font-medium">Company</th>
                  <th className="text-left py-2 pr-4 font-medium">Website</th>
                  <th className="text-left py-2 pr-4 font-medium w-28">In merged list</th>
                  {!isJustLinks && <th className="text-left py-2 font-medium">Justification</th>}
                </tr>
              </thead>
              <tbody>
                {r.rows.map((row, i) => (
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
                    <td className="py-2 pr-4">{row.in_merged_list ? "Yes" : "No"}</td>
                    {!isJustLinks && <td className="py-2 text-muted-foreground">{row.justification}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </main>
    </div>
  );
}
