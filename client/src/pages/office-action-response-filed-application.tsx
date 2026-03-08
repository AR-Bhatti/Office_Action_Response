import { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRoute, useLocation } from "wouter";
import { ArrowLeft, FileCheck, AlertCircle, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";
import { FileUpload } from "@/components/file-upload";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { OfficeResponseProject, OfficeResponseFile } from "@shared/schema";

const FILES_QUERY = (id: number) => `/api/office-response-projects/${id}/files?documentType=filed_application`;

function contentCouldNotBeExtracted(content: string | null | undefined): boolean {
  if (!content?.trim()) return false;
  return (
    content.startsWith("[Could not extract text:") ||
    content.startsWith("[Unsupported file type:")
  );
}

export default function OfficeActionResponseFiledApplicationPage() {
  const [, params] = useRoute("/office-action-response/:id/filed-application");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [isUploading, setIsUploading] = useState(false);

  const id = params?.id ? parseInt(params.id, 10) : NaN;
  const validId = !isNaN(id) && id > 0;

  const { data: project, isLoading, error } = useQuery<OfficeResponseProject>({
    queryKey: [`/api/office-response-projects/${id}`],
    enabled: validId,
  });

  const { data: files = [] } = useQuery<OfficeResponseFile[]>({
    queryKey: [FILES_QUERY(id)],
    enabled: validId,
  });

  const handleUploadFiles = useCallback(
    async (fileList: FileList) => {
      if (!validId) return;
      setIsUploading(true);
      try {
        const formData = new FormData();
        formData.append("documentType", "filed_application");
        for (let i = 0; i < fileList.length; i++) {
          formData.append("files", fileList[i]);
        }
        const res = await fetch(`/api/office-response-projects/${id}/files`, {
          method: "POST",
          body: formData,
        });
        if (!res.ok) throw new Error(await res.text());
        queryClient.invalidateQueries({ queryKey: [FILES_QUERY(id)] });
        toast({ title: "Files uploaded successfully" });
      } catch {
        toast({ title: "Upload failed", description: "Please try again", variant: "destructive" });
      } finally {
        setIsUploading(false);
      }
    },
    [id, validId, toast]
  );

  const handleToggleFileSelect = useCallback(
    async (fileId: number, selected: boolean) => {
      if (!validId) return;
      await apiRequest("PATCH", `/api/office-response-projects/${id}/files/${fileId}`, { selected });
      queryClient.invalidateQueries({ queryKey: [FILES_QUERY(id)] });
    },
    [id, validId]
  );

  const handleDeleteFile = useCallback(
    async (fileId: number) => {
      if (!validId) return;
      await apiRequest("DELETE", `/api/office-response-projects/${id}/files/${fileId}`);
      queryClient.invalidateQueries({ queryKey: [FILES_QUERY(id)] });
    },
    [id, validId]
  );

  const filesWithExtractionIssue = files.filter((f) => contentCouldNotBeExtracted(f.content));

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLocation(`/office-action-response/${id}/extract`)}
              className="flex-shrink-0"
              aria-label="Back to extract prior art"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
              <FileCheck className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Office Action Response</h1>
              <p className="text-sm text-muted-foreground">
                {project?.name ?? "Office Response Project"} — Filed Application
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
              <h2 className="text-2xl font-bold">Upload Filed Application</h2>
              <p className="text-muted-foreground mt-1">
                Upload the filed application document (e.g. the patent application as filed). PDF, Word, or other supported formats.
              </p>
            </div>

            <FileUpload
              files={[...files].map((f) => ({ ...f, selected: f.selected ?? true })).sort((a, b) => a.id - b.id)}
              onUpload={handleUploadFiles}
              onToggleSelect={handleToggleFileSelect}
              onDelete={handleDeleteFile}
              isUploading={isUploading}
            />

            {filesWithExtractionIssue.length > 0 && (
              <Card className="p-4 border-amber-500/50 bg-amber-500/5">
                <div className="flex gap-3">
                  <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-medium text-amber-800 dark:text-amber-200">
                      Content could not be extracted from {filesWithExtractionIssue.length} file(s)
                    </p>
                    <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                      Text could not be extracted from the uploaded PDF or document. This can happen with image-only PDFs, scanned documents, or unsupported formats. You may need to use a different file or run OCR on the document first.
                    </p>
                    <ul className="text-sm text-amber-700 dark:text-amber-300 mt-2 list-disc list-inside">
                      {filesWithExtractionIssue.map((f) => (
                        <li key={f.id}>{f.originalName}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </Card>
            )}

            <div className="flex flex-col items-start gap-2 pt-2">
              <Button
                onClick={() => setLocation(`/office-action-response/${id}/summary`)}
                variant="default"
              >
                Continue to summary
                <ChevronRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
