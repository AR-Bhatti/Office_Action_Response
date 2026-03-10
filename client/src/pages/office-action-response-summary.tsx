import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRoute, useLocation } from "wouter";
import ReactMarkdown from "react-markdown";
import { ArrowLeft, FileText, ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { queryClient } from "@/lib/queryClient";
import type { OfficeResponseProject, OfficeResponsePriorArtItem, OfficeResponseClaimAsFiled } from "@shared/schema";
import { NOFA_DUMMY_CLAIMS_AS_FILED_LIST, NOFA_DUMMY_PRIOR_ART } from "@/data/office-action-dummy-claims";

/** Dummy summary (NOFA-based) following the same structure as OFFICE_ACTION_RESPONSE_SUMMARY_SYSTEM prompt. No AI runs. */
const NOFA_DUMMY_SUMMARY = `Overview:

This is a non-final Office Action. No claims were accepted; all claims 1–20 are pending and rejected.

- Claims 1–3, 7, and 20 — rejected under 35 U.S.C. § 103 as unpatentable over [Gorur Sheshagiri et al. (GS)](https://patents.google.com/patent/US20190026936A1/en) in view of [Nirula et al.](https://patents.google.com/patent/US20190353800A1/en).
- Claims 8–9 — rejected under § 103 as unpatentable over [GS](https://patents.google.com/patent/US20190026936A1/en) in view of [Nirula](https://patents.google.com/patent/US20190353800A1/en), as applied to claim 1, in further view of [Motta et al.](https://patents.google.com/patent/US20180082482A1/en).
- Claims 4–6 and 10–19 — rejected under 35 U.S.C. § 112(b) as indefinite (examiner requests clarification of claim language).

---

**Claims Rejected:** 1–3, 7, and 20

**What these claims cover:**

These claims are directed to a wearable augmented reality apparatus and specific implementations. They include:

- An apparatus with a processor coupled to an IMU and a GNSS unit, and a display system configured to display at least one virtual avatar
- The processor configured to account for dilution of precision (DOP) of the GNSS unit when estimating position
- Variants: GNSS unit physically part of the apparatus (claim 2); GNSS as an external unit (claim 3); processor coupled to a camera (claim 7); position estimated from at least two of the most recent GNSS points (claim 20)

**Why they were rejected:**

The examiner rejected these claims under 35 U.S.C. § 103 as unpatentable over [Gorur Sheshagiri et al. (GS)](https://patents.google.com/patent/US20190026936A1/en) in view of [Nirula et al.](https://patents.google.com/patent/US20190353800A1/en). The examiner argues that:

- GS teaches a wearable AR apparatus with a processor operationally coupled to an IMU and a GNSS unit, and a display system for at least one virtual avatar (e.g. paragraphs 18, 20, 36, 55, 63, 85, 110)
- GS does not teach the processor accounting for DOP of the GNSS unit in estimating position
- Nirula teaches GNSS environmental parameters including dilution of precision (DOP) and its effect on positional measurement precision (paragraph 69), and user equipment with processor and memory (paragraph 24)
- It would have been obvious to combine GS with Nirula to improve positioning precision and user experience

---

**Claims Rejected:** 8–9

**What these claims cover:**

These claims depend from claim 1 and add:

- The processor operationally coupled to an infrared sensor (claim 8)
- The infrared sensor operationally coupled to a smart device (claim 9)

**Why they were rejected:**

The examiner rejected these claims under 35 U.S.C. § 103 as unpatentable over [GS](https://patents.google.com/patent/US20190026936A1/en) in view of [Nirula](https://patents.google.com/patent/US20190353800A1/en), as applied to claim 1, in further view of [Motta et al.](https://patents.google.com/patent/US20180082482A1/en). The examiner argues that:

- GS in view of Nirula teach the apparatus of claim 1 but do not explicitly teach the processor coupled to an infrared sensor
- Motta teaches a head-mounted display operationally coupled to an infrared sensor (e.g. paragraphs 16 and 27)
- It would have been obvious to incorporate such sensors into GS’s system to improve functionality

---

**Claims Rejected:** 4–6 and 10–19

**What these claims cover:**

These claims add limitations such as: speed estimation based on variance of IMU data (4–5); processor coupled to multiple GNSS units (6); incremental accounting for errors between GNSS updates (10); path data compression (11); visual data to prevent cumulative position error (12); avatar behavior/position modified by heart rate, internet data, power/exertion, speed of another apparatus, workout data (13–16, 19); cloud-managed data transfers and non-internet transfers (17–18).

**Why they were rejected:**

The examiner rejected these claims under 35 U.S.C. § 112(b) as indefinite. The examiner requests clarification of, among other things:

- Claim 4: which speed is referenced (e.g. user or apparatus) and how speed is estimated from variance of IMU data
- Claim 5: what is meant by “polynomial combination of measures of variance” and how it estimates speed
- Claim 6: what “operationally coupled to multiple GNSS units” means (multiple devices, network of satellites, or multiple units in one device)
- Claim 10: how “incrementally accounted for in between GNSS updates” fits with claim 1 and what that phrase means
- Claim 11: what data is compressed (path, position, time?) and when compression occurs; claim 11 is also objected to for informality (“the a path” → “the path”)
- Claim 12: how visual data from the camera is used to prevent cumulative position error when GNSS readings are received
- Claims 13–16, 19: what “perceived behavior,” “perceived position,” and “perceived speed” of the avatar mean and how they are modified by the cited inputs
- Claim 14: how “perceived behavior and position” differs from “behavior and position”
- Claim 18: what “some data transfers … do not happen through the internet” means (e.g. Bluetooth, local wireless)`;

/** Strip leading claim number (e.g. "1. " or "2.         ") from text so we only show the number from claim.number. */
function stripLeadingClaimNumber(text: string): string {
  return text.replace(/^\s*\d+\.\s*/, "").trim();
}

/** Summary with claim-range chunks as clickable links; hash #claims-n1-n2-... opens Claims as Filed and scrolls to first claim. */
const SUMMARY_WITH_CLAIM_LINKS = NOFA_DUMMY_SUMMARY.replace(
  "- Claims 1–3, 7, and 20 —",
  "- [Claims 1–3](#claims-1-2-3), [7](#claims-7), and [20](#claims-20) —"
)
  .replace(
    "- Claims 8–9 —",
    "- [Claims 8–9](#claims-8-9) —"
  )
  .replace(
    "- Claims 4–6 and 10–19 —",
    "- [Claims 4–6](#claims-4-5-6) and [10–19](#claims-10-11-12-13-14-15-16-17-18-19) —"
  )
  .replace(
    "**Claims Rejected:** 1–3, 7, and 20",
    "**Claims Rejected:** [1–3](#claims-1-2-3), [7](#claims-7), and [20](#claims-20)"
  )
  .replace(
    "**Claims Rejected:** 8–9",
    "**Claims Rejected:** [8–9](#claims-8-9)"
  )
  .replace(
    "**Claims Rejected:** 4–6 and 10–19",
    "**Claims Rejected:** [4–6](#claims-4-5-6) and [10–19](#claims-10-11-12-13-14-15-16-17-18-19)"
  );

/** Prose-friendly class for the summary so headings, lists, and links look good. */
const summaryProseClass =
  "prose prose-sm sm:prose-base dark:prose-invert max-w-none pt-4 border-t " +
  "prose-headings:font-semibold prose-h2:mt-8 prose-h2:mb-3 prose-h2:text-lg prose-h2:border-b prose-h2:pb-1 " +
  "prose-h3:mt-6 prose-h3:mb-2 prose-h3:text-base " +
  "prose-p:my-2 prose-ul:my-2 prose-li:my-0.5 " +
  "prose-a:text-primary prose-a:underline hover:prose-a:no-underline prose-strong:font-semibold " +
  "prose-hr:my-6 prose-hr:border-border";

export default function OfficeActionResponseSummaryPage() {
  const [, params] = useRoute("/office-action-response/:id/summary");
  const [, setLocation] = useLocation();
  const [claimsExpanded, setClaimsExpanded] = useState(false);

  const id = params?.id ? parseInt(params.id, 10) : NaN;
  const validId = !isNaN(id) && id > 0;

  const { data: project, isLoading, error } = useQuery<OfficeResponseProject>({
    queryKey: [`/api/office-response-projects/${id}`],
    enabled: validId,
  });

  const hasSeededDummyPriorArt = useRef(false);

  useEffect(() => {
    if (!validId || !project || hasSeededDummyPriorArt.current) return;
    const priorArt = project.extractedPriorArt;
    const needsSeed = !priorArt || (Array.isArray(priorArt) && priorArt.length === 0) || !project.officeResponseSummary;
    if (!needsSeed) return;
    hasSeededDummyPriorArt.current = true;
    fetch(`/api/office-response-projects/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        extractedPriorArt: NOFA_DUMMY_PRIOR_ART,
        officeResponseSummary: NOFA_DUMMY_SUMMARY,
        claimsAsFiledList: NOFA_DUMMY_CLAIMS_AS_FILED_LIST,
      }),
    })
      .then((res) => res.ok && queryClient.invalidateQueries({ queryKey: [`/api/office-response-projects/${id}`] }))
      .catch(() => {});
  }, [validId, id, project]);

  const summary = NOFA_DUMMY_SUMMARY;
  // Use structured claims list: from project if present, else dummy constant
  const claimsAsFiledList: OfficeResponseClaimAsFiled[] =
    project?.claimsAsFiledList && Array.isArray(project.claimsAsFiledList) && project.claimsAsFiledList.length > 0
      ? project.claimsAsFiledList
      : NOFA_DUMMY_CLAIMS_AS_FILED_LIST;

  const handleClaimRangeClick = (claimNumbers: number[]) => {
    if (claimNumbers.length === 0) return;
    setClaimsExpanded(true);
    const firstClaimNum = claimNumbers[0];
    requestAnimationFrame(() => {
      setTimeout(() => {
        const el = document.getElementById(`claim-${firstClaimNum}`);
        el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 150);
    });
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLocation(`/office-action-response/${id}`)}
              className="flex-shrink-0"
              aria-label="Back to upload office action"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
              <FileText className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Office Action Response</h1>
              <p className="text-sm text-muted-foreground">
                {project?.name ?? "Office Response Project"} — Summary
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-6">
        {!validId ? (
          <Card className="p-8">
            <p className="text-destructive">Invalid project.</p>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => setLocation("/office-action-response")}
            >
              Back to Office Action Response
            </Button>
          </Card>
        ) : isLoading || !project ? (
          <Card className="p-8">
            <p className="text-muted-foreground">Loading project…</p>
          </Card>
        ) : error ? (
          <Card className="p-8">
            <p className="text-destructive">Project not found.</p>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => setLocation("/office-action-response")}
            >
              Back to Office Action Response
            </Button>
          </Card>
        ) : (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold">High-level summary</h2>
              <p className="text-muted-foreground mt-1">
                Summary of which claims were accepted (if any) and why blocks of claims were rejected, with links to the prior art references.
              </p>
            </div>

            <Collapsible open={claimsExpanded} onOpenChange={setClaimsExpanded} defaultOpen={true}>
              <Card className="border-muted">
                <CollapsibleTrigger asChild>
                  <button
                    type="button"
                    className="w-full p-4 text-left flex items-center justify-between gap-2 hover:bg-muted/50 transition-colors rounded-lg"
                  >
                    <span className="font-medium">Claims as Filed</span>
                    {claimsExpanded ? (
                      <ChevronDown className="w-4 h-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="w-4 h-4 shrink-0 text-muted-foreground" />
                    )}
                  </button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="px-4 pb-4 pt-0 border-t">
                    <div className="space-y-4 max-h-[70vh] overflow-y-auto rounded bg-muted/30 p-4 text-sm text-muted-foreground font-sans" id="claims-as-filed-section">
                      {claimsAsFiledList.map((claim) => (
                        <div key={claim.number} id={`claim-${claim.number}`} className="flex gap-2 scroll-mt-4">
                          <span className="font-medium text-foreground shrink-0">{claim.number}.</span>
                          <span className="whitespace-pre-wrap">{stripLeadingClaimNumber(claim.text)}</span>
                        </div>
                      ))}
                    </div>
                    {claimsAsFiledList.length === 0 && (
                      <p className="text-sm text-muted-foreground mt-3">No claims as filed.</p>
                    )}
                  </div>
                </CollapsibleContent>
              </Card>
            </Collapsible>

            <Card className="p-6 space-y-3">
              <p className="font-semibold text-foreground">Recommended Response Strategy:</p>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor
                incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud
                exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure
                dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.
                Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt
                mollit anim id est laborum.
              </p>
            </Card>

            <Card className="p-6 space-y-4">
              <p className="font-semibold text-foreground text-left">Office Action Summary:</p>
              {summary ? (
                <div className={summaryProseClass}>
                  <div className="mb-1">
                    <p className="font-semibold text-foreground">Key Information:</p>
                    <div className="flex flex-wrap justify-between gap-x-6 gap-y-2 mt-2 text-sm text-muted-foreground">
                      <span><strong className="text-foreground">Status:</strong> Non-Final</span>
                      <span><strong className="text-foreground">Notification Date:</strong> March 30, 2023</span>
                      <span><strong className="text-foreground">Due Date:</strong> June 30, 2023</span>
                    </div>
                  </div>
                  <hr className="my-6 border-border" />
                  <ReactMarkdown
                    components={{
                      a: ({ href, children }) => {
                        const isClaimRange = href?.startsWith("#claims-");
                        if (isClaimRange && href) {
                          const claimNumbers = href
                            .replace("#claims-", "")
                            .split("-")
                            .map((n) => parseInt(n, 10))
                            .filter((n) => !isNaN(n));
                          return (
                            <a
                              href={href}
                              onClick={(e) => {
                                e.preventDefault();
                                handleClaimRangeClick(claimNumbers);
                              }}
                              className="text-primary underline hover:no-underline cursor-pointer"
                            >
                              {children}
                            </a>
                          );
                        }
                        return (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary underline hover:no-underline"
                          >
                            {children}
                          </a>
                        );
                      },
                    }}
                  >
                    {SUMMARY_WITH_CLAIM_LINKS}
                  </ReactMarkdown>
                </div>
              ) : (
                <p className="text-muted-foreground text-sm">Loading summary…</p>
              )}
            </Card>

            <div className="flex flex-col items-start gap-2 pt-2">
              <Button
                onClick={() => setLocation(`/office-action-response/${id}/revision-suggestions`)}
                variant="default"
              >
                Continue
                <ChevronRight className="w-4 h-4 ml-2" />
              </Button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
