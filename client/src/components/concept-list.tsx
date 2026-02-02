import { useState } from "react";
import { Plus, Pencil, Trash2, Check, X, GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

interface Concept {
  id: number;
  title: string;
  description?: string | null;
  selected: boolean;
}

interface ConceptListProps {
  concepts: Concept[];
  onAdd?: (title: string, description?: string) => void;
  onEdit?: (id: number, title: string, description?: string) => void;
  onDelete?: (id: number) => void;
  onToggleSelect?: (id: number, selected: boolean) => void;
  showSelection?: boolean;
  className?: string;
}

export function ConceptList({
  concepts,
  onAdd,
  onEdit,
  onDelete,
  onToggleSelect,
  showSelection = false,
  className,
}: ConceptListProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");

  const handleAdd = () => {
    if (newTitle.trim() && onAdd) {
      onAdd(newTitle.trim(), newDescription.trim() || undefined);
      setNewTitle("");
      setNewDescription("");
      setIsAdding(false);
    }
  };

  const startEdit = (concept: Concept) => {
    setEditingId(concept.id);
    setEditTitle(concept.title);
    setEditDescription(concept.description || "");
  };

  const handleEdit = () => {
    if (editingId && editTitle.trim() && onEdit) {
      onEdit(editingId, editTitle.trim(), editDescription.trim() || undefined);
      setEditingId(null);
    }
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditTitle("");
    setEditDescription("");
  };

  return (
    <div className={cn("space-y-3", className)}>
      {concepts.map((concept, index) => (
        <Card
          key={concept.id}
          className={cn(
            "p-4 transition-colors",
            showSelection && concept.selected && "bg-primary/5 border-primary/20"
          )}
          data-testid={`concept-item-${concept.id}`}
        >
          {editingId === concept.id ? (
            <div className="space-y-3">
              <Input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="Concept title"
                autoFocus
                data-testid={`input-edit-concept-title-${concept.id}`}
              />
              <Textarea
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="Description (optional)"
                className="resize-none min-h-[60px]"
                data-testid={`input-edit-concept-desc-${concept.id}`}
              />
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={handleEdit} data-testid={`button-save-concept-${concept.id}`}>
                  <Check className="w-3 h-3 mr-1" />
                  Save
                </Button>
                <Button size="sm" variant="outline" onClick={cancelEdit}>
                  <X className="w-3 h-3 mr-1" />
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3">
              {showSelection && (
                <Checkbox
                  checked={concept.selected}
                  onCheckedChange={(checked) => onToggleSelect?.(concept.id, checked === true)}
                  className="mt-1"
                  data-testid={`checkbox-concept-${concept.id}`}
                />
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-medium flex items-center justify-center flex-shrink-0">
                    {index + 1}
                  </span>
                  <h4 className="font-medium">{concept.title}</h4>
                </div>
                {concept.description && (
                  <p className="text-sm text-muted-foreground mt-1 ml-8">{concept.description}</p>
                )}
              </div>
              {(onEdit || onDelete) && (
                <div className="flex items-center gap-1">
                  {onEdit && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8"
                      onClick={() => startEdit(concept)}
                      data-testid={`button-edit-concept-${concept.id}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                  )}
                  {onDelete && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => onDelete(concept.id)}
                      data-testid={`button-delete-concept-${concept.id}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              )}
            </div>
          )}
        </Card>
      ))}

      {isAdding ? (
        <Card className="p-4 border-dashed">
          <div className="space-y-3">
            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Concept title"
              autoFocus
              data-testid="input-new-concept-title"
            />
            <Textarea
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Description (optional)"
              className="resize-none min-h-[60px]"
              data-testid="input-new-concept-desc"
            />
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={handleAdd} data-testid="button-add-concept-confirm">
                <Check className="w-3 h-3 mr-1" />
                Add
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setIsAdding(false);
                  setNewTitle("");
                  setNewDescription("");
                }}
              >
                <X className="w-3 h-3 mr-1" />
                Cancel
              </Button>
            </div>
          </div>
        </Card>
      ) : onAdd ? (
        <Button
          variant="outline"
          className="w-full border-dashed"
          onClick={() => setIsAdding(true)}
          data-testid="button-add-concept"
        >
          <Plus className="w-4 h-4 mr-2" />
          Add Core Concept
        </Button>
      ) : null}
    </div>
  );
}
