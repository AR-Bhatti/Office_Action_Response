import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRoute, useLocation } from "wouter";
import { ArrowLeft, FileText, Sparkles, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { OfficeResponseProject } from "@shared/schema";
import type { OfficeResponseInnovationCoreAspect } from "@shared/schema";
import { ChatInnovationCores } from "@/components/chat-innovation-cores";

type InnovationCoreAspectRow = OfficeResponseInnovationCoreAspect;

const HIERARCHY_OPTIONS = [
  "Primary Innovation Core",
  "Secondary/Implementation Feature",
  "Untapped Potential",
] as const;

export default function OfficeActionResponseInnovationCoresPage() {
  const [, params] = useRoute("/office-action-response/:id/innovation-cores");
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const id = params?.id ? parseInt(params.id, 10) : NaN;
  const validId = !isNaN(id) && id > 0;

  const { data: project, isLoading, error } = useQuery<OfficeResponseProject>({
    queryKey: [`/api/office-response-projects/${id}`],
    enabled: validId,
  });

  const innovationCores: InnovationCoreAspectRow[] = useMemo(
    () => (Array.isArray(project?.innovationCoresTable) ? project.innovationCoresTable : []),
    [project?.innovationCoresTable]
  );

  const [isGeneratingCores, setIsGeneratingCores] = useState(false);
  const [generateCoresError, setGenerateCoresError] = useState<string | null>(null);
  const [tableUpdating, setTableUpdating] = useState(false);
  const [editingCell, setEditingCell] = useState<{ rowIndex: number; field: keyof InnovationCoreAspectRow } | null>(null);
  const [editingValue, setEditingValue] = useState("");

  const onTableUpdateStart = useCallback(() => {
    setTableUpdating(true);
  }, []);

  const onTableUpdateComplete = useCallback(() => {
    setTableUpdating(false);
    toast({ title: "Table updated" });
  }, [toast]);

  const handleGenerateWithAI = useCallback(async () => {
    if (!validId) return;
    setIsGeneratingCores(true);
    setGenerateCoresError(null);
    try {
      const res = await apiRequest("POST", `/api/office-response-projects/${id}/generate-innovation-cores`);
      const data = (await res.json()) as { technical_aspects?: InnovationCoreAspectRow[] };
      const aspects = Array.isArray(data?.technical_aspects) ? data.technical_aspects : [];
      queryClient.invalidateQueries({ queryKey: [`/api/office-response-projects/${id}`] });
      if (aspects.length === 0) {
        toast({ title: "No technical aspects identified", description: "Try adding more detail to Commercial Applications and Problem Statement on the previous page.", variant: "default" });
      } else {
        toast({ title: "Innovation cores saved", description: `${aspects.length} aspect(s) saved.` });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setGenerateCoresError(msg);
      toast({ title: "Generate failed", description: msg, variant: "destructive" });
    } finally {
      setIsGeneratingCores(false);
    }
  }, [id, validId, toast]);

  const saveInnovationCoresTable = useCallback(
    async (updated: InnovationCoreAspectRow[]) => {
      if (!validId) return;
      try {
        const res = await apiRequest("PATCH", `/api/office-response-projects/${id}`, {
          innovationCoresTable: updated,
        });
        const projectUpdated = (await res.json()) as OfficeResponseProject;
        queryClient.setQueryData([`/api/office-response-projects/${id}`], projectUpdated);
        toast({ title: "Saved" });
      } catch {
        toast({ title: "Failed to save", variant: "destructive" });
      }
    },
    [id, validId, toast]
  );

  const handleStartEdit = useCallback((rowIndex: number, field: keyof InnovationCoreAspectRow, currentValue: string) => {
    setEditingCell({ rowIndex, field });
    setEditingValue(currentValue ?? "");
  }, []);

  const handleSaveCell = useCallback(
    (rowIndex: number, field: keyof InnovationCoreAspectRow) => {
      const next = innovationCores.map((row, i) =>
        i === rowIndex ? { ...row, [field]: editingValue } : row
      );
      saveInnovationCoresTable(next);
      setEditingCell(null);
    },
    [innovationCores, editingValue, saveInnovationCoresTable]
  );

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLocation(`/office-action-response/${id}/invention-context`)}
              className="flex-shrink-0"
              aria-label="Back to Commercial value & applications"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
              <FileText className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Office Action Response</h1>
              <p className="text-sm text-muted-foreground">
                {project?.name ?? "Office Response Project"} — Innovation Cores
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              onClick={handleGenerateWithAI}
              disabled={isGeneratingCores}
              variant="default"
              className="min-w-[160px]"
            >
              <span className="inline-flex items-center gap-2">
                {isGeneratingCores ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Generate with AI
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
            <Button variant="outline" className="mt-4" onClick={() => setLocation("/office-action-response")}>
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
            <Button variant="outline" className="mt-4" onClick={() => setLocation("/office-action-response")}>
              Back to Office Action Response
            </Button>
          </Card>
        ) : (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold">Innovation Cores</h2>
              <p className="text-muted-foreground mt-1">
                Generate a table of technical aspects from your specification, or edit the table below. Click a cell to edit; changes are saved when you leave the cell. Use the chat to ask questions about the invention or request updates to the table.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-medium text-foreground">Chat</h3>
              <ChatInnovationCores projectId={id} onTableUpdateStart={onTableUpdateStart} onTableUpdateComplete={onTableUpdateComplete} />
            </div>

            {generateCoresError && (
              <Card className="p-4 border-destructive/50 bg-destructive/5">
                <p className="text-sm text-destructive">{generateCoresError}</p>
              </Card>
            )}

            {tableUpdating && (
              <Card className="overflow-hidden flex items-center justify-center min-h-[200px]">
                <div className="flex flex-col items-center gap-3 text-muted-foreground py-12">
                  <Loader2 className="w-8 h-8 animate-spin" />
                  <span className="text-sm font-medium">Modifying the table…</span>
                </div>
              </Card>
            )}

            {!tableUpdating && innovationCores.length > 0 && (
              <Card className="overflow-hidden">
                <div className="p-4 border-b bg-muted/30">
                  <h3 className="font-semibold">Innovation Cores (AI-generated)</h3>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    Technical aspects from the specification mapped to problem statement and commercial applications.
                  </p>
                </div>
                <div className="overflow-auto max-h-[60vh]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[200px]">Aspect name</TableHead>
                        <TableHead className="min-w-[220px]">Description</TableHead>
                        <TableHead className="w-[180px]">Hierarchy designation</TableHead>
                        <TableHead className="min-w-[220px]">Commercial alignment</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {innovationCores.map((row, idx) => (
                        <TableRow key={idx}>
                          <TableCell className="font-medium align-top p-1">
                            {editingCell?.rowIndex === idx && editingCell?.field === "aspect_name" ? (
                              <Input
                                value={editingValue}
                                onChange={(e) => setEditingValue(e.target.value)}
                                onBlur={() => handleSaveCell(idx, "aspect_name")}
                                className="h-8 text-sm font-medium"
                                autoFocus
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleStartEdit(idx, "aspect_name", row.aspect_name)}
                                className="w-full text-left rounded px-2 py-1.5 hover:bg-muted/70 min-h-[32px]"
                              >
                                {row.aspect_name || <span className="text-muted-foreground italic">Empty</span>}
                              </button>
                            )}
                          </TableCell>
                          <TableCell className="align-top p-1 max-w-[320px]">
                            {editingCell?.rowIndex === idx && editingCell?.field === "description" ? (
                              <Textarea
                                value={editingValue}
                                onChange={(e) => setEditingValue(e.target.value)}
                                onBlur={() => handleSaveCell(idx, "description")}
                                className="min-h-[60px] text-sm resize-y"
                                autoFocus
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleStartEdit(idx, "description", row.description)}
                                className="w-full text-left rounded px-2 py-1.5 hover:bg-muted/70 min-h-[40px] whitespace-pre-wrap"
                              >
                                {row.description || <span className="text-muted-foreground italic">Empty</span>}
                              </button>
                            )}
                          </TableCell>
                          <TableCell className="align-top p-1">
                            {editingCell?.rowIndex === idx && editingCell?.field === "hierarchy_designation" ? (
                              <Select
                                value={editingValue}
                                onValueChange={(val) => {
                                  const next = innovationCores.map((r, i) =>
                                    i === idx ? { ...r, hierarchy_designation: val } : r
                                  );
                                  saveInnovationCoresTable(next);
                                  setEditingCell(null);
                                }}
                                onOpenChange={(open) => {
                                  if (!open) setEditingCell(null);
                                }}
                              >
                                <SelectTrigger className="h-8 text-sm">
                                  <SelectValue placeholder="Select…" />
                                </SelectTrigger>
                                <SelectContent>
                                  {HIERARCHY_OPTIONS.filter((opt) => opt === editingValue).length === 0 && editingValue ? (
                                    <SelectItem value={editingValue}>{editingValue}</SelectItem>
                                  ) : null}
                                  {HIERARCHY_OPTIONS.map((opt) => (
                                    <SelectItem key={opt} value={opt}>
                                      {opt}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleStartEdit(idx, "hierarchy_designation", row.hierarchy_designation ?? "")}
                                className="w-full text-left rounded px-2 py-1.5 hover:bg-muted/70 min-h-[32px]"
                              >
                                {row.hierarchy_designation || <span className="text-muted-foreground italic">Empty</span>}
                              </button>
                            )}
                          </TableCell>
                          <TableCell className="align-top p-1 max-w-[320px]">
                            {editingCell?.rowIndex === idx && editingCell?.field === "commercial_alignment" ? (
                              <Textarea
                                value={editingValue}
                                onChange={(e) => setEditingValue(e.target.value)}
                                onBlur={() => handleSaveCell(idx, "commercial_alignment")}
                                className="min-h-[60px] text-sm resize-y"
                                autoFocus
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleStartEdit(idx, "commercial_alignment", row.commercial_alignment)}
                                className="w-full text-left rounded px-2 py-1.5 hover:bg-muted/70 min-h-[40px] whitespace-pre-wrap"
                              >
                                {row.commercial_alignment || <span className="text-muted-foreground italic">Empty</span>}
                              </button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </Card>
            )}

            {!tableUpdating && innovationCores.length === 0 && !generateCoresError && (
              <Card className="p-6 border-dashed">
                <p className="text-sm text-muted-foreground">
                  No technical aspects yet. Click &quot;Generate with AI&quot; to create a table from your specification, commercial applications, and problem statement (from the previous page).
                </p>
              </Card>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
