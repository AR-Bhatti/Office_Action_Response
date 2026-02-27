import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation, useRoute } from "wouter";
import { ArrowLeft, ChevronRight, Trash2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { SuggestedPartnerProject, SuggestedPartnerComparison, SuggestedPartnerRankingRun } from "@shared/schema";
import { ThemeToggle } from "@/components/theme-toggle";
import { useToast } from "@/hooks/use-toast";
import { useSuggestedPartnersMode } from "@/hooks/use-suggested-partners-mode";
import { BarChart3, Loader2 } from "lucide-react";

function formatDate(date: Date | string): string {
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function SuggestedPartnersComparePage() {
  const [, setLocation] = useLocation();
  const [matchDefault, paramsDefault] = useRoute("/suggested-partners/:id/compare");
  const [matchJust, paramsJust] = useRoute("/suggested-partners-just-links/:id/compare");
  const [matchUpdated, paramsUpdated] = useRoute("/suggested-partners-updated-prompt/:id/compare");
  const [matchCommercial, paramsCommercial] = useRoute("/suggested-partners-commercial-split/:id/compare");
  const params = matchDefault ? paramsDefault : matchJust ? paramsJust : matchUpdated ? paramsUpdated : matchCommercial ? paramsCommercial : undefined;
  const projectId = params?.id ? parseInt(params.id, 10) : null;
  const { basePath, apiPrefix, title, isUpdatedPrompt } = useSuggestedPartnersMode();
  const { toast } = useToast();
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");

  const { data: project } = useQuery<SuggestedPartnerProject>({
    queryKey: [apiPrefix, projectId],
    queryFn: async () => {
      const res = await apiRequest("GET", `${apiPrefix}/${projectId}`);
      if (!res.ok) throw new Error("Failed to load project");
      return res.json();
    },
    enabled: projectId != null && !isNaN(projectId),
  });

  const { data: comparisons = [], isLoading } = useQuery<SuggestedPartnerComparison[]>({
    queryKey: [apiPrefix, projectId, "comparisons"],
    queryFn: async () => {
      const res = await apiRequest("GET", `${apiPrefix}/${projectId}/comparisons`);
      if (!res.ok) throw new Error("Failed to load comparisons");
      return res.json();
    },
    enabled: projectId != null && !isNaN(projectId),
  });

  const { data: runs = [] } = useQuery<SuggestedPartnerRankingRun[]>({
    queryKey: [apiPrefix, projectId, "rankings"],
    queryFn: async () => {
      const res = await apiRequest("GET", `${apiPrefix}/${projectId}/rankings`);
      if (!res.ok) throw new Error("Failed to load rankings");
      return res.json();
    },
    enabled: projectId != null && !isNaN(projectId) && isUpdatedPrompt,
  });

  const mergedOnlyRun = runs.find((r) => r.suggestedPartnerComparisonId == null) ?? null;

  const runMergedOnlyRanking = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `${apiPrefix}/${projectId}/rankings-merged-only`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.details ?? err?.error ?? "Failed to run scoring");
      }
      return res.json();
    },
    onSuccess: (run: SuggestedPartnerRankingRun) => {
      queryClient.invalidateQueries({ queryKey: [apiPrefix, projectId, "rankings"] });
      toast({ title: "Metric scoring complete", description: "View the scored merged list below." });
      setLocation(`${basePath}/${projectId}/rankings/${run.id}`);
    },
    onError: (e: Error) => {
      toast({ title: "Scoring failed", description: e.message, variant: "destructive" });
    },
  });

  const updateName = useMutation({
    mutationFn: async ({ id, name }: { id: number; name: string | null }) => {
      const res = await apiRequest("PATCH", `${apiPrefix}/${projectId}/comparisons/${id}`, { name });
      if (!res.ok) throw new Error("Failed to update");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [apiPrefix, projectId, "comparisons"] });
      setEditingId(null);
    },
    onError: () => toast({ title: "Failed to update name", variant: "destructive" }),
  });

  const deleteComparison = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("DELETE", `${apiPrefix}/${projectId}/comparisons/${id}`);
      if (!res.ok) throw new Error("Failed to delete");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [apiPrefix, projectId, "comparisons"] });
      setDeleteId(null);
      toast({ title: "Comparison deleted" });
    },
    onError: () => toast({ title: "Failed to delete", variant: "destructive" }),
  });

  const startEditing = (c: SuggestedPartnerComparison) => {
    setEditingId(c.id);
    setEditingName(c.name ?? "");
  };

  const saveName = (id: number) => {
    updateName.mutate({ id, name: editingName.trim() || null });
  };

  if (projectId == null || isNaN(projectId)) return null;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLocation(`${basePath}/${projectId}/results/breakdown`)}
              aria-label="Back to breakdown"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <h1 className="text-xl font-bold">{project?.name ?? "Suggested Partner"} — Comparison results</h1>
              <p className="text-sm text-muted-foreground">All pasted lists and their comparison to the merged list.</p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6 space-y-6">
        {isUpdatedPrompt && (project?.mergedCompanies?.length ?? 0) > 0 && (
          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-semibold flex items-center gap-2">
                  <BarChart3 className="w-4 h-4" />
                  Metric scoring on merged list
                </h3>
                <p className="text-sm text-muted-foreground mt-1">
                  {mergedOnlyRun
                    ? "The merged list has been scored. View the latest run or re-run with the current prompts to generate a new scored list."
                    : "Run the metric scoring prompt on the merged list (no comparison list required)."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {mergedOnlyRun && (
                  <Button variant="outline" onClick={() => setLocation(`${basePath}/${projectId}/rankings/${mergedOnlyRun.id}`)}>
                    View scored merged list
                    <ChevronRight className="w-4 h-4 ml-1" />
                  </Button>
                )}
                <Button
                  onClick={() => runMergedOnlyRanking.mutate()}
                  disabled={runMergedOnlyRanking.isPending}
                >
                  {runMergedOnlyRanking.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Running…
                    </>
                  ) : mergedOnlyRun ? (
                    "Re-run metric scoring"
                  ) : (
                    "Run metric scoring on merged list"
                  )}
                </Button>
              </div>
            </div>
          </Card>
        )}

        {isLoading ? (
          <div className="text-center py-12 text-muted-foreground">Loading…</div>
        ) : comparisons.length === 0 ? (
          <Card className="p-8 text-center">
            <p className="text-muted-foreground mb-4">
              {isUpdatedPrompt
                ? "No comparisons yet. You can run metric scoring on the merged list above, or paste a list on the Breakdown page and run \"Run comparison\"."
                : "No comparisons yet. Paste a list on the Breakdown page and run \"Run comparison\"."}
            </p>
            <Button variant="outline" onClick={() => setLocation(`${basePath}/${projectId}/results/breakdown`)}>
              Back to breakdown
            </Button>
          </Card>
        ) : (
          <div className="space-y-4">
            {comparisons.map((c) => (
              <Card key={c.id} className="p-4">
                <div className="flex items-center gap-4 flex-wrap">
                  <div className="flex-1 min-w-0">
                    {editingId === c.id ? (
                      <div className="flex items-center gap-2">
                        <Input
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          onBlur={() => saveName(c.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveName(c.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          className="max-w-xs"
                          autoFocus
                        />
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{c.name || "Unnamed comparison"}</span>
                        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => startEditing(c)}>
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    )}
                    <p className="text-sm text-muted-foreground mt-1">
                      {c.result.total_in_pasted} in pasted list · {c.result.in_merged_count} in merged list · {c.result.not_in_merged_count} not in merged · {formatDate(c.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="icon" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setDeleteId(c.id)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setLocation(`${basePath}/${projectId}/compare/${c.id}`)}>
                      View
                      <ChevronRight className="w-4 h-4 ml-1" />
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}

        <AlertDialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this comparison?</AlertDialogTitle>
              <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => deleteId != null && deleteComparison.mutate(deleteId)}
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </main>
    </div>
  );
}
