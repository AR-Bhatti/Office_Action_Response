import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import HomePage from "@/pages/home";
import OfficeActionResponseListPage from "@/pages/office-action-response-list";
import OfficeActionResponseProjectPage from "@/pages/office-action-response-project";
import OfficeActionResponseExtractPage from "@/pages/office-action-response-extract";
import OfficeActionResponseFiledApplicationPage from "@/pages/office-action-response-filed-application";
import OfficeActionResponseSummaryPage from "@/pages/office-action-response-summary";
import OfficeActionResponseRevisionSuggestionsPage from "@/pages/office-action-response-revision-suggestions";
import OfficeActionResponsePreviewPage from "@/pages/office-action-response-preview";
import OfficeActionResponseInventionContextPage from "@/pages/office-action-response-invention-context";
import OfficeActionResponseInnovationCoresPage from "@/pages/office-action-response-innovation-cores";

function Router() {
  return (
    <Switch>
      <Route path="/" component={HomePage} />
      <Route path="/office-action-response/:id/extract" component={OfficeActionResponseExtractPage} />
      <Route path="/office-action-response/:id/filed-application" component={OfficeActionResponseFiledApplicationPage} />
      <Route path="/office-action-response/:id/summary" component={OfficeActionResponseSummaryPage} />
      <Route path="/office-action-response/:id/revision-suggestions" component={OfficeActionResponseRevisionSuggestionsPage} />
      <Route path="/office-action-response/:id/preview" component={OfficeActionResponsePreviewPage} />
      <Route path="/office-action-response/:id/invention-context" component={OfficeActionResponseInventionContextPage} />
      <Route path="/office-action-response/:id/innovation-cores" component={OfficeActionResponseInnovationCoresPage} />
      <Route path="/office-action-response/:id" component={OfficeActionResponseProjectPage} />
      <Route path="/office-action-response" component={OfficeActionResponseListPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
