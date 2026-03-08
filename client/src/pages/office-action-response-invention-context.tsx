import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRoute, useLocation } from "wouter";
import { ArrowLeft, FileText, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";
import { Label } from "@/components/ui/label";
import { EditableField } from "@/components/editable-field";
import {
  EditableTitleDescriptionList,
  type TitleDescriptionItem,
} from "@/components/editable-title-description-list";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { OfficeResponseProject } from "@shared/schema";

function parseCommercialItems(raw: string | null | undefined): TitleDescriptionItem[] {
  if (!raw?.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is { id: string; title: string; description?: string } =>
          x != null && typeof x === "object" && typeof (x as { id?: unknown }).id === "string" && typeof (x as { title?: unknown }).title === "string"
      )
      .map((x) => ({ id: x.id, title: x.title, description: x.description ?? "" }));
  } catch {
    return [];
  }
}

export default function OfficeActionResponseInventionContextPage() {
  const [, params] = useRoute("/office-action-response/:id/invention-context");
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const id = params?.id ? parseInt(params.id, 10) : NaN;
  const validId = !isNaN(id) && id > 0;

  const { data: project, isLoading, error } = useQuery<OfficeResponseProject>({
    queryKey: [`/api/office-response-projects/${id}`],
    enabled: validId,
  });

  const commercialItems = useMemo(
    () => parseCommercialItems(project?.commercialApplicationsProducts ?? null),
    [project?.commercialApplicationsProducts]
  );

  const saveCommercialItems = useCallback(
    async (items: TitleDescriptionItem[]) => {
      if (!validId) return;
      try {
        const payload = JSON.stringify(items.map(({ id, title, description }) => ({ id, title, description: description || undefined })));
        const res = await apiRequest("PATCH", `/api/office-response-projects/${id}`, {
          commercialApplicationsProducts: payload,
        });
        const updated = (await res.json()) as OfficeResponseProject;
        queryClient.setQueryData([`/api/office-response-projects/${id}`], updated);
        toast({ title: "Saved" });
      } catch {
        toast({ title: "Failed to save", variant: "destructive" });
      }
    },
    [id, validId, toast]
  );

  const handleAddCommercial = useCallback(
    async (title: string, description?: string) => {
      if (!validId) return;
      const next = [...commercialItems, { id: crypto.randomUUID(), title, description: description ?? "" }];
      await saveCommercialItems(next);
    },
    [validId, commercialItems, saveCommercialItems]
  );

  const handleEditCommercial = useCallback(
    async (itemId: string, title: string, description?: string) => {
      if (!validId) return;
      const next = commercialItems.map((item) =>
        item.id === itemId ? { ...item, title, description: description ?? "" } : item
      );
      await saveCommercialItems(next);
    },
    [validId, commercialItems, saveCommercialItems]
  );

  const handleDeleteCommercial = useCallback(
    async (itemId: string) => {
      if (!validId) return;
      const next = commercialItems.filter((item) => item.id !== itemId);
      await saveCommercialItems(next);
    },
    [validId, commercialItems, saveCommercialItems]
  );

  const handleSaveCoreValue = useCallback(
    async (value: string) => {
      if (!validId) return;
      try {
        const res = await apiRequest("PATCH", `/api/office-response-projects/${id}`, {
          coreInventionValue: value,
        });
        const updated = (await res.json()) as OfficeResponseProject;
        queryClient.setQueryData([`/api/office-response-projects/${id}`], updated);
        toast({ title: "Saved" });
      } catch {
        toast({ title: "Failed to save", variant: "destructive" });
      }
    },
    [id, validId, toast]
  );

  const handleSaveProblemStatement = useCallback(
    async (value: string) => {
      if (!validId) return;
      try {
        const res = await apiRequest("PATCH", `/api/office-response-projects/${id}`, {
          problemStatement: value,
        });
        const updated = (await res.json()) as OfficeResponseProject;
        queryClient.setQueryData([`/api/office-response-projects/${id}`], updated);
        toast({ title: "Saved" });
      } catch {
        toast({ title: "Failed to save", variant: "destructive" });
      }
    },
    [id, validId, toast]
  );

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLocation(`/office-action-response/${id}/summary`)}
              className="flex-shrink-0"
              aria-label="Back to summary"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
              <FileText className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Office Action Response</h1>
              <p className="text-sm text-muted-foreground">
                {project?.name ?? "Office Response Project"} — Commercial value & applications
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="default"
              onClick={() => setLocation(`/office-action-response/${id}/innovation-cores`)}
              className="min-w-[140px]"
            >
              <span className="inline-flex items-center gap-2">
                Continue
                <ChevronRight className="h-4 w-4" />
              </span>
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6">
        {!validId ? (
          <Card className="p-8">
            <p className="text-destructive">Invalid project.</p>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => setLocation("/office-action-response")}
            >
              Back to Office Action Response
            </Button>
          </Card>
        ) : isLoading || !project ? (
          <Card className="p-8">
            <p className="text-muted-foreground">Loading project…</p>
          </Card>
        ) : error ? (
          <Card className="p-8">
            <p className="text-destructive">Project not found.</p>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => setLocation("/office-action-response")}
            >
              Back to Office Action Response
            </Button>
          </Card>
        ) : (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold">Commercial value & applications</h2>
              <p className="text-muted-foreground mt-1">
                Edit the fields below. Your changes are saved when you click Save in each section. Then click Continue to generate and edit the Innovation Cores table.
              </p>
            </div>

            <div className="grid gap-6">
              <div className="space-y-3">
                <Label className="text-sm font-medium">Commercial Applications / Products</Label>
                <EditableTitleDescriptionList
                  items={commercialItems}
                  onAdd={handleAddCommercial}
                  onEdit={handleEditCommercial}
                  onDelete={handleDeleteCommercial}
                  addButtonLabel="Add application or product"
                  titlePlaceholder="Application or product name"
                  descriptionPlaceholder="Description"
                />
              </div>
              <EditableField
                label="Problem Statement"
                value={project.problemStatement ?? ""}
                onSave={handleSaveProblemStatement}
                placeholder="The primary problem, limitation, or shortcoming that this invention addresses..."
                testId="field-problem-statement"
              />
              <EditableField
                label="Core Invention Value"
                value={project.coreInventionValue ?? ""}
                onSave={handleSaveCoreValue}
                placeholder="Summarize the core invention value and differentiators..."
                testId="field-core-invention-value"
              />
            </div>

          </div>
        )}
      </main>
    </div>
  );
}
