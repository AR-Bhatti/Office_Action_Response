import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation, useRoute } from "wouter";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EditableTitleDescriptionList, type TitleDescriptionItem } from "@/components/editable-title-description-list";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { SuggestedPartnerProject, CommercialApplication } from "@shared/schema";
import { ThemeToggle } from "@/components/theme-toggle";
import { useToast } from "@/hooks/use-toast";
import { useSuggestedPartnersMode } from "@/hooks/use-suggested-partners-mode";

function commercialToItems(apps: CommercialApplication[]): TitleDescriptionItem[] {
  return (apps || []).map((a, i) => ({
    id: `app-${i}-${a.title.slice(0, 8)}`,
    title: a.title,
    description: a.description ?? "",
  }));
}

function itemsToCommercial(items: TitleDescriptionItem[]): CommercialApplication[] {
  return items.map(({ title, description }) => ({
    title,
    description: description || undefined,
  }));
}

function generateId(): string {
  return `app-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function SuggestedPartnerFormPage() {
  const [, setLocation] = useLocation();
  const [matchDefault, paramsDefault] = useRoute("/suggested-partners/:id");
  const [matchJust, paramsJust] = useRoute("/suggested-partners-just-links/:id");
  const [matchUpdated, paramsUpdated] = useRoute("/suggested-partners-updated-prompt/:id");
  const [matchCommercial, paramsCommercial] = useRoute("/suggested-partners-commercial-split/:id");
  const params = matchDefault ? paramsDefault : matchJust ? paramsJust : matchUpdated ? paramsUpdated : matchCommercial ? paramsCommercial : undefined;
  const projectId = params?.id ? parseInt(params.id, 10) : null;
  const { basePath, apiPrefix, title } = useSuggestedPartnersMode();

  // Debug: log route and projectId when form mounts or path changes
  useEffect(() => {
    console.log("[SuggestedPartnerForm] route", { matchDefault: !!matchDefault, matchJust: !!matchJust, matchUpdated: !!matchUpdated, matchCommercial: !!matchCommercial, params, projectId, basePath, apiPrefix });
  }, [matchDefault, matchJust, matchUpdated, matchCommercial, params, projectId, basePath, apiPrefix]);
  const { toast } = useToast();

  const [disclosureSummary, setDisclosureSummary] = useState("");
  const [commercialItems, setCommercialItems] = useState<TitleDescriptionItem[]>([]);
  const [hasInitialized, setHasInitialized] = useState(false);

  const { data: project, isLoading, error } = useQuery<SuggestedPartnerProject>({
    queryKey: [apiPrefix, projectId],
    queryFn: async () => {
      const res = await apiRequest("GET", `${apiPrefix}/${projectId}`);
      if (!res.ok) throw new Error("Failed to load project");
      return res.json();
    },
    enabled: projectId != null && !isNaN(projectId),
  });

  useEffect(() => {
    setHasInitialized(false);
  }, [projectId]);

  useEffect(() => {
    if (project && project.id === projectId && !hasInitialized) {
      setDisclosureSummary(project.disclosureSummary ?? "");
      setCommercialItems(commercialToItems(project.commercialApplications ?? []));
      setHasInitialized(true);
    }
  }, [project, projectId, hasInitialized]);

  const updateProject = useMutation({
    mutationFn: async (payload: { disclosureSummary?: string; commercialApplications?: CommercialApplication[] }) => {
      const res = await apiRequest("PATCH", `${apiPrefix}/${projectId}`, payload);
      if (!res.ok) throw new Error("Failed to update");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [apiPrefix, projectId] });
    },
    onError: () => {
      toast({ title: "Failed to save", variant: "destructive" });
    },
  });

  const handleAddApp = (title: string, description?: string) => {
    const newItem: TitleDescriptionItem = {
      id: generateId(),
      title,
      description: description ?? "",
    };
    const next = [...commercialItems, newItem];
    setCommercialItems(next);
    updateProject.mutate({ commercialApplications: itemsToCommercial(next) });
  };

  const handleEditApp = (id: string, title: string, description?: string) => {
    const next = commercialItems.map((item) =>
      item.id === id ? { ...item, title, description: description ?? "" } : item
    );
    setCommercialItems(next);
    updateProject.mutate({ commercialApplications: itemsToCommercial(next) });
  };

  const handleDeleteApp = (id: string) => {
    const next = commercialItems.filter((item) => item.id !== id);
    setCommercialItems(next);
    updateProject.mutate({ commercialApplications: itemsToCommercial(next) });
  };

  const handleDisclosureBlur = () => {
    if (project && disclosureSummary !== (project.disclosureSummary ?? "")) {
      updateProject.mutate({ disclosureSummary });
    }
  };

  const runPartnerSearch = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `${apiPrefix}/${projectId}/run-partner-search`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.details ?? err?.error ?? "Partner search failed");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [apiPrefix, projectId] });
      setLocation(`${basePath}/${projectId}/results`);
    },
    onError: (e: Error) => {
      toast({ title: "Partner search failed", description: e.message, variant: "destructive" });
    },
  });

  const handleContinue = () => {
    updateProject.mutate(
      { disclosureSummary, commercialApplications: itemsToCommercial(commercialItems) },
      {
        onSuccess: () => {
          runPartnerSearch.mutate();
        },
      }
    );
  };

  useEffect(() => {
    if (projectId == null || isNaN(projectId)) {
      setLocation(basePath);
    }
  }, [projectId, basePath, setLocation]);

  if (projectId == null || isNaN(projectId)) {
    return null;
  }

  if (error || (!isLoading && project === undefined)) {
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
              onClick={() => setLocation(basePath)}
              className="flex-shrink-0"
              aria-label={`Back to ${title}`}
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <h1 className="text-xl font-bold">
                {project?.name ?? "Suggested Partner"}
              </h1>
              <p className="text-sm text-muted-foreground">
                Disclosure summary and commercial applications
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-4 text-muted-foreground">
            <Loader2 className="h-10 w-10 animate-spin" />
            <p>Loading project…</p>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="space-y-2">
              <Label htmlFor="disclosure-summary">Disclosure Documents Summary</Label>
              <Textarea
                id="disclosure-summary"
                value={disclosureSummary}
                onChange={(e) => setDisclosureSummary(e.target.value)}
                onBlur={handleDisclosureBlur}
                placeholder="Summarize the disclosure documents..."
                className="min-h-[160px] resize-y"
                data-testid="input-disclosure-summary"
              />
            </div>

            <div className="space-y-3">
              <Label>Commercial Applications</Label>
              <EditableTitleDescriptionList
                items={commercialItems}
                onAdd={handleAddApp}
                onEdit={handleEditApp}
                onDelete={handleDeleteApp}
                addButtonLabel="Add Commercial Application"
                titlePlaceholder="Application title"
                descriptionPlaceholder="Description"
              />
            </div>

            <div className="flex justify-end items-center gap-2 pt-4">
              {project && Array.isArray(project.partnerSearchRunOutputs) && project.partnerSearchRunOutputs.length > 0 && (
              <Button
                variant="outline"
                onClick={() => setLocation(`${basePath}/${projectId}/results`)}
              >
                  View results
                </Button>
              )}
              <Button
                onClick={handleContinue}
                disabled={updateProject.isPending || runPartnerSearch.isPending}
                data-testid="button-continue-suggested-partner"
              >
                {runPartnerSearch.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Running GPT search (5× in parallel)…
                  </>
                ) : updateProject.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Saving…
                  </>
                ) : (
                  "Continue"
                )}
              </Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
