import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Plus, FileText, Clock, ChevronRight, Trash2, Sparkles, Pencil, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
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
import type { Project } from "@shared/schema";
import { ThemeToggle } from "@/components/theme-toggle";

const STEP_LABELS = [
  "Upload Documents",
  "Analysis",
  "Prior Art",
  "Select Concepts",
  "Claim Draft",
];

function formatDate(date: Date | string): string {
  const d = new Date(date);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function HomePage() {
  const [, setLocation] = useLocation();
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [createAsChatOption, setCreateAsChatOption] = useState(false);
  const [newProjectTitle, setNewProjectTitle] = useState("");
  const [editingProjectId, setEditingProjectId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [showAllSuggestedPartners, setShowAllSuggestedPartners] = useState(false);

  const { data: projects, isLoading } = useQuery<Project[]>({
    queryKey: ["/api/projects"],
  });

  const createProject = useMutation({
    mutationFn: async ({ name, isChatOption }: { name: string; isChatOption: boolean }) => {
      const response = await apiRequest("POST", "/api/projects", {
        name: name.trim() || "Untitled Project",
        isChatOption: !!isChatOption,
      });
      return response.json();
    },
    onSuccess: (project: Project) => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      setCreateDialogOpen(false);
      setCreateAsChatOption(false);
      setNewProjectTitle("");
      setLocation(`/project/${project.id}`);
    },
  });

  const openCreateDialog = (asChatOption = false) => {
    setNewProjectTitle("");
    setCreateAsChatOption(asChatOption);
    setCreateDialogOpen(true);
  };

  const handleCreateProject = () => {
    const title = newProjectTitle.trim();
    if (!title) return;
    createProject.mutate({ name: title, isChatOption: createAsChatOption });
  };

  const updateProject = useMutation({
    mutationFn: async ({ id, name }: { id: number; name: string }) => {
      await apiRequest("PATCH", `/api/projects/${id}`, { name: name.trim() });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      setEditingProjectId(null);
    },
  });

  const deleteProject = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/projects/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      setDeleteId(null);
    },
  });

  const startEditingTitle = (project: Project, e: React.MouseEvent) => {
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
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Patent Claim Drafter</h1>
              <p className="text-sm text-muted-foreground">AI-powered patent drafting assistant</p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6">
        <div className="flex items-center justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl font-bold">Your Projects</h2>
            <p className="text-muted-foreground mt-1">
              Create and manage your patent claim drafting projects
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                onClick={() => setLocation("/suggested-partners-commercial-split")}
                data-testid="button-suggested-partners-commercial-split"
              >
                <Users className="w-4 h-4 mr-2" />
                Suggested Partners (Commercial Application Split)
              </Button>
              <Button
                variant="outline"
                onClick={() => openCreateDialog(true)}
                disabled={createProject.isPending}
                data-testid="button-chat-option"
              >
                Chat Option
              </Button>
              <Button
                onClick={() => openCreateDialog(false)}
                disabled={createProject.isPending}
                data-testid="button-new-project"
              >
                <Plus className="w-4 h-4 mr-2" />
                New Project
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowAllSuggestedPartners((v) => !v)}
                data-testid="button-see-all-suggested-partners"
              >
                {showAllSuggestedPartners ? "See less" : "See All"}
              </Button>
              {showAllSuggestedPartners && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setLocation("/suggested-partners")}
                    data-testid="button-suggested-partners"
                  >
                    <Users className="w-4 h-4 mr-2" />
                    Suggested Partners
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setLocation("/suggested-partners-just-links")}
                    data-testid="button-suggested-partners-just-links"
                  >
                    <Users className="w-4 h-4 mr-2" />
                    Suggested Partners (Just Links)
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setLocation("/suggested-partners-updated-prompt")}
                    data-testid="button-suggested-partners-updated-prompt"
                  >
                    <Users className="w-4 h-4 mr-2" />
                    Suggested Partners (Updated Prompt)
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="grid gap-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        ) : projects && projects.length > 0 ? (
          <div className="space-y-10">
            <div className="grid gap-4">
              {projects.filter((p) => !p.isChatOption).map((project) => (
                <Card
                  key={project.id}
                  className="p-4 hover-elevate cursor-pointer transition-all"
                  onClick={() => setLocation(`/project/${project.id}`)}
                  data-testid={`project-card-${project.id}`}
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
                            data-testid={`input-edit-project-title-${project.id}`}
                          />
                        ) : (
                          <>
                            <h3
                              className="font-semibold truncate cursor-pointer hover:text-primary rounded px-1 -mx-1 min-w-0"
                              onClick={(e) => startEditingTitle(project, e)}
                              title="Click to edit title"
                            >
                              {project.name || "Untitled Project"}
                            </h3>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 flex-shrink-0 text-muted-foreground hover:text-foreground"
                              onClick={(e) => startEditingTitle(project, e)}
                              data-testid={`button-edit-project-title-${project.id}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                          </>
                        )}
                        <Badge variant="secondary" className="text-xs">
                          Step {project.currentStep}/{project.isChatOption ? 6 : 5}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-4 mt-1 text-sm text-muted-foreground">
                        <span>{project.isChatOption && project.currentStep === 6 ? "Chat with Portfolio" : STEP_LABELS[Math.min(project.currentStep - 1, 4)]}</span>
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
                        data-testid={`button-delete-project-${project.id}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                      <ChevronRight className="w-5 h-5 text-muted-foreground" />
                    </div>
                  </div>
                </Card>
              ))}
            </div>

            {projects.some((p) => p.isChatOption) && (
              <section>
                <h3 className="text-lg font-semibold text-foreground mb-4">Chat Option Demo</h3>
                <div className="grid gap-4">
                  {projects.filter((p) => p.isChatOption).map((project) => (
                    <Card
                      key={project.id}
                      className="p-4 hover-elevate cursor-pointer transition-all"
                      onClick={() => setLocation(`/project/${project.id}`)}
                      data-testid={`project-card-${project.id}`}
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
                                data-testid={`input-edit-project-title-${project.id}`}
                              />
                            ) : (
                              <>
                                <h3
                                  className="font-semibold truncate cursor-pointer hover:text-primary rounded px-1 -mx-1 min-w-0"
                                  onClick={(e) => startEditingTitle(project, e)}
                                  title="Click to edit title"
                                >
                                  {project.name || "Untitled Project"}
                                </h3>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 flex-shrink-0 text-muted-foreground hover:text-foreground"
                                  onClick={(e) => startEditingTitle(project, e)}
                                  data-testid={`button-edit-project-title-${project.id}`}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </Button>
                              </>
                            )}
                            <Badge variant="secondary" className="text-xs">
                              Step {project.currentStep}/{project.isChatOption ? 6 : 5}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-4 mt-1 text-sm text-muted-foreground">
                            <span>{project.currentStep === 6 ? "Chat with Portfolio" : STEP_LABELS[Math.min(project.currentStep - 1, 4)]}</span>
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
                            data-testid={`button-delete-project-${project.id}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                          <ChevronRight className="w-5 h-5 text-muted-foreground" />
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : (
          <Card className="p-12 text-center">
            <div className="w-16 h-16 rounded-full bg-primary/10 mx-auto flex items-center justify-center mb-4">
              <FileText className="w-8 h-8 text-primary" />
            </div>
            <h3 className="text-xl font-semibold mb-2">No projects yet</h3>
            <p className="text-muted-foreground mb-6 max-w-md mx-auto">
              Start by creating a new project. You'll be guided through the process of
              drafting your patent claim step by step.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                onClick={() => openCreateDialog(false)}
                disabled={createProject.isPending}
                data-testid="button-create-first-project"
              >
                <Plus className="w-4 h-4 mr-2" />
                Create Your First Project
              </Button>
              <Button
                variant="outline"
                onClick={() => setLocation("/suggested-partners-commercial-split")}
              >
                <Users className="w-4 h-4 mr-2" />
                Suggested Partners (Commercial Application Split)
              </Button>
              <Button
                variant="outline"
                onClick={() => openCreateDialog(true)}
                disabled={createProject.isPending}
              >
                Chat Option
              </Button>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowAllSuggestedPartners((v) => !v)}
              >
                {showAllSuggestedPartners ? "See less" : "See All"}
              </Button>
              {showAllSuggestedPartners && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setLocation("/suggested-partners")}
                  >
                    <Users className="w-4 h-4 mr-2" />
                    Suggested Partners
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setLocation("/suggested-partners-just-links")}
                  >
                    <Users className="w-4 h-4 mr-2" />
                    Suggested Partners (Just Links)
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setLocation("/suggested-partners-updated-prompt")}
                  >
                    <Users className="w-4 h-4 mr-2" />
                    Suggested Partners (Updated Prompt)
                  </Button>
                </>
              )}
            </div>
          </Card>
        )}

        <Dialog open={createDialogOpen} onOpenChange={(open) => { setCreateDialogOpen(open); if (!open) setCreateAsChatOption(false); }}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{createAsChatOption ? "New Chat Option Project" : "New Project"}</DialogTitle>
              <DialogDescription>
                {createAsChatOption
                  ? "Same steps as a new project, plus a final step to chat with your portfolio. Enter a title."
                  : "Enter a title for your project. You can change it later on the upload step."}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="project-title">Project title</Label>
                <Input
                  id="project-title"
                  placeholder="e.g. Smart Thermostat Invention"
                  value={newProjectTitle}
                  onChange={(e) => setNewProjectTitle(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleCreateProject()}
                  data-testid="input-new-project-title"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setCreateDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={handleCreateProject}
                disabled={!newProjectTitle.trim() || createProject.isPending}
                data-testid="button-create-project-submit"
              >
                {createProject.isPending ? "Creating…" : "Create Project"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete project?</AlertDialogTitle>
              <AlertDialogDescription>
                This action cannot be undone. All documents, analysis results, and claim drafts
                will be permanently deleted.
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
