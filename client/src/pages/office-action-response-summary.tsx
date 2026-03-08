import { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRoute, useLocation } from "wouter";
import ReactMarkdown from "react-markdown";
import { ArrowLeft, FileText, Loader2, RefreshCw, ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { OfficeResponseProject } from "@shared/schema";

/** Prose-friendly class for the summary so headings, lists, and links look good. */
const summaryProseClass =
  "prose prose-sm sm:prose-base dark:prose-invert max-w-none pt-4 border-t " +
  "prose-headings:font-semibold prose-h2:mt-8 prose-h2:mb-3 prose-h2:text-lg prose-h2:border-b prose-h2:pb-1 " +
  "prose-h3:mt-6 prose-h3:mb-2 prose-h3:text-base " +
  "prose-p:my-2 prose-ul:my-2 prose-li:my-0.5 " +
  "prose-a:text-primary prose-a:underline hover:prose-a:no-underline prose-strong:font-semibold " +
  "prose-hr:my-6 prose-hr:border-border";

export default function OfficeActionResponseSummaryPage() {
  const [, params] = useRoute("/office-action-response/:id/summary");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [isGenerating, setIsGenerating] = useState(false);
  const [claimsExpanded, setClaimsExpanded] = useState(false);

  const id = params?.id ? parseInt(params.id, 10) : NaN;
  const validId = !isNaN(id) && id > 0;

  const { data: project, isLoading, error } = useQuery<OfficeResponseProject>({
    queryKey: [`/api/office-response-projects/${id}`],
    enabled: validId,
  });

  const handleGenerateSummary = useCallback(async () => {
    if (!validId) return;
    setIsGenerating(true);
    try {
      const res = await fetch(`/api/office-response-projects/${id}/summary`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: data.error || "Failed to generate summary", variant: "destructive" });
        return;
      }
      queryClient.invalidateQueries({ queryKey: [`/api/office-response-projects/${id}`] });
      toast({ title: "Summary generated" });
    } catch {
      toast({ title: "Request failed", variant: "destructive" });
    } finally {
      setIsGenerating(false);
    }
  }, [id, validId, toast]);

  const summary = project?.officeResponseSummary;
  const claimsAsFiled = project?.claimsAsFiled;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLocation(`/office-action-response/${id}/filed-application`)}
              className="flex-shrink-0"
              aria-label="Back to filed application"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
              <FileText className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Office Action Response</h1>
              <p className="text-sm text-muted-foreground">
                {project?.name ?? "Office Response Project"} — Summary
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
              <h2 className="text-2xl font-bold">High-level summary</h2>
              <p className="text-muted-foreground mt-1">
                Generate a summary of which claims were accepted (if any) and why blocks of claims were rejected, with hyperlinks to the prior art references. Uses Gemini 3.1 Pro with your office action, filed application, and extracted prior art — no web search.
              </p>
            </div>

            <Collapsible open={claimsExpanded} onOpenChange={setClaimsExpanded} defaultOpen={false}>
              <Card className="border-muted">
                <CollapsibleTrigger asChild>
                  <button
                    type="button"
                    className="w-full p-4 text-left flex items-center justify-between gap-2 hover:bg-muted/50 transition-colors rounded-lg"
                  >
                    <span className="font-medium">Claims as Filed</span>
                    {claimsExpanded ? (
                      <ChevronDown className="w-4 h-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="w-4 h-4 shrink-0 text-muted-foreground" />
                    )}
                  </button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="px-4 pb-4 pt-0 border-t">
                    <pre className="text-sm text-muted-foreground whitespace-pre-wrap font-sans mt-3 overflow-x-auto max-h-[60vh] overflow-y-auto rounded bg-muted/30 p-4">
                      {claimsAsFiled || "No claims extracted. Generate the summary to extract claims from the filed application."}
                    </pre>
                  </div>
                </CollapsibleContent>
              </Card>
            </Collapsible>

            <Card className="p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  onClick={handleGenerateSummary}
                  disabled={isGenerating}
                  variant="default"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Generating summary…
                    </>
                  ) : summary ? (
                    <>
                      <RefreshCw className="w-4 h-4 mr-2" />
                      Regenerate summary
                    </>
                  ) : (
                    <>
                      <FileText className="w-4 h-4 mr-2" />
                      Generate summary
                    </>
                  )}
                </Button>
              </div>

              {summary ? (
                <div className={summaryProseClass}>
                  <ReactMarkdown
                    components={{
                      a: ({ href, children }) => (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary underline hover:no-underline"
                        >
                          {children}
                        </a>
                      ),
                    }}
                  >
                    {summary}
                  </ReactMarkdown>
                </div>
              ) : !isGenerating ? (
                <p className="text-muted-foreground text-sm">
                  No summary yet. Click &quot;Generate summary&quot; to run the model.
                </p>
              ) : null}
            </Card>

            <div className="flex flex-col items-start gap-2 pt-2">
              <Button
                onClick={() => setLocation(`/office-action-response/${id}/invention-context`)}
                variant="default"
              >
                Continue
                <ChevronRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
