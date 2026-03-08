import { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRoute, useLocation } from "wouter";
import { ArrowLeft, FileCheck, Loader2, Search, ExternalLink, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { OfficeResponseProject, OfficeResponseFile } from "@shared/schema";

interface PriorArtItem {
  is_patent: boolean;
  patent_number: string | null;
  reference_link: string;
  reference_title: string;
  reference_summary: string;
}

export default function OfficeActionResponseExtractPage() {
  const [, params] = useRoute("/office-action-response/:id/extract");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [isExtracting, setIsExtracting] = useState(false);
  const [priorArt, setPriorArt] = useState<PriorArtItem[] | null>(null);

  const id = params?.id ? parseInt(params.id, 10) : NaN;
  const validId = !isNaN(id) && id > 0;

  const { data: project, isLoading, error } = useQuery<OfficeResponseProject>({
    queryKey: [`/api/office-response-projects/${id}`],
    enabled: validId,
  });

  const { data: files = [] } = useQuery<OfficeResponseFile[]>({
    queryKey: [`/api/office-response-projects/${id}/files?documentType=office_action`],
    enabled: validId,
  });

  const handleExtractPriorArt = useCallback(async () => {
    if (!validId) return;
    setIsExtracting(true);
    setPriorArt(null);
    try {
      const res = await fetch(`/api/office-response-projects/${id}/extract-prior-art`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: data.error || "Extract prior art failed", variant: "destructive" });
        return;
      }
      const list = Array.isArray(data.prior_art) ? data.prior_art : [];
      setPriorArt(list);
      queryClient.invalidateQueries({ queryKey: [`/api/office-response-projects/${id}`] });
      toast({ title: `Extracted ${list.length} prior art reference(s)` });
    } catch {
      toast({ title: "Request failed", variant: "destructive" });
    } finally {
      setIsExtracting(false);
    }
  }, [id, validId, toast]);

  const hasReadableFiles = files.some(
    (f) =>
      f.content?.trim() &&
      !f.content.startsWith("[Could not extract text:") &&
      !f.content.startsWith("[Unsupported file type:")
  );

  /** Persisted from server, or just-extracted from this session. */
  const priorArtList = (priorArt !== null ? priorArt : project?.extractedPriorArt) ?? [];
  const showPriorArtSection = priorArt !== null || (project?.extractedPriorArt != null);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLocation(`/office-action-response/${id}`)}
              className="flex-shrink-0"
              aria-label="Back to upload"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
              <FileCheck className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Office Action Response</h1>
              <p className="text-sm text-muted-foreground">
                {project?.name ?? "Office Response Project"} — Extract prior art
              </p>
            </div>
          </div>
          <ThemeToggle />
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
              <h2 className="text-2xl font-bold">Extract prior art (GPT 5.2 + web search)</h2>
              <p className="text-muted-foreground mt-1">
                Run GPT 5.2 with web search on your office action document. The model will extract every prior art reference used to reject claims, verify patent numbers on patents.google.com, and return structured data. This can take several minutes.
              </p>
            </div>

            {files.length === 0 ? (
              <Card className="p-6">
                <p className="text-muted-foreground mb-4">No files uploaded yet. Upload your office action document on the previous page first.</p>
                <Button variant="outline" onClick={() => setLocation(`/office-action-response/${id}`)}>
                  Back to upload
                </Button>
              </Card>
            ) : !hasReadableFiles ? (
              <Card className="p-6">
                <p className="text-amber-600 dark:text-amber-500 mb-4">
                  No readable text in selected files. Go back and ensure at least one file has extractable text (e.g. text-based PDF or Word).
                </p>
                <Button variant="outline" onClick={() => setLocation(`/office-action-response/${id}`)}>
                  Back to upload
                </Button>
              </Card>
            ) : (
              <>
                <Card className="p-6 space-y-4">
                  <p className="text-sm text-muted-foreground">
                    Using {files.filter((f) => f.selected).length || files.length} file(s) from your project.
                  </p>
                  <Button
                    onClick={handleExtractPriorArt}
                    disabled={isExtracting}
                    variant="default"
                  >
                    {isExtracting ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Extracting prior art…
                      </>
                    ) : (
                      <>
                        <Search className="w-4 h-4 mr-2" />
                        Extract prior art
                      </>
                    )}
                  </Button>
                </Card>

                {showPriorArtSection && (
                  <div className="space-y-4">
                    <p className="font-medium text-muted-foreground">
                      Prior art references ({priorArtList.length})
                    </p>
                    {priorArtList.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No prior art references found in the document.</p>
                    ) : (
                      <div className="space-y-3">
                        {priorArtList.map((ref, i) => (
                          <Card key={i} className="p-4 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-medium text-muted-foreground uppercase">
                                {ref.is_patent ? "Patent" : "Non-patent"}
                              </span>
                              {ref.reference_link && (
                                <a
                                  href={ref.reference_link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary text-sm inline-flex items-center gap-1 hover:underline"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  Open
                                </a>
                              )}
                            </div>
                            <p className="font-medium">
                              {ref.is_patent && ref.patent_number
                                ? `${ref.patent_number}: ${ref.reference_title || "(No title)"}`
                                : (ref.reference_title || "(No title)")}
                            </p>
                            {ref.reference_summary && (
                              <p className="text-sm text-muted-foreground">{ref.reference_summary}</p>
                            )}
                          </Card>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col items-start gap-2 pt-2">
                  <Button
                    onClick={() => setLocation(`/office-action-response/${id}/filed-application`)}
                    variant="default"
                  >
                    Continue
                    <ChevronRight className="w-4 h-4 ml-2" />
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
