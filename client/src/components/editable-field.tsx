import { useState, useEffect } from "react";
import { Pencil, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface EditableFieldProps {
  label: string;
  value: string;
  onSave: (value: string) => void;
  placeholder?: string;
  className?: string;
  testId?: string;
}

export function EditableField({
  label,
  value,
  onSave,
  placeholder,
  className,
  testId,
}: EditableFieldProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(value);

  useEffect(() => {
    setEditValue(value);
  }, [value]);

  const handleSave = () => {
    onSave(editValue);
    setIsEditing(false);
  };

  const handleCancel = () => {
    setEditValue(value);
    setIsEditing(false);
  };

  return (
    <div className={cn("space-y-2", className)} data-testid={testId}>
      <div className="flex items-center justify-between">
        <label className="text-sm font-medium">{label}</label>
        {!isEditing && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setIsEditing(true)}
            className="h-7 px-2"
            data-testid={`button-edit-${testId}`}
          >
            <Pencil className="w-3 h-3 mr-1" />
            Edit
          </Button>
        )}
      </div>
      {isEditing ? (
        <div className="space-y-2">
          <Textarea
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            placeholder={placeholder}
            className="min-h-[100px] resize-none"
            autoFocus
            data-testid={`input-${testId}`}
          />
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={handleSave} data-testid={`button-save-${testId}`}>
              <Check className="w-3 h-3 mr-1" />
              Save
            </Button>
            <Button size="sm" variant="outline" onClick={handleCancel} data-testid={`button-cancel-${testId}`}>
              <X className="w-3 h-3 mr-1" />
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="bg-muted/50 rounded-md p-4 min-h-[80px]">
          <p className="text-sm whitespace-pre-wrap">
            {value || <span className="text-muted-foreground italic">{placeholder || "No content yet"}</span>}
          </p>
        </div>
      )}
    </div>
  );
}
