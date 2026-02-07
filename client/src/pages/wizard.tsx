import { useState, useEffect, useCallback, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ArrowLeft, ArrowRight, Loader2, FileText, Sparkles, Database } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { WizardSteps } from "@/components/wizard-steps";
import { FileUpload } from "@/components/file-upload";
import { EditableField } from "@/components/editable-field";
import { ConceptList } from "@/components/concept-list";
import { PriorArtMatrix } from "@/components/prior-art-matrix";
import { ClaimEditor } from "@/components/claim-editor";
import { ProjectDataView } from "@/components/project-data-view";
import { ChatWithPortfolio } from "@/components/chat-with-portfolio";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { Project, File, InventionAnalysis, Concept, PriorArtReference, PriorArtMatrix as PriorArtMatrixType, ClaimDraft } from "@shared/schema";

interface ProjectData {
  project: Project;
  files: File[];
  analysis: InventionAnalysis | null;
  concepts: Concept[];
  priorArtReferences: PriorArtReference[];
  priorArtMatrix: PriorArtMatrixType[];
  claimDraft: ClaimDraft | null;
}

const STEPS = [
  { id: 1, name: "Upload Documents", description: "Add invention files" },
  { id: 2, name: "Analysis", description: "Review invention details" },
  { id: 3, name: "Prior Art", description: "Review references" },
  { id: 4, name: "Select Concepts", description: "Choose claim scope" },
  { id: 5, name: "Claim Draft", description: "Review and edit" },
];

const CHAT_PORTFOLIO_STEP = { id: 6, name: "Chat with Portfolio", description: "Chat about your portfolio" };

