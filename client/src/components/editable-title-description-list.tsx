import { useState } from "react";
import { Plus, Pencil, Trash2, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface TitleDescriptionItem {
  id: string;
  title: string;
  description?: string;
}

interface EditableTitleDescriptionListProps {
  items: TitleDescriptionItem[];
  onAdd: (title: string, description?: string) => void;
  onEdit: (id: string, title: string, description?: string) => void;
  onDelete: (id: string) => void;
  addButtonLabel?: string;
  titlePlaceholder?: string;
  descriptionPlaceholder?: string;
  className?: string;
}

export function EditableTitleDescriptionList({
  items,
  onAdd,
  onEdit,
  onDelete,
  addButtonLabel = "Add item",
  titlePlaceholder = "Title",
  descriptionPlaceholder = "Description",
  className,
}: EditableTitleDescriptionListProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");

  const handleAdd = () => {
    if (newTitle.trim()) {
      onAdd(newTitle.trim(), newDescription.trim() || undefined);
      setNewTitle("");
      setNewDescription("");
      setIsAdding(false);
    }
  };

  const startEdit = (item: TitleDescriptionItem) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditDescription(item.description || "");
  };

  const handleEdit = () => {
    if (editingId && editTitle.trim()) {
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
      {items.map((item, index) => (
        <Card
          key={item.id}
          className="p-4 transition-colors"
          data-testid={`list-item-${item.id}`}
        >
          {editingId === item.id ? (
            <div className="space-y-3">
              <Input
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder={titlePlaceholder}
                autoFocus
                data-testid={`input-edit-title-${item.id}`}
              />
              <Textarea
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder={descriptionPlaceholder}
                className="resize-none min-h-[60px]"
                data-testid={`input-edit-desc-${item.id}`}
              />
              <div className="flex items-center gap-2">
                <Button size="sm" onClick={handleEdit} data-testid={`button-save-item-${item.id}`}>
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
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-primary/10 text-primary text-xs font-medium flex items-center justify-center flex-shrink-0">
                    {index + 1}
                  </span>
                  <h4 className="font-medium">{item.title}</h4>
                </div>
                {item.description && (
                  <p className="text-sm text-muted-foreground mt-1 ml-8">{item.description}</p>
                )}
              </div>
              <div className="flex items-center gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  onClick={() => startEdit(item)}
                  data-testid={`button-edit-item-${item.id}`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive"
                  onClick={() => onDelete(item.id)}
                  data-testid={`button-delete-item-${item.id}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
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
              placeholder={titlePlaceholder}
              autoFocus
              data-testid="input-new-title"
            />
            <Textarea
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder={descriptionPlaceholder}
              className="resize-none min-h-[60px]"
              data-testid="input-new-desc"
            />
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={handleAdd} data-testid="button-add-item-confirm">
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
      ) : (
        <Button
          variant="outline"
          className="w-full border-dashed"
          onClick={() => setIsAdding(true)}
          data-testid="button-add-item"
        >
          <Plus className="w-4 h-4 mr-2" />
          {addButtonLabel}
        </Button>
      )}
    </div>
  );
}
