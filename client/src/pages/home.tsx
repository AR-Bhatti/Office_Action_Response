import { useLocation } from "wouter";
import { FileCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";

export default function HomePage() {
  const [, setLocation] = useLocation();

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
              <FileCheck className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Office Action Response</h1>
              <p className="text-sm text-muted-foreground">Draft and manage office action responses</p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6">
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6 text-center">
          <h2 className="text-2xl font-bold">Get started</h2>
          <p className="text-muted-foreground max-w-md">
            Create a project to upload your office action and filed application, extract prior art, and build your response.
          </p>
          <Button
            onClick={() => setLocation("/office-action-response")}
            size="lg"
            data-testid="button-office-action-response"
          >
            <FileCheck className="w-4 h-4 mr-2" />
            Office Action Response
          </Button>
        </div>
      </main>
    </div>
  );
}