export default function WizardPage({ projectId }: { projectId: number }) {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [isUploading, setIsUploading] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGeneratingClaim, setIsGeneratingClaim] = useState(false);
  const [isSearchingPriorArt, setIsSearchingPriorArt] = useState(false);
  const [isRunningAbstractionLadder, setIsRunningAbstractionLadder] = useState(false);
  const [isRunningConceptRecommendation, setIsRunningConceptRecommendation] = useState(false);
  const [dataViewOpen, setDataViewOpen] = useState(false);
  const generationAbortRef = useRef<AbortController | null>(null);

  const { data, isLoading, refetch } = useQuery<ProjectData>({
    queryKey: ["/api/projects", projectId],
  });

  const currentStep = data?.project?.currentStep || 1;
  const isChatOption = !!data?.project?.isChatOption;
  // Prior art is always enabled; toggle is hidden and we set wantsPriorArt: true when moving to step 2
  const wantsPriorArt = true;

  const updateProject = useMutation({
    mutationFn: async (updates: Partial<Project>) => {
      return apiRequest("PATCH", `/api/projects/${projectId}`, updates);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects", projectId] });
    },
  });

  const handleUploadFiles = useCallback(async (files: FileList) => {
    setIsUploading(true);
    try {
      const formData = new FormData();
      for (let i = 0; i < files.length; i++) {
        formData.append("files", files[i]);
      }
      await fetch(`/api/projects/${projectId}/files`, {
        method: "POST",
        body: formData,
      });
      await refetch();
      toast({ title: "Files uploaded successfully" });
    } catch (error) {
      toast({ title: "Upload failed", description: "Please try again", variant: "destructive" });
    } finally {
      setIsUploading(false);
    }
  }, [projectId, refetch, toast]);

  const handleToggleFileSelect = useCallback(async (fileId: number, selected: boolean) => {
    await apiRequest("PATCH", `/api/projects/${projectId}/files/${fileId}`, { selected });
    await refetch();
  }, [projectId, refetch]);

  const handleDeleteFile = useCallback(async (fileId: number) => {
    await apiRequest("DELETE", `/api/projects/${projectId}/files/${fileId}`);
    await refetch();
  }, [projectId, refetch]);

  const handleUpdateAnalysis = useCallback(async (field: string, value: string) => {
    await apiRequest("PATCH", `/api/projects/${projectId}/analysis`, { [field]: value });
    await refetch();
  }, [projectId, refetch]);

  const handleAddConcept = useCallback(async (title: string, description?: string) => {
    await apiRequest("POST", `/api/projects/${projectId}/concepts`, { title, description });
    await refetch();
  }, [projectId, refetch]);

  const handleEditConcept = useCallback(async (id: number, title: string, description?: string) => {
    await apiRequest("PATCH", `/api/projects/${projectId}/concepts/${id}`, { title, description });
    await refetch();
  }, [projectId, refetch]);

  const handleDeleteConcept = useCallback(async (id: number) => {
    await apiRequest("DELETE", `/api/projects/${projectId}/concepts/${id}`);
    await refetch();
  }, [projectId, refetch]);

  const handleToggleConceptSelect = useCallback(async (id: number, selected: boolean) => {
    await apiRequest("PATCH", `/api/projects/${projectId}/concepts/${id}`, { selected });
    await refetch();
  }, [projectId, refetch]);

  const handleAddReference = useCallback(async (type: string, title: string, referenceId?: string) => {
    await apiRequest("POST", `/api/projects/${projectId}/prior-art`, { 
      referenceType: type, 
      title, 
      referenceId 
    });
    await refetch();
  }, [projectId, refetch]);

  const handleDeleteReference = useCallback(async (id: number) => {
    await apiRequest("DELETE", `/api/projects/${projectId}/prior-art/${id}`);
    await refetch();
  }, [projectId, refetch]);

  const handleToggleReference = useCallback(async (id: number, selected: boolean) => {
    await apiRequest("PATCH", `/api/projects/${projectId}/prior-art/${id}`, { selected });
    await refetch();
  }, [projectId, refetch]);

  const handleSaveClaim = useCallback(async (text: string) => {
    await apiRequest("PATCH", `/api/projects/${projectId}/claim`, { claimText: text });
    await refetch();
  }, [projectId, refetch]);

  /** Runs analysis only (POST /analyze, refetch). Does not change currentStep. */
  const runAnalysis = useCallback(async () => {
    if (generationAbortRef.current) generationAbortRef.current.abort();
    generationAbortRef.current = new AbortController();
    const signal = generationAbortRef.current.signal;
    setIsAnalyzing(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/analyze`, { method: "POST", credentials: "include", signal });
      if (!res.ok) {
        const text = await res.text();
        let message = text;
        try {
          const body = JSON.parse(text) as { error?: string };
          if (body?.error) message = body.error;
        } catch {
          /* use raw text */
        }
        throw new Error(message);
      }
      const json = (await res.json()) as { success: boolean; analysis?: ProjectData["analysis"]; concepts?: ProjectData["concepts"] };
      if (signal.aborted) return;
      if (json.analysis || json.concepts) {
        queryClient.setQueryData<ProjectData>(["/api/projects", projectId], (prev) =>
          prev
            ? {
                ...prev,
                ...(json.analysis != null && { analysis: json.analysis }),
                ...(json.concepts != null && { concepts: json.concepts }),
              }
            : prev
        );
      }
      await refetch();
      if (signal.aborted) return;
      toast({ title: "Analysis complete", description: "Your documents have been analyzed" });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      const description = error instanceof Error ? error.message : "Please try again";
      toast({ title: "Analysis failed", description, variant: "destructive" });
    } finally {
      generationAbortRef.current = null;
      setIsAnalyzing(false);
    }
  }, [projectId, refetch, queryClient, toast]);

  const handleAnalyzeDocuments = useCallback(async () => {
    await runAnalysis();
    await updateProject.mutateAsync({ currentStep: 2 });
  }, [runAnalysis, updateProject]);

  const handleSearchPriorArt = useCallback(async (signal?: AbortSignal) => {
    setIsSearchingPriorArt(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/prior-art/search`, {
        method: "POST",
        credentials: "include",
        ...(signal && { signal }),
      });
      if (!res.ok) throw new Error(await res.text());
      if (signal?.aborted) return;
      await refetch();
      if (signal?.aborted) return;
      toast({ title: "Prior art search complete" });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      toast({ title: "Search failed", description: "Please try again", variant: "destructive" });
    } finally {
      setIsSearchingPriorArt(false);
    }
  }, [projectId, refetch, toast]);

  const handleGenerateClaim = useCallback(async () => {
    if (generationAbortRef.current) generationAbortRef.current.abort();
    generationAbortRef.current = new AbortController();
    const signal = generationAbortRef.current.signal;
    setIsGeneratingClaim(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/generate-claim`, {
        method: "POST",
        credentials: "include",
        signal,
      });
      if (!res.ok) throw new Error(await res.text());
      if (signal.aborted) return;
      await refetch();
      if (signal.aborted) return;
      toast({ title: "Claim generated", description: "Your independent claim has been drafted" });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      toast({ title: "Generation failed", description: "Please try again", variant: "destructive" });
    } finally {
      generationAbortRef.current = null;
      setIsGeneratingClaim(false);
    }
  }, [projectId, refetch, toast]);

  const runConceptRecommendation = useCallback(async () => {
    if (generationAbortRef.current) generationAbortRef.current.abort();
    generationAbortRef.current = new AbortController();
    const signal = generationAbortRef.current.signal;
    setIsRunningConceptRecommendation(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/concept-recommendation`, {
        method: "POST",
        credentials: "include",
        signal,
      });
      if (!res.ok) throw new Error(await res.text());
      if (signal.aborted) return;
      await refetch();
      if (signal.aborted) return;
      toast({ title: "Concept recommendation ready", description: "Review the suggested concepts below" });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      toast({ title: "Recommendation failed", description: "Please try again", variant: "destructive" });
    } finally {
      generationAbortRef.current = null;
      setIsRunningConceptRecommendation(false);
    }
  }, [projectId, refetch, toast]);

  const goToStep = async (step: number) => {
    let targetStep = step;
    
    // Skip prior art step if not wanted
    if (!wantsPriorArt && step === 3) {
      targetStep = currentStep < 3 ? 4 : 2;
    }
    
    await updateProject.mutateAsync({ currentStep: targetStep });
  };

  const runAbstractionLadder = useCallback(async (signal?: AbortSignal) => {
    setIsRunningAbstractionLadder(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/abstraction-ladder`, {
        method: "POST",
        credentials: "include",
        ...(signal && { signal }),
      });
      if (!res.ok) throw new Error(await res.text());
      const json = (await res.json()) as { success?: boolean; analysis?: ProjectData["analysis"] };
      if (signal?.aborted) return;
      if (json.analysis) {
        queryClient.setQueryData<ProjectData>(["/api/projects", projectId], (prev) =>
          prev ? { ...prev, analysis: json.analysis ?? prev.analysis } : prev
        );
      }
      await refetch();
      if (signal?.aborted) return;
      toast({ title: "Abstraction ladder complete", description: "Output saved; view in View data." });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      toast({ title: "Abstraction ladder failed", description: "Please try again", variant: "destructive" });
      throw error;
    } finally {
      setIsRunningAbstractionLadder(false);
    }
  }, [projectId, refetch, queryClient, toast]);

  /** Runs abstraction ladder then prior art search; used by "Generate with AI" on page 3. */
  const handleGeneratePriorArt = useCallback(async () => {
    if (generationAbortRef.current) generationAbortRef.current.abort();
    generationAbortRef.current = new AbortController();
    const signal = generationAbortRef.current.signal;
    try {
      await runAbstractionLadder(signal);
      if (signal.aborted) return;
      await handleSearchPriorArt(signal);
    } finally {
      generationAbortRef.current = null;
    }
  }, [runAbstractionLadder, handleSearchPriorArt]);

  const stopGenerationAndClearLoading = useCallback(() => {
    if (generationAbortRef.current) {
      generationAbortRef.current.abort();
      generationAbortRef.current = null;
    }
    setIsAnalyzing(false);
    setIsRunningAbstractionLadder(false);
    setIsSearchingPriorArt(false);
    setIsRunningConceptRecommendation(false);
    setIsGeneratingClaim(false);
  }, []);

  const handleNext = async () => {
    if (isAnalyzing || isRunningAbstractionLadder || isSearchingPriorArt || isRunningConceptRecommendation || isGeneratingClaim) {
      stopGenerationAndClearLoading();
    }
    let nextStep = currentStep + 1;

    // Step 1 → 2: require at least one uploaded document and at least one selected
    if (currentStep === 1) {
      const files = data?.files ?? [];
      const selectedCount = files.filter((f) => f.selected).length;
      if (files.length === 0) {
        toast({
          title: "No documents uploaded",
          description: "Please upload at least one document before continuing.",
          variant: "destructive",
        });
        return;
      }
      if (selectedCount === 0) {
        toast({
          title: "No documents selected",
          description: "Please select at least one document for analysis before continuing.",
          variant: "destructive",
        });
        return;
      }
      await updateProject.mutateAsync({ currentStep: 2, wantsPriorArt: true });
      return;
    }
    
    // Step 2 → 3: require invention description, existing problem, and at least one core concept with description each
    if (currentStep === 2) {
      const summary = (data?.analysis?.summary ?? "").trim();
      const problem = (data?.analysis?.problem ?? "").trim();
      const conceptsList = data?.concepts ?? [];
      const missing: string[] = [];
      if (!summary) missing.push("Invention description");
      if (!problem) missing.push("Existing problem / shortcoming");
      if (conceptsList.length === 0) {
        missing.push("At least one core inventive concept");
      } else {
        const conceptsWithoutDescription = conceptsList.filter(
          (c) => !(c.description ?? "").trim()
        );
        if (conceptsWithoutDescription.length > 0) {
          const titles = conceptsWithoutDescription
            .map((c) => (c.title ?? "Untitled").trim() || "Untitled")
            .join(", ");
          missing.push(`Description for each core concept (missing for: ${titles})`);
        }
      }
      if (missing.length > 0) {
        toast({
          title: "Complete required fields",
          description: `Please complete: ${missing.join("; ")}.`,
          variant: "destructive",
        });
        return;
      }
      await updateProject.mutateAsync({ currentStep: 3 });
      return;
    }
    
    // From step 3 just advance to step 4; deselect all concepts then refetch so page 4 renders with none selected.
    if (currentStep === 3) {
      await apiRequest("POST", `/api/projects/${projectId}/concepts/deselect-all`);
      await refetch();
      await updateProject.mutateAsync({ currentStep: 4 });
      return;
    }
    
    // Skip prior art if not wanted
    if (!wantsPriorArt && nextStep === 3) {
      nextStep = 4;
    }

    // From step 4 just advance to step 5; no claim generation. Claim stays as-is (blank if never generated, or previous draft if returning).
    if (currentStep === 4 && nextStep === 5) {
      await updateProject.mutateAsync({ currentStep: 5 });
      return;
    }

    // From step 5, if Chat Option flow, advance to step 6 (Chat with Portfolio)
    if (currentStep === 5 && isChatOption) {
      await updateProject.mutateAsync({ currentStep: 6 });
      return;
    }
    
    await updateProject.mutateAsync({ currentStep: nextStep });
  };

  const handleBack = async () => {
    if (isAnalyzing || isRunningAbstractionLadder || isSearchingPriorArt || isRunningConceptRecommendation || isGeneratingClaim) {
      stopGenerationAndClearLoading();
    }
    if (currentStep === 1) {
      setLocation("/");
      return;
    }
    let prevStep = currentStep - 1;
    // Skip prior art if not wanted
    if (!wantsPriorArt && prevStep === 3) {
      prevStep = 2;
    }
    await updateProject.mutateAsync({ currentStep: prevStep });
  };

  const handleFinish = () => setLocation("/");

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background p-6">
        <div className="max-w-5xl mx-auto space-y-8">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Card className="p-8 text-center">
          <h2 className="text-xl font-semibold mb-2">Project not found</h2>
          <p className="text-muted-foreground mb-4">The project you're looking for doesn't exist.</p>
          <Button onClick={() => setLocation("/")}>Go Home</Button>
        </Card>
      </div>
    );
  }

  const displayedSteps = [
    ...(wantsPriorArt ? STEPS : STEPS.filter(s => s.id !== 3)),
    ...(isChatOption ? [CHAT_PORTFOLIO_STEP] : []),
  ];

  const canContinue = () => {
    switch (currentStep) {
      case 1:
        return data.files.length > 0 && data.files.filter(f => f.selected).length > 0;
      case 2:
        return true; // validation on Continue click (toast if incomplete)
      case 3:
        return true;
      case 4:
        return data.concepts.filter(c => c.selected).length > 0;
      case 5:
        return true;
      case 6:
        return true;
      default:
        return false;
    }
  };

  const lastStep = isChatOption ? 6 : 5;

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-5xl mx-auto p-6 space-y-8">
        <div className="flex items-center justify-end gap-2 mb-4">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDataViewOpen(true)}
            data-testid="button-view-data"
          >
            <Database className="w-4 h-4 mr-2" />
            View data
          </Button>
        </div>
        <Sheet open={dataViewOpen} onOpenChange={setDataViewOpen}>
          <SheetContent side="right" className="flex flex-col w-full sm:max-w-6xl p-0 overflow-hidden">
            <SheetHeader className="px-6 py-4 border-b shrink-0">
              <SheetTitle>Project data</SheetTitle>
            </SheetHeader>
            <div className="flex-1 min-h-0 min-w-0 overflow-hidden">
              <ProjectDataView
                project={data.project}
                files={data.files}
                analysis={data.analysis}
                concepts={data.concepts}
                priorArtReferences={data.priorArtReferences}
                priorArtMatrix={data.priorArtMatrix}
                claimDraft={data.claimDraft}
              />
            </div>
          </SheetContent>
        </Sheet>
        <WizardSteps
          steps={displayedSteps}
          currentStep={currentStep}
          onStepClick={goToStep}
          className="mb-8"
        />

        {/* Step 1: Upload Documents */}
        {currentStep === 1 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold">Upload Your Invention Documents</h2>
              <p className="text-muted-foreground mt-1">
                Upload PDFs, Word documents, PowerPoints, or other files that describe your invention.
                Select which files should be used for the claim drafting analysis.
              </p>
            </div>

            <FileUpload
              files={[...data.files].sort((a, b) => a.id - b.id)}
              onUpload={handleUploadFiles}
              onToggleSelect={handleToggleFileSelect}
              onDelete={handleDeleteFile}
              isUploading={isUploading}
            />
          </div>
        )}

        {/* Step 2: Analysis Results */}
        {currentStep === 2 && (
          <div className="space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold">Invention Analysis</h2>
                <p className="text-muted-foreground mt-1">
                  Edit the fields below or generate them from your uploaded documents with AI. Your changes are saved automatically.
                </p>
              </div>
              <Button
                onClick={() => runAnalysis()}
                disabled={isAnalyzing || data.files.filter((f) => f.selected).length === 0}
                variant="default"
                className="min-w-[160px]"
              >
                <span className="inline-flex items-center gap-2">
                  {isAnalyzing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating…
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Generate with AI
                    </>
                  )}
                </span>
              </Button>
            </div>

            <div className="grid gap-6">
              {isAnalyzing ? (
                <Card className="p-8">
                  <div className="flex flex-col items-center justify-center gap-4 text-muted-foreground">
                    <Loader2 className="h-10 w-10 animate-spin" />
                    <p className="text-sm font-medium">Analyzing documents…</p>
                    <p className="text-xs">Generating problem, invention description, and core concepts decomposition.</p>
                  </div>
                </Card>
              ) : (
                <>
                  <EditableField
                    label="Invention description"
                    value={data.analysis?.summary || ""}
                    onSave={(v) => handleUpdateAnalysis("summary", v)}
                    placeholder="Technical features of the invention, explained in clear terms..."
                    testId="field-invention-description"
                  />
                  <EditableField
                    label="Existing Problem / Shortcoming"
                    value={data.analysis?.problem || ""}
                    onSave={(v) => handleUpdateAnalysis("problem", v)}
                    placeholder="The primary problem, limitation, or inefficiency of the state of the art that this invention addresses..."
                    testId="field-problem"
                  />

                </>
              )}

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-medium">Core Inventive Concepts</Label>
                </div>
                <ConceptList
                  concepts={data.concepts}
                  onAdd={handleAddConcept}
                  onEdit={handleEditConcept}
                  onDelete={handleDeleteConcept}
                />
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Prior Art */}
        {currentStep === 3 && wantsPriorArt && (
          <div className="space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold">Prior Art Analysis</h2>
                <p className="text-muted-foreground mt-1">
                  Review which prior art references teach each of your inventive concepts.
                  Edit the table or generate references and the matrix with AI from your analysis.
                </p>
              </div>
              <Button
                onClick={handleGeneratePriorArt}
                disabled={isRunningAbstractionLadder || isSearchingPriorArt || !data.analysis?.problem || data.concepts.length === 0}
                variant="default"
                className="min-w-[160px]"
                data-testid="button-generate-prior-art"
              >
                <span className="inline-flex items-center gap-2">
                  {(isRunningAbstractionLadder || isSearchingPriorArt) ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating…
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Generate with AI
                    </>
                  )}
                </span>
              </Button>
            </div>

            <PriorArtMatrix
              concepts={data.concepts}
              references={[...data.priorArtReferences].sort((a, b) => a.id - b.id)}
              matrix={data.priorArtMatrix.map(m => ({
                ...m,
                status: m.status as "taught" | "not_taught" | "partially_taught" | "unknown"
              }))}
              onAddReference={handleAddReference}
              onDeleteReference={handleDeleteReference}
              onToggleReference={handleToggleReference}
            />
          </div>
        )}

        {/* Step 4: Concept Selection */}
        {currentStep === 4 && (
          <div className="space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold">Select Core Concepts for Claim</h2>
                <p className="text-muted-foreground mt-1">
                  Choose which inventive concepts should be included in your independent claim, or get an AI recommendation from the prior art matrix.
                </p>
              </div>
              <Button
                onClick={() => runConceptRecommendation()}
                disabled={isRunningConceptRecommendation || !data.analysis || data.concepts.length === 0}
                variant="default"
                className="min-w-[160px]"
                data-testid="button-generate-concept-recommendation"
              >
                <span className="inline-flex items-center gap-2">
                  {isRunningConceptRecommendation ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating…
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Generate with AI
                    </>
                  )}
                </span>
              </Button>
            </div>

            {(data.analysis?.conceptRecommendation || data.analysis?.conceptRecommendationJustification) && (
              <Card className="p-4 border-primary/30 bg-primary/5">
                <h3 className="font-semibold mb-2 flex items-center gap-2">
                  <Sparkles className="w-4 h-4" />
                  AI concept recommendation (102/103 check)
                </h3>
                {data.analysis.conceptRecommendation && (
                  <p className="text-sm mb-2">
                    <span className="font-medium text-muted-foreground">Recommended concept(s):</span>{" "}
                    {data.analysis.conceptRecommendation}
                  </p>
                )}
                {data.analysis.conceptRecommendationJustification && (
                  <p className="text-sm text-muted-foreground">{data.analysis.conceptRecommendationJustification}</p>
                )}
              </Card>
            )}

            <div className="space-y-3">
              <Label className="text-sm font-medium">
                Selected Concepts ({data.concepts.filter(c => c.selected).length} of {data.concepts.length})
              </Label>
              <ConceptList
                concepts={data.concepts}
                onToggleSelect={handleToggleConceptSelect}
                showSelection
              />
            </div>
          </div>
        )}

        {/* Step 6: Chat with Portfolio (Chat Option only) */}
        {currentStep === 6 && isChatOption && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold">Chat with Portfolio</h2>
              <p className="text-muted-foreground mt-1">
                Discuss your portfolio with AI. Create chats, ask questions, and explore your patents.
              </p>
            </div>
            <ChatWithPortfolio projectId={projectId} />
          </div>
        )}

        {/* Step 5: Claim Draft */}
        {currentStep === 5 && (
          <div className="space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold">Independent Claim Draft</h2>
                <p className="text-muted-foreground mt-1">
                  Edit the claim below or generate it with AI from your selected concepts and prior art analysis.
                </p>
              </div>
              <Button
                onClick={() => handleGenerateClaim()}
                disabled={isGeneratingClaim || data.concepts.filter(c => c.selected).length === 0}
                variant="default"
                className="min-w-[160px]"
                data-testid="button-generate-claim"
              >
                <span className="inline-flex items-center gap-2">
                  {isGeneratingClaim ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating…
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Generate with AI
                    </>
                  )}
                </span>
              </Button>
            </div>

            <ClaimEditor
              claimText={data.claimDraft?.claimText || ""}
              onSave={handleSaveClaim}
              onRegenerate={handleGenerateClaim}
              isRegenerating={isGeneratingClaim}
            />
          </div>
        )}

        {/* Navigation */}
        <div className="flex items-center justify-between pt-6 border-t">
          <Button
            variant="outline"
            onClick={handleBack}
            data-testid="button-back"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>

          {currentStep < lastStep ? (
            <Button
              onClick={handleNext}
              disabled={!canContinue() || isAnalyzing || isGeneratingClaim || isRunningAbstractionLadder || isSearchingPriorArt || isRunningConceptRecommendation}
              data-testid="button-continue"
            >
              {(isAnalyzing || isGeneratingClaim || isRunningAbstractionLadder || isSearchingPriorArt || isRunningConceptRecommendation) ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : null}
              Continue
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          ) : (
            <Button
              onClick={handleFinish}
              data-testid="button-finish"
            >
              <FileText className="w-4 h-4 mr-2" />
              Finish
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
