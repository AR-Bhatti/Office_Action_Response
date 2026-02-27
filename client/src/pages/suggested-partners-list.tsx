import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Plus, FileText, Clock, ChevronRight, Trash2, Sparkles, Pencil, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { SuggestedPartnerProject } from "@shared/schema";
import { ThemeToggle } from "@/components/theme-toggle";
import { useSuggestedPartnersMode } from "@/hooks/use-suggested-partners-mode";

function formatDate(date: Date | string): string {
  const d = new Date(date);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function SuggestedPartnersListPage() {
  const [location, setLocation] = useLocation();
  const { basePath, apiPrefix, title } = useSuggestedPartnersMode();
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newProjectTitle, setNewProjectTitle] = useState("");
  const [editingProjectId, setEditingProjectId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  const { data: projects, isLoading } = useQuery<SuggestedPartnerProject[]>({
    queryKey: [apiPrefix],
  });

  const createProject = useMutation({
    mutationFn: async (name: string) => {
      const response = await apiRequest("POST", apiPrefix, {
        name: name.trim() || "Untitled Suggested Partner",
      });
      return response.json();
    },
    onSuccess: (project: SuggestedPartnerProject) => {
      queryClient.invalidateQueries({ queryKey: [apiPrefix] });
      setCreateDialogOpen(false);
      setNewProjectTitle("");
      setLocation(`${basePath}/${project.id}`);
    },
  });

  const openCreateDialog = () => {
    setNewProjectTitle("");
    setCreateDialogOpen(true);
  };

  const handleCreateProject = () => {
    createProject.mutate(newProjectTitle.trim() || "Untitled Suggested Partner");
  };

  const updateProject = useMutation({
    mutationFn: async ({ id, name }: { id: number; name: string }) => {
      await apiRequest("PATCH", `${apiPrefix}/${id}`, { name: name.trim() });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [apiPrefix] });
      setEditingProjectId(null);
    },
  });

  const deleteProject = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `${apiPrefix}/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [apiPrefix] });
      setDeleteId(null);
    },
  });

  const startEditingTitle = (project: SuggestedPartnerProject, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingProjectId(project.id);
    setEditingTitle(project.name || "");
  };

  const saveEditingTitle = (projectId: number) => {
    const name = editingTitle.trim();
    if (name) {
      updateProject.mutate({ id: projectId, name });
    } else {
      setEditingProjectId(null);
    }
  };

  const cancelEditingTitle = () => {
    setEditingProjectId(null);
    setEditingTitle("");
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLocation("/")}
              className="flex-shrink-0"
              aria-label="Back to home"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold">{title}</h1>
              <p className="text-sm text-muted-foreground">Disclosure summary and commercial applications</p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6">
        <div className="flex items-center justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl font-bold">Suggested Partner Projects</h2>
            <p className="text-muted-foreground mt-1">
              Create projects with disclosure summaries and commercial applications, then run partner-finding prompts.
            </p>
          </div>
          <Button
            onClick={openCreateDialog}
            disabled={createProject.isPending}
            data-testid="button-new-suggested-partner"
          >
            <Plus className="w-4 h-4 mr-2" />
            New Project
          </Button>
        </div>

        {isLoading ? (
          <div className="grid gap-4">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="h-24 animate-pulse bg-muted/50" />
            ))}
          </div>
        ) : projects && projects.length > 0 ? (
          <div className="grid gap-4">
            {projects.map((project) => (
              <Card
                key={project.id}
                className="p-4 hover:bg-muted/50 cursor-pointer transition-all"
                onClick={() => {
                  const target = `${basePath}/${project.id}`;
                  console.log("[SuggestedPartnersList] card click", { projectId: project.id, basePath, target, currentLocation: location });
                  setLocation(target);
                }}
                data-testid={`suggested-partner-card-${project.id}`}
              >
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                    <FileText className="w-6 h-6 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      {editingProjectId === project.id ? (
                        <Input
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onBlur={() => saveEditingTitle(project.id)}
                          onKeyDown={(e) => {
                            e.stopPropagation();
                            if (e.key === "Enter") saveEditingTitle(project.id);
                            if (e.key === "Escape") cancelEditingTitle();
                          }}
                          onClick={(e) => e.stopPropagation()}
                          className="h-8 max-w-[240px] font-semibold"
                          autoFocus
                        />
                      ) : (
                        <>
                          <h3
                            className="font-semibold truncate cursor-pointer hover:text-primary rounded px-1 -mx-1 min-w-0"
                            onClick={(e) => startEditingTitle(project, e)}
                            title="Click to edit title"
                          >
                            {project.name || "Untitled Suggested Partner"}
                          </h3>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 flex-shrink-0 text-muted-foreground hover:text-foreground"
                            onClick={(e) => startEditingTitle(project, e)}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-4 mt-1 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {formatDate(project.updatedAt)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteId(project.id);
                      }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                    <ChevronRight className="w-5 h-5 text-muted-foreground" />
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="p-12 text-center">
            <div className="w-16 h-16 rounded-full bg-primary/10 mx-auto flex items-center justify-center mb-4">
              <FileText className="w-8 h-8 text-primary" />
            </div>
            <h3 className="text-xl font-semibold mb-2">No suggested partner projects yet</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Create a project to enter a disclosure summary and commercial applications, then run Gemini, Perplexity, and GPT prompts.
            </p>
            <Button
              onClick={openCreateDialog}
              disabled={createProject.isPending}
              data-testid="button-create-first-suggested-partner"
            >
              <Plus className="w-4 h-4 mr-2" />
              Create Your First Project
            </Button>
          </Card>
        )}

        <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>New Suggested Partner Project</DialogTitle>
              <DialogDescription>
                Enter a title for your project. You will then add a disclosure summary and commercial applications.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="sp-project-title">Project title</Label>
                <Input
                  id="sp-project-title"
                  placeholder="e.g. IoT Sensor Partnership"
                  value={newProjectTitle}
                  onChange={(e) => setNewProjectTitle(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleCreateProject()}
                  data-testid="input-new-sp-project-title"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleCreateProject}
                disabled={createProject.isPending}
                data-testid="button-create-sp-project-submit"
              >
                {createProject.isPending ? "Creating…" : "Create Project"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this suggested partner project?</AlertDialogTitle>
              <AlertDialogDescription>
                This action cannot be undone. The disclosure summary and commercial applications will be permanently deleted.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => deleteId && deleteProject.mutate(deleteId)}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </main>
    </div>
  );
}
