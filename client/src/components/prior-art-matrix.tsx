import { useState } from "react";
import { Plus, ExternalLink, FileText, BookOpen, Check, X, HelpCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface Concept {
  id: number;
  title: string;
}

interface PriorArtReference {
  id: number;
  referenceType: string;
  referenceId?: string | null;
  title: string;
  description?: string | null;
  selected: boolean;
}

interface MatrixEntry {
  referenceId: number;
  conceptId: number;
  status: "taught" | "not_taught" | "partially_taught" | "unknown";
}

interface PriorArtMatrixProps {
  concepts: Concept[];
  references: PriorArtReference[];
  matrix: MatrixEntry[];
  onAddReference: (type: string, title: string, referenceId?: string) => void;
  onDeleteReference: (id: number) => void;
  onToggleReference: (id: number, selected: boolean) => void;
  className?: string;
}

function StatusIcon({ status }: { status: string }) {
  switch (status) {
    case "taught":
      return (
        <div className="w-8 h-8 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
          <Check className="w-5 h-5 text-green-600 dark:text-green-400" />
        </div>
      );
    case "not_taught":
      return (
        <div className="w-8 h-8 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
          <X className="w-5 h-5 text-red-500 dark:text-red-400" />
        </div>
      );
    case "partially_taught":
      return (
        <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
          <HelpCircle className="w-5 h-5 text-amber-500 dark:text-amber-400" />
        </div>
      );
    default:
      return (
        <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
          <HelpCircle className="w-5 h-5 text-muted-foreground" />
        </div>
      );
  }
}

function ReferenceIcon({ type }: { type: string }) {
  switch (type) {
    case "patent":
      return <BookOpen className="w-4 h-4 text-primary" />;
    case "article":
      return <ExternalLink className="w-4 h-4 text-green-600" />;
    default:
      return <FileText className="w-4 h-4 text-orange-500" />;
  }
}

export function PriorArtMatrix({
  concepts,
  references,
  matrix,
  onAddReference,
  onDeleteReference,
  onToggleReference,
  className,
}: PriorArtMatrixProps) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [newType, setNewType] = useState("patent");
  const [newTitle, setNewTitle] = useState("");
  const [newReferenceId, setNewReferenceId] = useState("");

  const handleAdd = () => {
    if (newTitle.trim()) {
      onAddReference(newType, newTitle.trim(), newReferenceId.trim() || undefined);
      setNewTitle("");
      setNewReferenceId("");
      setNewType("patent");
      setIsDialogOpen(false);
    }
  };

  const getStatus = (referenceId: number, conceptId: number): string => {
    const entry = matrix.find((m) => m.referenceId === referenceId && m.conceptId === conceptId);
    return entry?.status || "unknown";
  };

  // Always display references in creation order (id = most similar first); toggling Primary Reference must not change row order
  const sortedReferences = [...references].sort((a, b) => a.id - b.id);

  return (
    <div className={cn("space-y-4", className)}>
      <Card className="overflow-hidden">
        <div className="p-4 border-b flex items-center justify-between gap-4">
          <div>
            <h3 className="font-semibold">Anticipation & Obviousness Matrix</h3>
            <p className="text-sm text-muted-foreground mt-0.5">
              Shows which references teach each inventive concept
            </p>
          </div>
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-add-reference">
                <Plus className="w-4 h-4 mr-2" />
                Add Reference
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Prior Art Reference</DialogTitle>
                <DialogDescription>
                  Add a patent, article, or file as a prior art reference
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>Reference Type</Label>
                  <Select value={newType} onValueChange={setNewType}>
                    <SelectTrigger data-testid="select-reference-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="patent">Patent</SelectItem>
                      <SelectItem value="article">Article/URL</SelectItem>
                      <SelectItem value="file">File</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Title</Label>
                  <Input
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder={
                      newType === "patent"
                        ? "e.g., Vibration Dampening System"
                        : newType === "article"
                          ? "e.g., High Temp Alloys in Industrial Machinery"
                          : "Enter file description"
                    }
                    data-testid="input-reference-title"
                  />
                </div>
                <div className="space-y-2">
                  <Label>
                    {newType === "patent"
                      ? "Patent Number"
                      : newType === "article"
                        ? "URL"
                        : "Filename"}
                  </Label>
                  <Input
                    value={newReferenceId}
                    onChange={(e) => setNewReferenceId(e.target.value)}
                    placeholder={
                      newType === "patent"
                        ? "e.g., US-9876543-B2"
                        : newType === "article"
                          ? "https://..."
                          : "Upload file"
                    }
                    data-testid="input-reference-id"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handleAdd} data-testid="button-confirm-add-reference">
                  Add Reference
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {sortedReferences.length > 0 && concepts.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/30">
                  <th className="p-4 font-medium text-sm text-center min-w-[100px]">Primary Reference</th>
                  <th className="p-4 font-medium text-sm text-center w-64">Reference</th>
                  {concepts.map((concept) => (
                    <th key={concept.id} className="p-4 font-medium text-sm text-center min-w-[120px]">
                      <div className="line-clamp-2">{concept.title}</div>
                    </th>
                  ))}
                  <th className="p-4 w-20"></th>
                </tr>
              </thead>
              <tbody>
                {sortedReferences.map((ref) => (
                  <tr
                    key={ref.id}
                    className={cn(
                      "border-b last:border-0 transition-colors",
                      ref.selected ? "bg-card" : "bg-muted/20"
                    )}
                    data-testid={`reference-row-${ref.id}`}
                  >
                    <td className="p-4">
                      <div className="flex items-center justify-center gap-2">
                        <span className={cn("text-xs font-medium", !ref.selected && "text-muted-foreground")}>No</span>
                        <Switch
                          checked={ref.selected}
                          onCheckedChange={(checked) => onToggleReference(ref.id, checked)}
                          data-testid={`toggle-reference-${ref.id}`}
                        />
                        <span className={cn("text-xs font-medium", ref.selected && "text-primary")}>Yes</span>
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <ReferenceIcon type={ref.referenceType} />
                          {ref.referenceId && (
                            ref.referenceType === "patent" ? (
                              <a
                                href={ref.referenceId.startsWith("http") ? ref.referenceId : `https://patents.google.com/patent/${encodeURIComponent(ref.referenceId)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary font-medium text-sm hover:underline"
                              >
                                {ref.referenceId}
                              </a>
                            ) : (
                              <span className="text-primary font-medium text-sm">
                                {ref.referenceId}
                              </span>
                            )
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {ref.title}
                        </p>
                      </div>
                    </td>
                    {concepts.map((concept) => (
                      <td key={concept.id} className="p-4 text-center">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div className="flex justify-center">
                              <StatusIcon status={getStatus(ref.id, concept.id)} />
                            </div>
                          </TooltipTrigger>
                          <TooltipContent>
                            {getStatus(ref.id, concept.id) === "taught" && "Explicitly taught"}
                            {getStatus(ref.id, concept.id) === "not_taught" && "Not taught"}
                            {getStatus(ref.id, concept.id) === "partially_taught" && "Partially taught"}
                            {getStatus(ref.id, concept.id) === "unknown" && "Not analyzed"}
                          </TooltipContent>
                        </Tooltip>
                      </td>
                    ))}
                    <td className="p-4">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => onDeleteReference(ref.id)}
                        data-testid={`button-delete-reference-${ref.id}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-12 text-center">
            <div className="w-16 h-16 rounded-full bg-muted mx-auto flex items-center justify-center mb-4">
              <BookOpen className="w-8 h-8 text-muted-foreground" />
            </div>
            <h4 className="font-medium mb-1">No prior art references yet</h4>
            <p className="text-sm text-muted-foreground mb-4">
              Add patent numbers, articles, or files to analyze against your inventive concepts
            </p>
          </div>
        )}
      </Card>

      <div className="flex items-center gap-6 text-sm text-muted-foreground">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
            <Check className="w-3.5 h-3.5 text-green-600 dark:text-green-400" />
          </div>
          <span>Taught</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
            <X className="w-3.5 h-3.5 text-red-500 dark:text-red-400" />
          </div>
          <span>Not Taught</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
            <HelpCircle className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
          </div>
          <span>Partially Taught</span>
        </div>
      </div>
    </div>
  );
}
