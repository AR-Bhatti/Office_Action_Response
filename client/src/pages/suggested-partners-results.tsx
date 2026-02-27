import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation, useRoute } from "wouter";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { SuggestedPartnerProject } from "@shared/schema";
import { ThemeToggle } from "@/components/theme-toggle";
import { useToast } from "@/hooks/use-toast";
import { useSuggestedPartnersMode } from "@/hooks/use-suggested-partners-mode";

export default function SuggestedPartnersResultsPage() {
  const [, setLocation] = useLocation();
  const [matchDefault, paramsDefault] = useRoute("/suggested-partners/:id/results");
  const [matchJust, paramsJust] = useRoute("/suggested-partners-just-links/:id/results");
  const [matchUpdated, paramsUpdated] = useRoute("/suggested-partners-updated-prompt/:id/results");
  const [matchCommercial, paramsCommercial] = useRoute("/suggested-partners-commercial-split/:id/results");
  const params = matchDefault ? paramsDefault : matchJust ? paramsJust : matchUpdated ? paramsUpdated : matchCommercial ? paramsCommercial : undefined;
  const projectId = params?.id ? parseInt(params.id, 10) : null;
  const { basePath, apiPrefix, title } = useSuggestedPartnersMode();
  const { toast } = useToast();

  const { data: project, isLoading, error } = useQuery<SuggestedPartnerProject>({
    queryKey: [apiPrefix, projectId],
    queryFn: async () => {
      const res = await apiRequest("GET", `${apiPrefix}/${projectId}`);
      if (!res.ok) throw new Error("Failed to load project");
      return res.json();
    },
    enabled: projectId != null && !isNaN(projectId),
  });

  const mergeLists = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `${apiPrefix}/${projectId}/merge-partner-lists`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.details ?? err?.error ?? "Merge failed");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [apiPrefix, projectId] });
      toast({ title: "Merge complete", description: "You can now view the breakdown." });
    },
    onError: (e: Error) => {
      toast({ title: "Merge failed", description: e.message, variant: "destructive" });
    },
  });

  const outputs = project?.partnerSearchRunOutputs ?? [];
  const hasResults = Array.isArray(outputs) && outputs.length > 0;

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
              onClick={() => setLocation(`${basePath}/${projectId}`)}
              className="flex-shrink-0"
              aria-label="Back to project"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <h1 className="text-xl font-bold">{project?.name ?? "Suggested Partner"} — Results</h1>
              <p className="text-sm text-muted-foreground">
                Raw outputs from {outputs.length} parallel runs. No prompts are run when viewing this page.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {hasResults && (
              <>
                <Button
                  variant="outline"
                  onClick={() => mergeLists.mutate()}
                  disabled={mergeLists.isPending}
                  data-testid="button-merge-partner-lists"
                >
                  {mergeLists.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Merging…
                    </>
                  ) : (
                    "Continue"
                  )}
                </Button>
                <Button
                  variant="default"
                  onClick={() => setLocation(`${basePath}/${projectId}/results/breakdown`)}
                  data-testid="button-see-breakdown"
                >
                  See Breakdown
                </Button>
              </>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6">
        {isLoading ? (
          <div className="text-center py-12 text-muted-foreground">Loading results…</div>
        ) : !hasResults ? (
          <Card className="p-8 text-center">
            <p className="text-muted-foreground">
              No results yet. On the project form, press Continue to run the partner search.
            </p>
            <Button variant="outline" className="mt-4" onClick={() => setLocation(`${basePath}/${projectId}`)}>
              Back to project
            </Button>
          </Card>
        ) : (
          <div className="space-y-4">
            {outputs.map((text, index) => (
              <Card key={index} className="p-6">
                <h2 className="text-lg font-semibold mb-3">Run {index + 1} of {outputs.length}</h2>
                <pre className="whitespace-pre-wrap font-sans text-sm bg-muted/50 p-4 rounded-md overflow-x-auto">
                  {text}
                </pre>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
