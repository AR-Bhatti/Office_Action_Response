import { Switch, Route, useRoute } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import HomePage from "@/pages/home";
import WizardPage from "@/pages/wizard";
import SuggestedPartnersListPage from "@/pages/suggested-partners-list";
import SuggestedPartnerFormPage from "@/pages/suggested-partner-form";
import SuggestedPartnersResultsPage from "@/pages/suggested-partners-results";
import SuggestedPartnersResultsBreakdownPage from "@/pages/suggested-partners-results-breakdown";
import SuggestedPartnersComparePage from "@/pages/suggested-partners-compare";
import SuggestedPartnersCompareDetailPage from "@/pages/suggested-partners-compare-detail";
import SuggestedPartnersRankingsPage from "@/pages/suggested-partners-rankings";
import SuggestedPartnersEnrichmentPage from "@/pages/suggested-partners-enrichment";

function ProjectRoute() {
  const [match, params] = useRoute("/project/:id");
  if (!match || !params?.id) return <NotFound />;
  const projectId = parseInt(params.id);
  if (isNaN(projectId)) return <NotFound />;
  return <WizardPage projectId={projectId} />;
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={HomePage} />
      <Route path="/project/:id" component={ProjectRoute} />
      <Route path="/suggested-partners" component={SuggestedPartnersListPage} />
      <Route path="/suggested-partners/:id/results/breakdown" component={SuggestedPartnersResultsBreakdownPage} />
      <Route path="/suggested-partners/:id/results" component={SuggestedPartnersResultsPage} />
      <Route path="/suggested-partners/:id/compare/:comparisonId" component={SuggestedPartnersCompareDetailPage} />
      <Route path="/suggested-partners/:id/compare" component={SuggestedPartnersComparePage} />
      <Route path="/suggested-partners/:id/rankings/:runId" component={SuggestedPartnersRankingsPage} />
      <Route path="/suggested-partners/:id/rankings" component={SuggestedPartnersRankingsPage} />
      <Route path="/suggested-partners/:id" component={SuggestedPartnerFormPage} />
      <Route path="/suggested-partners-just-links" component={SuggestedPartnersListPage} />
      <Route path="/suggested-partners-just-links/:id/results/breakdown" component={SuggestedPartnersResultsBreakdownPage} />
      <Route path="/suggested-partners-just-links/:id/results" component={SuggestedPartnersResultsPage} />
      <Route path="/suggested-partners-just-links/:id/compare/:comparisonId" component={SuggestedPartnersCompareDetailPage} />
      <Route path="/suggested-partners-just-links/:id/compare" component={SuggestedPartnersComparePage} />
      <Route path="/suggested-partners-just-links/:id/rankings/:runId" component={SuggestedPartnersRankingsPage} />
      <Route path="/suggested-partners-just-links/:id/rankings" component={SuggestedPartnersRankingsPage} />
      <Route path="/suggested-partners-just-links/:id" component={SuggestedPartnerFormPage} />
      <Route path="/suggested-partners-updated-prompt" component={SuggestedPartnersListPage} />
      <Route path="/suggested-partners-updated-prompt/:id/results/breakdown" component={SuggestedPartnersResultsBreakdownPage} />
      <Route path="/suggested-partners-updated-prompt/:id/results" component={SuggestedPartnersResultsPage} />
      <Route path="/suggested-partners-updated-prompt/:id/compare/:comparisonId" component={SuggestedPartnersCompareDetailPage} />
      <Route path="/suggested-partners-updated-prompt/:id/compare" component={SuggestedPartnersComparePage} />
      <Route path="/suggested-partners-updated-prompt/:id/rankings/:runId" component={SuggestedPartnersRankingsPage} />
      <Route path="/suggested-partners-updated-prompt/:id/rankings" component={SuggestedPartnersRankingsPage} />
      <Route path="/suggested-partners-updated-prompt/:id" component={SuggestedPartnerFormPage} />
      <Route path="/suggested-partners-commercial-split/:id/results/breakdown" component={SuggestedPartnersResultsBreakdownPage} />
      <Route path="/suggested-partners-commercial-split/:id/results" component={SuggestedPartnersResultsPage} />
      <Route path="/suggested-partners-commercial-split/:id/compare/:comparisonId" component={SuggestedPartnersCompareDetailPage} />
      <Route path="/suggested-partners-commercial-split/:id/compare" component={SuggestedPartnersComparePage} />
      <Route path="/suggested-partners-commercial-split/:id/rankings/:runId/enrichment" component={SuggestedPartnersEnrichmentPage} />
      <Route path="/suggested-partners-commercial-split/:id/rankings/:runId" component={SuggestedPartnersRankingsPage} />
      <Route path="/suggested-partners-commercial-split/:id/rankings" component={SuggestedPartnersRankingsPage} />
      <Route path="/suggested-partners-commercial-split/:id" component={SuggestedPartnerFormPage} />
      <Route path="/suggested-partners-commercial-split" component={SuggestedPartnersListPage} />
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
