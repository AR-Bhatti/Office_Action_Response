import { useQuery } from "@tanstack/react-query";
import { useRoute, useLocation } from "wouter";
import { useState, useRef, useEffect, useCallback } from "react";
import type { ReactNode } from "react";
import { ArrowLeft, FileText, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { ThemeToggle } from "@/components/theme-toggle";
import type { OfficeResponseProject } from "@shared/schema";

const PREAMBLE_DEFAULT = `This Response is being timely filed in response to the Non-Final Office Action dated March 30, 2023.  
Please amend the application without prejudice or disclaimer as follows:`;

const AMENDMENTS_DEFAULT = `This listing of the claims will replace all prior versions of the claims in the application:
	1. (Currently Amended) A wearable augmented reality apparatus comprising:
	a processor operationally coupled to an inertial measurement unit (IMU) and a global navigation satellite system (GNSS) unit; and
	a display system operationally coupled to the processor configured to display at least one virtual avatar;
	the processor being configured to account for dilution of precision (DOP) of the GNSS unit and errors in estimates for speed in estimating a position for the wearable augmented reality apparatus, wherein the processor is in communication with a plurality of GNSS units.

	2. (Original) The wearable augmented reality apparatus of claim 1, wherein the GNSS unit is physically included as part of the wearable augmented reality apparatus.

	3. (Original) The wearable augmented reality apparatus of claim 1, wherein the GNSS unit is an external unit not physically embedded in the wearable augmented reality apparatus.

	4.-6. (Cancelled) 

	7. (Original) The wearable augmented reality apparatus of claim 1, wherein the processor is operationally coupled to a camera.

	8. (Original) The wearable augmented reality apparatus of claim 1, wherein the processor is operationally coupled to an infrared sensor.

	9. (Original) The wearable augmented reality apparatus of claim 8, wherein the infrared sensor is operationally coupled to a smart device.

	10.-19. (Cancelled) 

	20. (Original) The wearable augmented reality apparatus of claim 1, wherein the processor is configured to estimate the position of the wearable augmented reality apparatus based on at least two of the most recent GNSS points.

	21. (New)	A wearable augmented reality apparatus comprising:
	a processor operationally coupled to an inertial measurement unit (IMU) and a global navigation satellite system (GNSS) unit; 
	a camera configured to capture visual data; and
	a display system operationally coupled to the processor configured to display at least one virtual avatar;
	the processor being configured to:
		account for dilution of precision (DOP) of the GNSS unit in estimating a speed for the wearable augmented reality apparatus; and
		use the visual data to correct for errors in an estimated position of the wearable augmented reality apparatus.`;

const REMARKS_DEFAULT = ` After the foregoing Amendment, claims 1-20 are currently pending in this application.  Claims 4-6 and 10-19 are canceled. Claim 1 is amended. New claim 21 is added. 

Claim Objections
The Examiner objected to claim 11.  Claim 11 has been cancelled rendering this objection moot.

Claim Rejections - 35 U.S.C. § 112
Claims 4-6 and 10-19 are rejected under 35 U.S.C. 112(b) or 35 U.S.C. 112 (pre-AIA), second paragraph, as being indefinite for failing to particulary point out and distinctly claim the subject matter which the inventor or joint inventor (or for applications subject to pre-AIA 35 U.S.C. 112, the applicant), regards as the invention.  Although the Applicants do not agree, claims 4-6 and 10-19 have been cancelled rendering this rejection moot in order to advance prosecution.

Claim Rejections - 35 U.S.C. § 103
Claims 1-3, 7 and 20 are rejected under 35 U.S.C. 103 as being unpatentable over U.S. Patent Publication No. 2019/0026936 to Gorur Sheshagiri et al. (hereinafter "Gorur Sheshagiri") in view of U.S. Patent Publication No. 2019/0353800 to Nirula et al. (hereinafter "Nirula").
 	It is noted that no art rejections were raised with respect to claims 4-6, and 10-19.  Despite the Examiner's rejection under 112, the Examiner still has the burden to examine the claims and interpret them to the best of his/her knowledge with respect to 35 U.S.C. 102 and 103.  The Applicant herein considers the lack of 35 U.S.C. 102 or 103 rejection of these claims to be admission by the Examiner of the allowability of the subject matter of the claims if the 112 rejection were overcome.  In the event the Examiner finds art with respect to the subject matter disclosed in one of the claims above now incorporated into the pending claims, the Applicants herein respectfully request the rejection be made as non-final.
Claim 1 has been amended to recite, "the processor being configured to account for dilution of precision (DOP) of the GNSS unit and errors in estimates for speed in estimating a position for the wearable augmented reality apparatus, wherein the processor is in communication with a plurality of GNSS units" which is not taught, disclosed, or otherwise rendered obvious by the combination of references.
Claims 2-3, 5-9, and 20 depend from claim 1 and are allowable over the combination of references at least for the above reasons.
Claim 21 recites in-part, "the processor being configured to… use the visual data to correct for errors in an estimated position of the wearable augmented reality apparatus" which is not taught, disclosed, or otherwise rendered obvious by the combination of references.
Based on the arguments presented above, withdrawal of the rejection of claims 1 – 21 is respectfully requested.`;

const CONCLUSION_DEFAULT = `If the Examiner believes that any additional minor formal matters need to be addressed in order to place this application in condition for allowance, or that a telephonic interview will help to materially advance the prosecution of this application, the Examiner is invited to contact the undersigned by telephone at the Examiner's convenience.
In view of the foregoing, Applicant respectfully submits that the present application, is in condition for allowance and a notice to that effect is respectfully requested.`;

/** Phrases in Amendments to Claims that should be underlined (claim 1) */
const AMENDMENTS_UNDERLINE_PHRASES = [
  "and errors in estimates for speed ",
  ", wherein the processor is in communication with a plurality of GNSS units.",
];

function amendmentsWithUnderlines(text: string): ReactNode[] {
  const result: ReactNode[] = [];
  let remaining = text;
  let key = 0;
  while (remaining.length > 0) {
    let best = { index: remaining.length, phrase: "", len: 0 };
    for (const p of AMENDMENTS_UNDERLINE_PHRASES) {
      const i = remaining.indexOf(p);
      if (i >= 0 && i < best.index) best = { index: i, phrase: p, len: p.length };
    }
    if (best.phrase === "") {
      result.push(<span key={key++}>{remaining}</span>);
      break;
    }
    if (best.index > 0) result.push(<span key={key++}>{remaining.slice(0, best.index)}</span>);
    result.push(<u key={key++}>{best.phrase}</u>);
    remaining = remaining.slice(best.index + best.len);
  }
  return result;
}

/** Textarea that auto-grows to fit content (like claim cards) with minimal extra space */
function AutoHeightTextarea({
  value,
  onChange,
  className,
  ...props
}: {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
} & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const resize = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(40, el.scrollHeight)}px`;
  }, []);

  useEffect(() => {
    resize();
  }, [value, resize]);

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={onChange}
      className={className}
      rows={1}
      {...props}
    />
  );
}

export default function OfficeActionResponsePreviewPage() {
  const [, params] = useRoute("/office-action-response/:id/preview");
  const [, setLocation] = useLocation();
  const id = params?.id ? parseInt(params.id, 10) : NaN;
  const validId = !isNaN(id) && id > 0;

  const { data: project } = useQuery<OfficeResponseProject>({
    queryKey: [`/api/office-response-projects/${id}`],
    enabled: validId,
  });

  const [preamble, setPreamble] = useState(PREAMBLE_DEFAULT);
  const [remarks, setRemarks] = useState(REMARKS_DEFAULT);
  const [conclusion, setConclusion] = useState(CONCLUSION_DEFAULT);
  const [showRegenerateNotice, setShowRegenerateNotice] = useState(true);
  const [requestExaminerInterview, setRequestExaminerInterview] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLocation(`/office-action-response/${id}/revision-suggestions`)}
              className="flex-shrink-0"
              aria-label="Back to revision suggestions"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
              <FileText className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Office Action Response</h1>
              <p className="text-sm text-muted-foreground">
                {project?.name ?? "Office Response Project"} — Preview
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="shrink-0" asChild>
              <a href="/OA Response Draft.docx" download="OA Response Draft.docx">
                <Download className="w-4 h-4 mr-1.5" />
                Download Word Document
              </a>
            </Button>
            <Button
              variant="default"
              size="sm"
              className="shrink-0"
              onClick={() => setLocation("/office-action-response")}
            >
              Done
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {showRegenerateNotice && (
        <div className="border-b bg-muted/50">
          <div className="max-w-5xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-foreground">
              Changes have been detected. Would you like to regenerate?
            </p>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={() => setShowRegenerateNotice(false)}>
                Yes
              </Button>
              <Button size="sm" variant="outline" onClick={() => setShowRegenerateNotice(false)}>
                No
              </Button>
            </div>
          </div>
        </div>
      )}

      <main className="max-w-5xl mx-auto px-6 py-8">
        <div className="space-y-8">
          <section>
            <h2 className="text-lg font-semibold text-foreground mb-2">Add Request for Examiner Interview?</h2>
            <Card className="p-4">
              <label className="flex items-center gap-3 cursor-pointer w-fit">
                <span className={`text-sm ${!requestExaminerInterview ? "font-medium text-foreground" : "text-muted-foreground"}`}>
                  No
                </span>
                <Switch
                  checked={requestExaminerInterview}
                  onCheckedChange={setRequestExaminerInterview}
                  aria-label="Add request for examiner interview"
                />
                <span className={`text-sm ${requestExaminerInterview ? "font-medium text-foreground" : "text-muted-foreground"}`}>
                  Yes
                </span>
              </label>
            </Card>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-2">Preamble</h2>
            <Card className="p-4">
              <AutoHeightTextarea
                value={preamble}
                onChange={(e) => setPreamble(e.target.value)}
                className="w-full min-h-[2.5rem] text-sm text-foreground bg-transparent border-none resize-none overflow-hidden focus:outline-none focus:ring-0 p-0 font-sans leading-relaxed block"
                placeholder="Enter preamble text…"
                aria-label="Preamble"
              />
            </Card>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-2">Amendments to the Claims</h2>
            <Card className="p-4">
              <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                {amendmentsWithUnderlines(AMENDMENTS_DEFAULT)}
              </p>
            </Card>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-2">Remarks/Arguments</h2>
            <Card className="p-4">
              <AutoHeightTextarea
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="w-full min-h-[2.5rem] text-sm text-foreground bg-transparent border-none resize-none overflow-hidden focus:outline-none focus:ring-0 p-0 font-sans leading-relaxed block"
                placeholder="Enter remarks and arguments…"
                aria-label="Remarks and arguments"
              />
            </Card>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-2">Conclusion</h2>
            <Card className="p-4">
              <AutoHeightTextarea
                value={conclusion}
                onChange={(e) => setConclusion(e.target.value)}
                className="w-full min-h-[2.5rem] text-sm text-foreground bg-transparent border-none resize-none overflow-hidden focus:outline-none focus:ring-0 p-0 font-sans leading-relaxed block"
                placeholder="Enter conclusion…"
                aria-label="Conclusion"
              />
            </Card>
          </section>
        </div>
      </main>
    </div>
  );
}
