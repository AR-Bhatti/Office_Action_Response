import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import type {
  Project,
  File,
  InventionAnalysis,
  Concept,
  PriorArtReference,
  PriorArtMatrix,
  ClaimDraft,
} from "@shared/schema";

function formatValue(value: unknown): string {
  if (value == null) return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value instanceof Date) return value.toLocaleString();
  if (typeof value === "object" && "toISOString" in (value as Date))
    return (value as Date).toISOString();
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  return String(value);
}

interface ProjectDataViewProps {
  project: Project;
  files: File[];
  analysis: InventionAnalysis | null;
  concepts: Concept[];
  priorArtReferences: PriorArtReference[];
  priorArtMatrix: PriorArtMatrix[];
  claimDraft: ClaimDraft | null;
}

/** Renders a single record as a two-column table: field name | value. Long-text fields shown in scrollable cells. */
function RecordTable({
  title,
  record,
  fields,
  scrollableFields = new Set<string>(),
}: {
  title: string;
  record: Record<string, unknown> | null;
  fields: { key: string; label: string }[];
  scrollableFields?: Set<string>;
}) {
  if (!record) {
    return (
      <AccordionItem value={title}>
        <AccordionTrigger className="text-sm font-medium">{title}</AccordionTrigger>
        <AccordionContent>
          <p className="text-sm text-muted-foreground py-2">No data</p>
        </AccordionContent>
      </AccordionItem>
    );
  }
  return (
    <AccordionItem value={title}>
      <AccordionTrigger className="text-sm font-medium">{title}</AccordionTrigger>
      <AccordionContent className="min-w-0">
        <Table className="table-fixed w-full">
          <TableHeader>
            <TableRow>
              <TableHead className="w-[140px] shrink-0">Field</TableHead>
              <TableHead className="min-w-0">Value</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {fields.map(({ key, label }) => {
              const raw = record[key];
              const display = formatValue(raw);
              const isScrollable = scrollableFields.has(key);
              return (
                <TableRow key={key}>
                  <TableCell className="font-mono text-xs text-muted-foreground align-top w-[140px] shrink-0">
                    {label}
                  </TableCell>
                  <TableCell className="align-top text-xs min-w-0 break-words">
                    {isScrollable ? (
                      <div className="max-h-64 w-full min-w-0 overflow-auto rounded border bg-muted/30 p-2 whitespace-pre-wrap break-words">
                        {display}
                      </div>
                    ) : (
                      <span className="whitespace-pre-wrap break-words">{display}</span>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </AccordionContent>
    </AccordionItem>
  );
}

/** Renders an array of records as a table with one column per field. Long-text columns get scrollable cells. */
function ListTable<T extends Record<string, unknown>>({
  title,
  rows,
  fields,
  scrollableFields = new Set<string>(),
  wideFields = new Set<string>(),
}: {
  title: string;
  rows: T[];
  fields: { key: keyof T & string; label: string }[];
  scrollableFields?: Set<string>;
  /** Field keys that get a wider column (e.g. description, explanation). */
  wideFields?: Set<string>;
}) {
  return (
    <AccordionItem value={title}>
      <AccordionTrigger className="text-sm font-medium">
        {title} ({rows.length})
      </AccordionTrigger>
      <AccordionContent className="min-w-0">
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground py-2">No rows</p>
        ) : (
          <div className="overflow-auto max-h-[70vh] min-w-0">
            <Table className="min-w-full table-fixed w-full">
              <TableHeader>
                <TableRow>
                  {fields.map(({ key, label }) => (
                    <TableHead
                      key={String(key)}
                      className={`text-xs ${wideFields.has(key) ? "min-w-[20rem] w-[20rem]" : "min-w-0"}`}
                    >
                      {label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row, idx) => (
                  <TableRow key={idx}>
                    {fields.map(({ key }) => {
                      const raw = row[key];
                      const display = formatValue(raw);
                      const isScrollable = scrollableFields.has(key);
                      const isWide = wideFields.has(key);
                      return (
                        <TableCell
                          key={String(key)}
                          className={`text-xs break-words ${isWide ? "min-w-[20rem] w-[20rem]" : "min-w-0"}`}
                        >
                          {isScrollable ? (
                            <div className="max-h-48 w-full min-w-0 overflow-auto rounded border bg-muted/30 p-2 whitespace-pre-wrap break-words">
                              {display}
                            </div>
                          ) : (
                            <span className="whitespace-pre-wrap break-words">{display}</span>
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </AccordionContent>
    </AccordionItem>
  );
}

export function ProjectDataView({
  project,
  files,
  analysis,
  concepts,
  priorArtReferences,
  priorArtMatrix,
  claimDraft,
}: ProjectDataViewProps) {
  const projectRecord = project as unknown as Record<string, unknown>;
  const analysisRecord = analysis as unknown as Record<string, unknown> | null;
  const claimRecord = claimDraft as unknown as Record<string, unknown> | null;

  const conceptRec = (analysisRecord?.conceptRecommendation ?? analysisRecord?.concept_recommendation) as string | undefined;
  const conceptJust = (analysisRecord?.conceptRecommendationJustification ?? analysisRecord?.concept_recommendation_justification) as string | undefined;
  const hasConceptRecommendation = conceptRec != null && conceptRec !== "" || conceptJust != null && conceptJust !== "";

  return (
    <ScrollArea className="h-full min-w-0">
      <div className="p-4 space-y-2 min-w-0">
        <p className="text-xs text-muted-foreground mb-4">
          Database-backed fields (user-edited and/or AI-modified). One row per
          table for single-record entities; full tables for lists.
        </p>
        <Accordion type="multiple" className="w-full" defaultValue={["projects", "concept_recommendation"]}>
          {hasConceptRecommendation && (
            <AccordionItem value="concept_recommendation">
              <AccordionTrigger className="text-sm font-medium">
                Concept recommendation (102/103)
              </AccordionTrigger>
              <AccordionContent className="min-w-0">
                <Table className="table-fixed w-full">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[140px] shrink-0">Field</TableHead>
                      <TableHead className="min-w-0">Value</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell className="font-mono text-xs text-muted-foreground align-top w-[140px] shrink-0">
                        concept_recommendation
                      </TableCell>
                      <TableCell className="align-top text-xs min-w-0 break-words">
                        <div className="max-h-64 w-full min-w-0 overflow-auto rounded border bg-muted/30 p-2 whitespace-pre-wrap break-words">
                          {conceptRec != null && conceptRec !== "" ? conceptRec : "—"}
                        </div>
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="font-mono text-xs text-muted-foreground align-top w-[140px] shrink-0">
                        concept_recommendation_justification
                      </TableCell>
                      <TableCell className="align-top text-xs min-w-0 break-words">
                        <div className="max-h-64 w-full min-w-0 overflow-auto rounded border bg-muted/30 p-2 whitespace-pre-wrap break-words">
                          {conceptJust != null && conceptJust !== "" ? conceptJust : "—"}
                        </div>
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </AccordionContent>
            </AccordionItem>
          )}
          <RecordTable
            title="projects"
            record={projectRecord}
            fields={[
              { key: "id", label: "id" },
              { key: "name", label: "name" },
              { key: "currentStep", label: "current_step" },
              { key: "wantsPriorArt", label: "wants_prior_art" },
              { key: "claimBreadth", label: "claim_breadth" },
              { key: "preferredModel", label: "preferred_model" },
              { key: "createdAt", label: "created_at" },
              { key: "updatedAt", label: "updated_at" },
            ]}
          />
          <ListTable<File>
            title="files"
            rows={files}
            fields={[
              { key: "id", label: "id" },
              { key: "projectId", label: "project_id" },
              { key: "filename", label: "filename" },
              { key: "originalName", label: "original_name" },
              { key: "mimeType", label: "mime_type" },
              { key: "size", label: "size" },
              { key: "selected", label: "selected" },
              { key: "content", label: "content" },
              { key: "createdAt", label: "created_at" },
            ]}
            scrollableFields={new Set(["content"])}
          />
          <RecordTable
            title="invention_analysis"
            record={analysisRecord}
            fields={[
              { key: "id", label: "id" },
              { key: "projectId", label: "project_id" },
              { key: "summary", label: "summary" },
              { key: "problem", label: "problem" },
              { key: "lastAnalyzedFileIds", label: "last_analyzed_file_ids" },
              { key: "decompositionText", label: "decomposition_text" },
              { key: "elementsClassificationTable", label: "elements_classification_table" },
              { key: "abstractionLadderOutput", label: "abstraction_ladder_output" },
              { key: "contextChassisOutput", label: "context_chassis_output" },
              { key: "conceptRecommendation", label: "concept_recommendation" },
              { key: "conceptRecommendationJustification", label: "concept_recommendation_justification" },
              { key: "createdAt", label: "created_at" },
              { key: "updatedAt", label: "updated_at" },
            ]}
            scrollableFields={new Set(["summary", "problem", "decompositionText", "elementsClassificationTable", "abstractionLadderOutput", "contextChassisOutput", "conceptRecommendation", "conceptRecommendationJustification"])}
          />
          <ListTable<Concept>
            title="concepts"
            rows={concepts}
            fields={[
              { key: "id", label: "id" },
              { key: "projectId", label: "project_id" },
              { key: "title", label: "title" },
              { key: "description", label: "description" },
              { key: "selected", label: "selected" },
              { key: "order", label: "order" },
              { key: "createdAt", label: "created_at" },
            ]}
            scrollableFields={new Set(["description"])}
          />
          <ListTable<PriorArtReference>
            title="prior_art_references"
            rows={priorArtReferences}
            fields={[
              { key: "id", label: "id" },
              { key: "projectId", label: "project_id" },
              { key: "referenceType", label: "reference_type" },
              { key: "referenceId", label: "reference_id" },
              { key: "title", label: "title" },
              { key: "description", label: "description" },
              { key: "filename", label: "filename" },
              { key: "selected", label: "selected" },
              { key: "createdAt", label: "created_at" },
            ]}
            scrollableFields={new Set(["description"])}
            wideFields={new Set(["title", "description"])}
          />
          <ListTable<PriorArtMatrix>
            title="prior_art_matrix"
            rows={priorArtMatrix}
            fields={[
              { key: "id", label: "id" },
              { key: "projectId", label: "project_id" },
              { key: "referenceId", label: "reference_id" },
              { key: "conceptId", label: "concept_id" },
              { key: "status", label: "status" },
              { key: "explanation", label: "explanation" },
              { key: "createdAt", label: "created_at" },
            ]}
            scrollableFields={new Set(["explanation"])}
          />
          <RecordTable
            title="claim_drafts"
            record={claimRecord}
            fields={[
              { key: "id", label: "id" },
              { key: "projectId", label: "project_id" },
              { key: "claimText", label: "claim_text" },
              { key: "version", label: "version" },
              { key: "breadth", label: "breadth" },
              { key: "selectedConceptIds", label: "selected_concept_ids" },
              { key: "recommendation", label: "recommendation" },
              { key: "createdAt", label: "created_at" },
              { key: "updatedAt", label: "updated_at" },
            ]}
            scrollableFields={new Set(["claimText", "recommendation"])}
          />
        </Accordion>
      </div>
    </ScrollArea>
  );
}
