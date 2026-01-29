import { useState, useEffect } from "react";
import { Pencil, Check, X, Copy, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface ClaimEditorProps {
  claimText: string;
  onSave: (text: string) => void;
  onRegenerate?: () => void;
  isRegenerating?: boolean;
  breadth?: string;
  version?: number;
  className?: string;
}

export function ClaimEditor({
  claimText,
  onSave,
  onRegenerate,
  isRegenerating,
  breadth,
  version,
  className,
}: ClaimEditorProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(claimText);
  const { toast } = useToast();

  useEffect(() => {
    setEditText(claimText);
  }, [claimText]);

  const handleSave = () => {
    onSave(editText);
    setIsEditing(false);
    toast({
      title: "Claim saved",
      description: "Your changes have been saved successfully.",
    });
  };

  const handleCancel = () => {
    setEditText(claimText);
    setIsEditing(false);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(claimText);
    toast({
      title: "Copied to clipboard",
      description: "The claim text has been copied to your clipboard.",
    });
  };

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold">Independent Claim</h3>
          {version && (
            <Badge variant="secondary" className="text-xs">
              v{version}
            </Badge>
          )}
          {breadth && (
            <Badge variant="outline" className="text-xs capitalize">
              {breadth} breadth
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          {!isEditing && (
            <>
              <Button size="sm" variant="outline" onClick={handleCopy} data-testid="button-copy-claim">
                <Copy className="w-3.5 h-3.5 mr-1.5" />
                Copy
              </Button>
              {onRegenerate && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={onRegenerate}
                  disabled={isRegenerating}
                  data-testid="button-regenerate-claim"
                >
                  <RefreshCw className={cn("w-3.5 h-3.5 mr-1.5", isRegenerating && "animate-spin")} />
                  Regenerate
                </Button>
              )}
              <Button size="sm" onClick={() => setIsEditing(true)} data-testid="button-edit-claim">
                <Pencil className="w-3.5 h-3.5 mr-1.5" />
                Edit
              </Button>
            </>
          )}
        </div>
      </div>

      <Card className={cn("p-6", isEditing && "p-4")}>
        {isEditing ? (
          <div className="space-y-4">
            <Textarea
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              className="min-h-[300px] font-mono text-sm resize-none"
              placeholder="Enter your claim text here..."
              autoFocus
              data-testid="textarea-claim-edit"
            />
            <div className="flex items-center gap-2">
              <Button onClick={handleSave} data-testid="button-save-claim">
                <Check className="w-3.5 h-3.5 mr-1.5" />
                Save Changes
              </Button>
              <Button variant="outline" onClick={handleCancel}>
                <X className="w-3.5 h-3.5 mr-1.5" />
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className="prose prose-sm max-w-none dark:prose-invert">
            {claimText ? (
              <div className="font-mono text-sm whitespace-pre-wrap leading-relaxed" data-testid="claim-text-display">
                {claimText}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <p>No claim has been generated yet.</p>
                <p className="text-sm mt-1">Click "Regenerate" to create a new claim draft.</p>
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
