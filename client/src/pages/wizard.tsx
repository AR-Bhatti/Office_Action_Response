import { useState, useEffect, useCallback, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { ArrowLeft, ArrowRight, Loader2, FileText, Sparkles, BrainCircuit, Database } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { WizardSteps } from "@/components/wizard-steps";
import { FileUpload } from "@/components/file-upload";
import { EditableField } from "@/components/editable-field";
import { ConceptList } from "@/components/concept-list";
import { PriorArtMatrix } from "@/components/prior-art-matrix";
import { ClaimEditor } from "@/components/claim-editor";
import { ProjectDataView } from "@/components/project-data-view";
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

  const { data, isLoading, refetch } = useQuery<ProjectData>({
    queryKey: ["/api/projects", projectId],
  });

  const currentStep = data?.project?.currentStep || 1;
  const wantsPriorArt = data?.project?.wantsPriorArt || false;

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
    setIsAnalyzing(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/analyze`, { method: "POST", credentials: "include" });
      if (!res.ok) throw new Error(await res.text());
      const json = (await res.json()) as { success: boolean; analysis?: ProjectData["analysis"]; concepts?: ProjectData["concepts"] };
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
      toast({ title: "Analysis complete", description: "Your documents have been analyzed" });
    } catch (error) {
      toast({ title: "Analysis failed", description: "Please try again", variant: "destructive" });
    } finally {
      setIsAnalyzing(false);
    }
  }, [projectId, refetch, queryClient]);

  const handleAnalyzeDocuments = useCallback(async () => {
    await runAnalysis();
    await updateProject.mutateAsync({ currentStep: 2 });
  }, [runAnalysis, updateProject]);

  const hasAutoRunAnalysis = useRef(false);
  useEffect(() => {
    if (currentStep !== 2) {
      hasAutoRunAnalysis.current = false;
      return;
    }
    if (!data) return;
    const selectedFiles = data.files.filter((f) => f.selected);
    if (selectedFiles.length === 0) return;
    const selectedIds = selectedFiles.map((f) => f.id).sort().join(",");
    const lastIds = (data.analysis?.lastAnalyzedFileIds ?? "").split(",").filter(Boolean).sort().join(",");
    const needsAnalysis = !data.analysis?.problem || selectedIds !== lastIds;
    if (!needsAnalysis || hasAutoRunAnalysis.current) return;
    hasAutoRunAnalysis.current = true;
    runAnalysis();
  }, [currentStep, data, runAnalysis]);

  const handleSearchPriorArt = async () => {
    setIsSearchingPriorArt(true);
    try {
      await apiRequest("POST", `/api/projects/${projectId}/prior-art/search`);
      await refetch();
      toast({ title: "Prior art search complete" });
    } catch (error) {
      toast({ title: "Search failed", description: "Please try again", variant: "destructive" });
    } finally {
      setIsSearchingPriorArt(false);
    }
  };

  const handleGenerateClaim = async () => {
    setIsGeneratingClaim(true);
    try {
      await apiRequest("POST", `/api/projects/${projectId}/generate-claim`);
      await refetch();
      toast({ title: "Claim generated", description: "Your independent claim has been drafted" });
    } catch (error) {
      toast({ title: "Generation failed", description: "Please try again", variant: "destructive" });
    } finally {
      setIsGeneratingClaim(false);
    }
  };

  const runConceptRecommendation = useCallback(async () => {
    setIsRunningConceptRecommendation(true);
    try {
      await apiRequest("POST", `/api/projects/${projectId}/concept-recommendation`);
      await refetch();
      toast({ title: "Concept recommendation ready", description: "Review the suggested concepts below" });
    } catch (error) {
      toast({ title: "Recommendation failed", description: "Please try again", variant: "destructive" });
      throw error;
    } finally {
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

  const runAbstractionLadder = useCallback(async () => {
    setIsRunningAbstractionLadder(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/abstraction-ladder`, { method: "POST", credentials: "include" });
      if (!res.ok) throw new Error(await res.text());
      const json = (await res.json()) as { success?: boolean; analysis?: ProjectData["analysis"] };
      if (json.analysis) {
        queryClient.setQueryData<ProjectData>(["/api/projects", projectId], (prev) =>
          prev ? { ...prev, analysis: json.analysis ?? prev.analysis } : prev
        );
      }
      await refetch();
      toast({ title: "Abstraction ladder complete", description: "Output saved; view in View data." });
    } catch (error) {
      toast({ title: "Abstraction ladder failed", description: "Please try again", variant: "destructive" });
      throw error;
    } finally {
      setIsRunningAbstractionLadder(false);
    }
  }, [projectId, refetch, queryClient, toast]);

  const handleNext = async () => {
    let nextStep = currentStep + 1;
    
    // From step 1 just advance to step 2; analysis runs automatically when step 2 is shown
    if (currentStep === 1) {
      await updateProject.mutateAsync({ currentStep: 2 });
      return;
    }
    
    // When leaving step 2 (Analysis), run abstraction ladder first (regardless of prior art)
    if (currentStep === 2) {
      await runAbstractionLadder();
      // If prior art is wanted, run prior art search before showing the prior art page
      if (wantsPriorArt) {
        await handleSearchPriorArt();
      }
    }
    
    // When leaving step 3 (Prior Art), run concept recommendation (102/103 check) before step 4
    if (currentStep === 3 && wantsPriorArt) {
      await runConceptRecommendation();
    }

    // Skip prior art if not wanted
    if (!wantsPriorArt && nextStep === 3) {
      nextStep = 4;
    }

    // Generate claim when moving to step 5
    if (nextStep === 5 && !data?.claimDraft?.claimText) {
      await handleGenerateClaim();
    }
    
    await updateProject.mutateAsync({ currentStep: nextStep });
  };

  const handleBack = async () => {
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

  const displayedSteps = wantsPriorArt ? STEPS : STEPS.filter(s => s.id !== 3);

  const canContinue = () => {
    switch (currentStep) {
      case 1:
        return data.files.filter(f => f.selected).length > 0;
      case 2:
        return !!data.analysis?.problem;
      case 3:
        return true;
      case 4:
        return data.concepts.filter(c => c.selected).length > 0;
      default:
        return false;
    }
  };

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
              files={data.files}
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
                  Review and edit the AI-generated analysis. Your changes will be saved automatically.
                </p>
              </div>
              <div className="flex flex-col gap-2 min-w-[200px]">
                <Label className="text-xs font-medium text-muted-foreground flex items-center gap-1">
                  <BrainCircuit className="w-3 h-3" />
                  AI Model Preference
                </Label>
                <Select
                  value={data.project.preferredModel || "openai"}
                  onValueChange={(v) => updateProject.mutate({ preferredModel: v })}
                >
                  <SelectTrigger className="h-9">
                    <SelectValue placeholder="Select AI Model" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="openai">OpenAI GPT-5.2</SelectItem>
                    <SelectItem value="gemini">Google Gemini 3.0</SelectItem>
                  </SelectContent>
                </Select>
              </div>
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

              <Card className="p-4">
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <Label className="font-medium">Prior Art Search</Label>
                    <p className="text-sm text-muted-foreground">
                      Would you like to include a prior art search in your analysis?
                    </p>
                  </div>
                  <Switch
                    checked={wantsPriorArt}
                    onCheckedChange={(checked) => updateProject.mutate({ wantsPriorArt: checked })}
                    data-testid="switch-prior-art"
                  />
                </div>
              </Card>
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
                  Add additional references or run an automated search.
                </p>
              </div>
              <Button
                onClick={handleSearchPriorArt}
                disabled={isSearchingPriorArt}
                data-testid="button-search-prior-art"
              >
                {isSearchingPriorArt ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 mr-2" />
                )}
                AI Search
              </Button>
            </div>

            <PriorArtMatrix
              concepts={data.concepts}
              references={data.priorArtReferences}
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
            <div>
              <h2 className="text-2xl font-bold">Select Core Concepts for Claim</h2>
              <p className="text-muted-foreground mt-1">
                Choose which inventive concepts should be included in your independent claim.
                The selected concepts will define the scope of your patent protection.
              </p>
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

        {/* Step 5: Claim Draft */}
        {currentStep === 5 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold">Independent Claim Draft</h2>
              <p className="text-muted-foreground mt-1">
                Review and edit your AI-generated independent claim. You can refine the language
                or regenerate it with different parameters.
              </p>
            </div>

            <ClaimEditor
              claimText={data.claimDraft?.claimText || ""}
              onSave={handleSaveClaim}
              onRegenerate={handleGenerateClaim}
              isRegenerating={isGeneratingClaim}
              breadth={data.project.claimBreadth || undefined}
              version={data.claimDraft?.version || undefined}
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

          {currentStep < 5 ? (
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
              onClick={() => setLocation("/")}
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
