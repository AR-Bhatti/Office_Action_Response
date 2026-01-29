import { Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";

interface ClaimBreadthSelectorProps {
  value: string;
  onChange: (value: string) => void;
  recommendation?: string;
  className?: string;
}

const breadthOptions = [
  {
    value: "broad",
    label: "Broad",
    description: "Fewer specific limitations, wider protection scope but potentially harder to defend",
    color: "text-green-600 dark:text-green-400",
    bg: "bg-green-50 dark:bg-green-900/20",
  },
  {
    value: "medium",
    label: "Medium",
    description: "Balanced approach with moderate specificity and reasonable protection",
    color: "text-primary",
    bg: "bg-primary/5",
  },
  {
    value: "narrow",
    label: "Narrow",
    description: "More specific limitations, easier to defend but limited protection scope",
    color: "text-amber-600 dark:text-amber-400",
    bg: "bg-amber-50 dark:bg-amber-900/20",
  },
];

export function ClaimBreadthSelector({
  value,
  onChange,
  recommendation,
  className,
}: ClaimBreadthSelectorProps) {
  return (
    <div className={cn("space-y-4", className)}>
      <div>
        <Label className="text-base font-medium">Claim Breadth</Label>
        <p className="text-sm text-muted-foreground mt-1">
          Choose how specific you want the claim language to be
        </p>
      </div>

      <RadioGroup value={value} onValueChange={onChange} className="grid grid-cols-3 gap-3">
        {breadthOptions.map((option) => (
          <Label
            key={option.value}
            className={cn(
              "cursor-pointer rounded-lg border p-4 transition-all",
              value === option.value ? cn(option.bg, "border-2 border-current", option.color) : "hover-elevate"
            )}
            data-testid={`breadth-${option.value}`}
          >
            <div className="flex items-start gap-3">
              <RadioGroupItem value={option.value} className="mt-0.5" />
              <div className="space-y-1">
                <p className={cn("font-medium", value === option.value && option.color)}>
                  {option.label}
                </p>
                <p className="text-xs text-muted-foreground">{option.description}</p>
              </div>
            </div>
          </Label>
        ))}
      </RadioGroup>

      {recommendation && (
        <Card className="p-4 bg-primary/5 border-primary/20">
          <div className="flex gap-3">
            <Info className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium text-sm">Recommendation</p>
              <p className="text-sm text-muted-foreground mt-1">{recommendation}</p>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
