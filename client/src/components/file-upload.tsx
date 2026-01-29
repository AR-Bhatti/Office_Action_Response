import { useCallback, useState } from "react";
import { Upload, FileText, X, FileSpreadsheet, File, Image } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card } from "@/components/ui/card";

interface UploadedFile {
  id: number;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  selected: boolean;
}

interface FileUploadProps {
  files: UploadedFile[];
  onUpload: (files: FileList) => void;
  onToggleSelect: (id: number, selected: boolean) => void;
  onDelete: (id: number) => void;
  isUploading?: boolean;
  className?: string;
}

function getFileIcon(mimeType: string) {
  if (mimeType.includes("pdf")) return <FileText className="w-5 h-5 text-red-500" />;
  if (mimeType.includes("word") || mimeType.includes("document")) return <FileText className="w-5 h-5 text-blue-500" />;
  if (mimeType.includes("presentation") || mimeType.includes("powerpoint")) return <FileSpreadsheet className="w-5 h-5 text-orange-500" />;
  if (mimeType.includes("image")) return <Image className="w-5 h-5 text-green-500" />;
  return <File className="w-5 h-5 text-muted-foreground" />;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function FileUpload({
  files,
  onUpload,
  onToggleSelect,
  onDelete,
  isUploading,
  className,
}: FileUploadProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      if (e.dataTransfer.files.length > 0) {
        onUpload(e.dataTransfer.files);
      }
    },
    [onUpload]
  );

  const handleFileInput = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
        onUpload(e.target.files);
        e.target.value = "";
      }
    },
    [onUpload]
  );

  return (
    <div className={cn("space-y-4", className)}>
      <div
        className={cn(
          "border-2 border-dashed rounded-lg p-8 transition-colors text-center",
          isDragging ? "border-primary bg-primary/5" : "border-muted-foreground/30",
          isUploading && "opacity-50 pointer-events-none"
        )}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        data-testid="file-dropzone"
      >
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
            <Upload className="w-6 h-6 text-primary" />
          </div>
          <div>
            <p className="font-medium">Drop files here or click to upload</p>
            <p className="text-sm text-muted-foreground mt-1">
              Supports PDF, Word documents, PowerPoint, and more
            </p>
          </div>
          <label>
            <input
              type="file"
              multiple
              className="hidden"
              onChange={handleFileInput}
              accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.rtf"
              data-testid="file-input"
            />
            <Button variant="outline" asChild>
              <span className="cursor-pointer">Browse Files</span>
            </Button>
          </label>
        </div>
      </div>

      {files.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-muted-foreground">
              Uploaded Files ({files.length})
            </h3>
            <p className="text-xs text-muted-foreground">
              {files.filter((f) => f.selected).length} selected for analysis
            </p>
          </div>
          <div className="space-y-2">
            {files.map((file) => (
              <Card
                key={file.id}
                className={cn(
                  "p-3 flex items-center gap-3 transition-colors",
                  file.selected ? "bg-primary/5 border-primary/20" : "bg-card"
                )}
                data-testid={`file-item-${file.id}`}
              >
                <Checkbox
                  checked={file.selected}
                  onCheckedChange={(checked) => onToggleSelect(file.id, checked === true)}
                  data-testid={`checkbox-file-${file.id}`}
                />
                {getFileIcon(file.mimeType)}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{file.originalName}</p>
                  <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                </div>
                <Button
                  size="icon"
                  variant="ghost"
                  className="text-muted-foreground hover:text-destructive"
                  onClick={() => onDelete(file.id)}
                  data-testid={`button-delete-file-${file.id}`}
                >
                  <X className="w-4 h-4" />
                </Button>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
