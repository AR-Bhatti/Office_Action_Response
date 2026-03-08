import { useCallback, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRoute, useLocation } from "wouter";
import { ArrowLeft, FileCheck, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";
import { FileUpload } from "@/components/file-upload";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { OfficeResponseProject, OfficeResponseFile } from "@shared/schema";

export default function OfficeActionResponseProjectPage() {
  const [, params] = useRoute("/office-action-response/:id");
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
    queryKey: [`/api/office-response-projects/${id}/files?documentType=office_action`],
    enabled: validId,
  });

  const hasReadableFiles = files.some(
    (f) =>
      f.content?.trim() &&
      !f.content.startsWith("[Could not extract text:") &&
      !f.content.startsWith("[Unsupported file type:")
  );

  const handleUploadFiles = useCallback(
    async (fileList: FileList) => {
      if (!validId) return;
      setIsUploading(true);
      try {
        const formData = new FormData();
        for (let i = 0; i < fileList.length; i++) {
          formData.append("files", fileList[i]);
        }
        const res = await fetch(`/api/office-response-projects/${id}/files`, {
          method: "POST",
          body: formData,
        });
        if (!res.ok) throw new Error(await res.text());
        queryClient.invalidateQueries({ queryKey: [`/api/office-response-projects/${id}/files?documentType=office_action`] });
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
      queryClient.invalidateQueries({ queryKey: [`/api/office-response-projects/${id}/files`] });
    },
    [id, validId]
  );

  const handleDeleteFile = useCallback(
    async (fileId: number) => {
      if (!validId) return;
      await apiRequest("DELETE", `/api/office-response-projects/${id}/files/${fileId}`);
      queryClient.invalidateQueries({ queryKey: [`/api/office-response-projects/${id}/files`] });
    },
    [id, validId]
  );

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLocation("/office-action-response")}
              className="flex-shrink-0"
              aria-label="Back to Office Action Response"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
              <FileCheck className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Office Action Response</h1>
              <p className="text-sm text-muted-foreground">
                {project?.name ?? "Office Response Project"}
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
              <h2 className="text-2xl font-bold">Upload Your Office Action Document</h2>
              <p className="text-muted-foreground mt-1">
                Upload the office action (PDF, Word, or other document) you want to respond to.
                You can upload multiple files; select which ones to use for the response.
              </p>
            </div>

            <FileUpload
              files={[...files].map((f) => ({ ...f, selected: f.selected ?? true })).sort((a, b) => a.id - b.id)}
              onUpload={handleUploadFiles}
              onToggleSelect={handleToggleFileSelect}
              onDelete={handleDeleteFile}
              isUploading={isUploading}
            />

            {files.length > 0 && (
              <div className="flex flex-col items-start gap-2">
                <Button
                  onClick={() => setLocation(`/office-action-response/${id}/summary`)}
                  disabled={!hasReadableFiles}
                  variant="default"
                >
                  Continue
                  <ChevronRight className="w-4 h-4 ml-2" />
                </Button>
                {!hasReadableFiles && (
                  <p className="text-sm text-amber-600 dark:text-amber-500">
                    Upload a file with extractable text (e.g. text-based PDF or Word) to continue.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
