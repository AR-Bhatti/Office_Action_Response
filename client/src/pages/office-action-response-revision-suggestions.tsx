import { useQuery } from "@tanstack/react-query";
import { useRoute, useLocation } from "wouter";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { ArrowLeft, FileText, ChevronDown, ChevronRight, ExternalLink, AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { OfficeResponseProject, OfficeResponseClaimAsFiled } from "@shared/schema";
import {
  NOFA_DUMMY_CLAIMS_AS_FILED_LIST,
  NOFA_DUMMY_PRIOR_ART,
  getClaimRecommendation,
  getRecommendationPillInfo,
  isClaimAcceptedInOfficeAction,
  isClaimHighValueForRecommendation,
} from "@/data/office-action-dummy-claims";

/** Claim with stable id so references can point to it; renumbering only changes .number, not .id */
export type ClaimWithId = { id: string; number: number; text: string };

const REF_PLACEHOLDER_REGEX = /\{\{ref:([^}]+)\}\}/g;

/** Replace {{ref:id}} in stored text with "claim N" (display number) or "Ref Not Found" if ref is cancelled */
function resolveRefsToDisplay(
  storedText: string,
  getDisplayNumber: (id: string) => number | undefined,
  cancelledClaimIds: Set<string>
): string {
  return storedText.replace(REF_PLACEHOLDER_REGEX, (_, refId: string) => {
    const id = refId.trim();
    if (cancelledClaimIds.has(id)) return "Ref Not Found";
    const n = getDisplayNumber(id);
    return n !== undefined ? `claim ${n}` : "claim ?";
  });
}

/** Replace "claim N" in display text with {{ref:id}} using display-number -> id lookup. Match 20 down to 1 to avoid "claim 2" in "claim 20". */
function parseDisplayToStored(
  displayText: string,
  getClaimIdByDisplayNumber: (n: number) => string | undefined
): string {
  let out = displayText;
  for (let n = 20; n >= 1; n--) {
    const id = getClaimIdByDisplayNumber(n);
    if (!id) continue;
    const re = new RegExp(`\\bclaim\\s+${n}\\b`, "gi");
    out = out.replace(re, `{{ref:${id}}}`);
  }
  return out;
}

/** Extract referenced claim ids from stored text */
function getRefIdsFromStoredText(storedText: string): string[] {
  const ids: string[] = [];
  let m: RegExpExecArray | null;
  const re = new RegExp(REF_PLACEHOLDER_REGEX.source, "g");
  while ((m = re.exec(storedText)) !== null) ids.push(m[1].trim());
  return [...new Set(ids)];
}

/** All claim ids this claim depends on (directly or transitively). Claim A depends on B if A's text has {{ref:B}}. */
function getTransitiveDependencyIds(
  claimId: string,
  claimsById: Map<string, ClaimWithId>
): Set<string> {
  const seen = new Set<string>();
  const stack = [claimId];
  while (stack.length > 0) {
    const cid = stack.pop()!;
    if (seen.has(cid)) continue;
    seen.add(cid);
    const claim = claimsById.get(cid);
    if (!claim) continue;
    const refs = getRefIdsFromStoredText(claim.text);
    refs.forEach((refId) => {
      if (!seen.has(refId)) stack.push(refId);
    });
  }
  seen.delete(claimId); // exclude self
  return seen;
}

function stripLeadingClaimNumber(text: string): string {
  return text.replace(/^\s*\d+\.\s*/, "").trim();
}

/** Escape for use in innerHTML so we don't inject tags */
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Build HTML for contentEditable: "claim N" and "Ref Not Found" segments become pill spans */
function buildClaimRefHtml(displayText: string): string {
  const re = /\bclaim\s+\d+\b|Ref Not Found/gi;
  const segments: string[] = [];
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(displayText)) !== null) {
    const isNotFound = m[0].toLowerCase() === "ref not found";
    const pillClass = isNotFound ? "claim-ref-pill claim-ref-pill-not-found" : "claim-ref-pill";
    segments.push(escapeHtml(displayText.slice(lastIndex, m.index)));
    segments.push(`<span class="${pillClass}" data-claim-ref="">${escapeHtml(m[0])}</span>`);
    lastIndex = m.index + m[0].length;
  }
  segments.push(escapeHtml(displayText.slice(lastIndex)));
  return segments.join("");
}

/** Get plain text from contentEditable (including text inside pill spans) */
function getTextFromContentEditable(el: HTMLElement): string {
  return el.innerText || el.textContent || "";
}

function placeCaretAtEnd(el: HTMLElement) {
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  sel.removeAllRanges();
  sel.addRange(range);
}

/** Get character offset of the cursor from the start of el (for save/restore) */
function getCaretOffset(el: HTMLElement): number {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return 0;
  const range = sel.getRangeAt(0).cloneRange();
  range.setStart(el, 0);
  return range.toString().length;
}

/** Set the cursor to the given character offset inside el */
function setCaretOffset(el: HTMLElement, offset: number) {
  const sel = window.getSelection();
  if (!sel) return;
  const text = el.innerText || el.textContent || "";
  const safeOffset = Math.max(0, Math.min(offset, text.length));
  const range = document.createRange();
  let passed = 0;
  const walk = (node: Node): boolean => {
    if (node.nodeType === Node.TEXT_NODE) {
      const len = (node.textContent || "").length;
      if (passed + len >= safeOffset) {
        range.setStart(node, safeOffset - passed);
        range.collapse(true);
        return true;
      }
      passed += len;
      return false;
    }
    for (let i = 0; i < node.childNodes.length; i++) {
      if (walk(node.childNodes[i])) return true;
    }
    return false;
  };
  walk(el);
  sel.removeAllRanges();
  sel.addRange(range);
}

/** Editor that shows "claim N" as pills and offers a dropdown when typing "claim" */
function ClaimRefEditor({
  displayText,
  onChangeStored,
  getClaimIdByNumber,
  revision,
  claimNumbers,
  currentClaimNumber,
  className,
  "aria-label": ariaLabel,
}: {
  displayText: string;
  onChangeStored: (storedText: string) => void;
  getClaimIdByNumber: (n: number) => string | undefined;
  revision: number;
  claimNumbers: number[];
  /** Number of the claim being edited; only earlier claims (1..currentClaimNumber-1) are valid refs */
  currentClaimNumber: number;
  className?: string;
  "aria-label"?: string;
}) {
  const elRef = useRef<HTMLDivElement | null>(null);
  const lastRevisionRef = useRef(revision);
  const isFocusedRef = useRef(false);
  const [showClaimPicker, setShowClaimPicker] = useState(false);
  const [pickerPosition, setPickerPosition] = useState({ top: 0, left: 0 });
  const pickerRef = useRef<HTMLDivElement | null>(null);

  const syncContent = useCallback(() => {
    const el = elRef.current;
    if (!el || isFocusedRef.current) return;
    const currentText = getTextFromContentEditable(el);
    if (currentText !== displayText) {
      el.innerHTML = buildClaimRefHtml(displayText);
      placeCaretAtEnd(el);
    }
  }, [displayText]);

  useEffect(() => {
    if (revision !== lastRevisionRef.current) {
      lastRevisionRef.current = revision;
      isFocusedRef.current = false;
      const el = elRef.current;
      if (el) {
        el.innerHTML = buildClaimRefHtml(displayText);
        placeCaretAtEnd(el);
      }
    } else {
      syncContent();
    }
  }, [revision, displayText, syncContent]);

  const handleInput = useCallback(() => {
    const el = elRef.current;
    if (!el) return;
    const text = getTextFromContentEditable(el);
    const stored = parseDisplayToStored(text, getClaimIdByNumber);
    onChangeStored(stored);

    const offset = getCaretOffset(el);
    el.innerHTML = buildClaimRefHtml(text);
    setCaretOffset(el, offset);

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const textBeforeCursor = segmentBeforeCursor(el, sel);
    const match = textBeforeCursor.match(/\bclaim\s*$/i);
    if (match) {
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      setPickerPosition({ top: rect.bottom + 4, left: rect.left });
      setShowClaimPicker(true);
    } else {
      setShowClaimPicker(false);
    }
  }, [getClaimIdByNumber, onChangeStored]);

  const insertClaimNumber = useCallback(
    (n: number) => {
      const el = elRef.current;
      if (!el) return;
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      document.execCommand("insertText", false, ` ${n}`);
      setShowClaimPicker(false);
      const text = getTextFromContentEditable(el);
      const stored = parseDisplayToStored(text, getClaimIdByNumber);
      onChangeStored(stored);
      el.innerHTML = buildClaimRefHtml(text);
      placeCaretAtEnd(el);
    },
    [getClaimIdByNumber, onChangeStored]
  );

  useEffect(() => {
    if (!showClaimPicker) return;
    const onMouseDown = (e: MouseEvent) => {
      const el = elRef.current;
      const picker = pickerRef.current;
      const t = e.target as Node;
      if (el && !el.contains(t) && picker && !picker.contains(t)) setShowClaimPicker(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [showClaimPicker]);

  return (
    <div className="relative">
      <div
        ref={elRef}
        contentEditable
        suppressContentEditableWarning
        onInput={handleInput}
        onFocus={() => { isFocusedRef.current = true; }}
        onBlur={() => {
          isFocusedRef.current = false;
          const el = elRef.current;
          if (el) {
            const text = getTextFromContentEditable(el);
            el.innerHTML = buildClaimRefHtml(text);
          }
        }}
        className={className}
        aria-label={ariaLabel}
        style={{ minHeight: "2.5rem" }}
      />
      {showClaimPicker && (
        <div
          ref={pickerRef}
          className="fixed z-50 rounded-md border bg-popover text-popover-foreground shadow-md py-1 min-w-[8rem] max-h-[12rem] overflow-auto"
          style={{ top: pickerPosition.top, left: pickerPosition.left }}
        >
          <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">Insert claim reference</p>
          {claimNumbers.map((n) => {
            const isValid = n < currentClaimNumber;
            return (
              <button
                key={n}
                type="button"
                disabled={!isValid}
                className={`w-full px-2 py-1.5 text-left text-sm ${isValid ? "hover:bg-accent hover:text-accent-foreground" : "opacity-50 cursor-not-allowed"}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  if (isValid) insertClaimNumber(n);
                }}
              >
                claim {n}
                {!isValid && (
                  <span className="block text-xs text-muted-foreground mt-0.5">Cannot depend on same or later claim</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Text before cursor in a contentEditable (for trigger detection) */
function segmentBeforeCursor(el: HTMLElement, sel: Selection): string {
  if (sel.rangeCount === 0) return "";
  const range = sel.getRangeAt(0).cloneRange();
  range.setStart(el, 0);
  return range.toString();
}

/** Textarea that grows/shrinks to fit its content (no extra blank space). */
function AutoHeightTextarea({
  value,
  onChange,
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
      {...props}
    />
  );
}

export default function OfficeActionResponseRevisionSuggestionsPage() {
  const [, params] = useRoute("/office-action-response/:id/revision-suggestions");
  const [, setLocation] = useLocation();

  const id = params?.id ? parseInt(params.id, 10) : NaN;
  const validId = !isNaN(id) && id > 0;

  const { data: project, isLoading, error } = useQuery<OfficeResponseProject>({
    queryKey: [`/api/office-response-projects/${id}`],
    enabled: validId,
  });

  const claimsList: OfficeResponseClaimAsFiled[] =
    project?.claimsAsFiledList && Array.isArray(project.claimsAsFiledList) && project.claimsAsFiledList.length > 0
      ? project.claimsAsFiledList
      : NOFA_DUMMY_CLAIMS_AS_FILED_LIST;

  const priorArtList = NOFA_DUMMY_PRIOR_ART;

  const [priorArtOpen, setPriorArtOpen] = useState(false);
  const [editableClaims, setEditableClaims] = useState<ClaimWithId[]>([]);
  const [showRevertConfirm, setShowRevertConfirm] = useState(false);
  const [cancelledClaimIds, setCancelledClaimIds] = useState<Set<string>>(new Set());
  const [revisionCounter, setRevisionCounter] = useState(0);
  const [evaluatingClaimId, setEvaluatingClaimId] = useState<string | null>(null);
  const evaluatingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const withIds: ClaimWithId[] = claimsList.map((c, i) => ({
      id: `c${i}`,
      number: c.number,
      text: c.text,
    }));
    const idByNumber = (n: number) => withIds.find((x) => x.number === n)?.id;
    const initial: ClaimWithId[] = withIds.map((claim) => ({
      ...claim,
      text: parseDisplayToStored(claim.text, idByNumber),
    }));
    setEditableClaims(initial);
  }, [claimsList.length]);

  const claimsById = useMemo(() => {
    const m = new Map<string, ClaimWithId>();
    (editableClaims.length > 0 ? editableClaims : []).forEach((c) => m.set(c.id, c));
    return m;
  }, [editableClaims]);

  const displayClaims: ClaimWithId[] =
    editableClaims.length > 0
      ? editableClaims
      : claimsList.map((c, i) => ({ id: `c${i}`, number: c.number, text: c.text }));

  /** Display numbers as if cancelled claims didn't exist: non-cancelled get 1, 2, 3, ... in order of original number */
  const { displayNumberById, claimIdByDisplayNumber } = useMemo(() => {
    const byId = new Map<string, number>();
    const byNum = new Map<number, string>();
    const sorted = [...displayClaims].sort((a, b) => a.number - b.number);
    let n = 0;
    for (const c of sorted) {
      if (!cancelledClaimIds.has(c.id)) {
        n += 1;
        byId.set(c.id, n);
        byNum.set(n, c.id);
      }
    }
    return { displayNumberById: byId, claimIdByDisplayNumber: byNum };
  }, [displayClaims, cancelledClaimIds]);

  const getDisplayNumber = useCallback(
    (id: string) => displayNumberById.get(id),
    [displayNumberById]
  );

  const getClaimIdByDisplayNumber = useCallback(
    (displayNum: number) => claimIdByDisplayNumber.get(displayNum),
    [claimIdByDisplayNumber]
  );

  const getTransitiveDeps = useCallback(
    (claimId: string) => getTransitiveDependencyIds(claimId, claimsById),
    [claimsById]
  );

  const hasDependencyWarning = useCallback(
    (claimId: string) => {
      const deps = getTransitiveDeps(claimId);
      return [...deps].some((id) => cancelledClaimIds.has(id));
    },
    [getTransitiveDeps, cancelledClaimIds]
  );

  /** True if this claim references any claim with number >= its own (invalid: cannot depend on same or later claim) */
  const hasLaterClaimDependency = useCallback(
    (claimId: string) => {
      const claim = claimsById.get(claimId);
      if (!claim) return false;
      const refIds = getRefIdsFromStoredText(claim.text);
      return refIds.some((refId) => {
        const refNumber = claimsById.get(refId)?.number;
        return refNumber !== undefined && refNumber >= claim.number;
      });
    },
    [claimsById]
  );

  const getClaimWarningMessage = useCallback(
    (claimId: string): string | null => {
      const cancelled = hasDependencyWarning(claimId);
      const later = hasLaterClaimDependency(claimId);
      if (cancelled && later) return "A claim this one depends on has been cancelled; this claim also references a same or later claim (e.g. claim 2 cannot depend on claim 3).";
      if (cancelled) return "A claim this one depends on has been cancelled.";
      if (later) return "This claim references a same or later claim number (e.g. claim 2 cannot depend on claim 3).";
      return null;
    },
    [hasDependencyWarning, hasLaterClaimDependency]
  );

  const handleClaimTextChange = (claimId: string, newStoredText: string) => {
    setEditableClaims((prev) => {
      const buildBase = (): ClaimWithId[] => {
        if (prev.length > 0) return prev;
        const withIds: ClaimWithId[] = claimsList.map((c, i) => ({
          id: `c${i}`,
          number: c.number,
          text: c.text,
        }));
        const idByNumber = (n: number) => withIds.find((x) => x.number === n)?.id;
        return withIds.map((claim) => ({ ...claim, text: parseDisplayToStored(claim.text, idByNumber) }));
      };
      const base = buildBase();
      return base.map((c) => (c.id === claimId ? { ...c, text: newStoredText } : c));
    });
  };

  const handleRevertAllClaims = () => {
    const withIds: ClaimWithId[] = claimsList.map((c, i) => ({
      id: `c${i}`,
      number: c.number,
      text: c.text,
    }));
    const idByNumber = (n: number) => withIds.find((x) => x.number === n)?.id;
    setEditableClaims(
      withIds.map((claim) => ({ ...claim, text: parseDisplayToStored(claim.text, idByNumber) }))
    );
    setRevisionCounter((r) => r + 1);
    setShowRevertConfirm(false);
  };

  const handleRevertClaim = useCallback(
    (claimId: string) => {
      const index = parseInt(claimId.slice(1), 10);
      if (Number.isNaN(index) || index < 0 || index >= claimsList.length) return;
      const withIds: ClaimWithId[] = claimsList.map((c, i) => ({
        id: `c${i}`,
        number: c.number,
        text: c.text,
      }));
      const idByNumber = (n: number) => withIds.find((x) => x.number === n)?.id;
      const originalStored = parseDisplayToStored(claimsList[index].text, idByNumber);
      setEditableClaims((prev) => {
        const base =
          prev.length > 0 ? prev : withIds.map((c) => ({ ...c, text: parseDisplayToStored(c.text, idByNumber) }));
        return base.map((c) => (c.id === claimId ? { ...c, text: originalStored } : c));
      });
      setRevisionCounter((r) => r + 1);
    },
    [claimsList]
  );

  const handleCancelClaim = useCallback((claimId: string) => {
    setCancelledClaimIds((prev) => {
      const next = new Set(prev);
      if (next.has(claimId)) next.delete(claimId);
      else next.add(claimId);
      return next;
    });
  }, []);

  const handleEvaluateClaim = useCallback((_claimId: string) => {
    // Placeholder: wire to your evaluation flow when ready
  }, []);

  const startEvaluateClaim = useCallback((claimId: string) => {
    if (evaluatingTimeoutRef.current) clearTimeout(evaluatingTimeoutRef.current);
    setEvaluatingClaimId(claimId);
    evaluatingTimeoutRef.current = setTimeout(() => {
      setEvaluatingClaimId(null);
      evaluatingTimeoutRef.current = null;
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (evaluatingTimeoutRef.current) clearTimeout(evaluatingTimeoutRef.current);
    };
  }, []);

  const handleAcceptRecommendation = useCallback(
    (claimId: string, claimNumber: number) => {
      const rec = getClaimRecommendation(claimNumber);
      if (rec.recommendedClaim === "Cancel claim") {
        setCancelledClaimIds((prev) => new Set(prev).add(claimId));
        return;
      }
      const stored = parseDisplayToStored(rec.recommendedClaim, getClaimIdByDisplayNumber);
      handleClaimTextChange(claimId, stored);
    },
    [getClaimIdByDisplayNumber]
  );

  const nonCancelledCount = useMemo(
    () => displayClaims.filter((c) => !cancelledClaimIds.has(c.id)).length,
    [displayClaims, cancelledClaimIds]
  );

  const handleGenerateNewClaims = useCallback(() => {
    if (nonCancelledCount >= 20) return;
    const toAdd = 20 - nonCancelledCount;
    const maxNumber = Math.max(0, ...editableClaims.map((c) => c.number));
    const placeholderText =
      "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.";
    const newClaims: ClaimWithId[] = [];
    for (let i = 0; i < toAdd; i++) {
      newClaims.push({
        id: `c${editableClaims.length + i}`,
        number: maxNumber + 1 + i,
        text: placeholderText,
      });
    }
    setEditableClaims((prev) => [...prev, ...newClaims]);
  }, [nonCancelledCount, editableClaims]);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setLocation(`/office-action-response/${id}/summary`)}
              className="flex-shrink-0"
              aria-label="Back to summary"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
              <FileText className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Office Action Response</h1>
              <p className="text-sm text-muted-foreground">
                {project?.name ?? "Office Response Project"} — Revision Suggestions
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowRevertConfirm(true)}
              className="shrink-0"
            >
              Revert All Claims
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleGenerateNewClaims}
              disabled={nonCancelledCount >= 20}
              className="shrink-0"
            >
              Generate New Claims
            </Button>
            <Button
              size="sm"
              onClick={() => setLocation(`/office-action-response/${id}/preview`)}
              className="shrink-0"
            >
              Continue
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <AlertDialog open={showRevertConfirm} onOpenChange={setShowRevertConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revert all claims?</AlertDialogTitle>
            <AlertDialogDescription>
              This will discard all edits and restore every claim to its original text. This cannot be undone. Are you sure?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleRevertAllClaims} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Revert All
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
              <h2 className="text-2xl font-bold">Revision Suggestions</h2>
              <p className="text-muted-foreground mt-1">
                Review each claim and its revision suggestions below.
              </p>
            </div>

            <Collapsible open={priorArtOpen} onOpenChange={setPriorArtOpen} defaultOpen={false}>
              <Card className="border-muted">
                <CollapsibleTrigger asChild>
                  <button
                    type="button"
                    className="w-full p-4 text-left flex items-center justify-between gap-2 hover:bg-muted/50 transition-colors rounded-lg"
                  >
                    <span className="font-medium">Prior Art References</span>
                    {priorArtOpen ? (
                      <ChevronDown className="w-4 h-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="w-4 h-4 shrink-0 text-muted-foreground" />
                    )}
                  </button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="px-4 pb-4 pt-0 border-t">
                    <div className="space-y-3 pt-4">
                      {priorArtList.map((ref, i) => (
                        <Card key={i} className="p-4 space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-medium text-muted-foreground uppercase">
                              {ref.is_patent ? "Patent" : "Non-patent"}
                            </span>
                            {ref.reference_link && (
                              <a
                                href={ref.reference_link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary text-sm inline-flex items-center gap-1 hover:underline"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Open
                              </a>
                            )}
                          </div>
                          <p className="font-medium">
                            {ref.is_patent && ref.patent_number
                              ? `${ref.patent_number}: ${ref.reference_title || "(No title)"}`
                              : (ref.reference_title || "(No title)")}
                          </p>
                          {ref.reference_summary && (
                            <div className="pt-1">
                              <p className="text-xs font-medium text-muted-foreground uppercase mb-1">What this reference covers</p>
                              <p className="text-sm text-muted-foreground">{ref.reference_summary}</p>
                            </div>
                          )}
                        </Card>
                      ))}
                    </div>
                  </div>
                </CollapsibleContent>
              </Card>
            </Collapsible>

            <a
              href="/Application_Draft.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="block"
            >
              <Card className="p-4 flex items-center justify-between gap-2 hover:bg-muted/50 transition-colors cursor-pointer border-muted">
                <span className="font-medium">See Filed Application</span>
                <ExternalLink className="w-4 h-4 shrink-0 text-muted-foreground" />
              </Card>
            </a>

            <div>
              <p className="font-medium text-foreground mb-3">Claims:</p>
              <div className="space-y-4">
              {displayClaims.map((claim) => {
                const warningMessage = getClaimWarningMessage(claim.id);
                const isCancelled = cancelledClaimIds.has(claim.id);
                const displayNum = getDisplayNumber(claim.id);
                const displayNumbers = [...claimIdByDisplayNumber.keys()].sort((a, b) => a - b);
                return (
                  <Card
                    key={claim.id}
                    className={`p-5 relative transition-opacity ${isCancelled ? "opacity-60" : ""}`}
                  >
                    <div className="flex flex-wrap items-center gap-2 mb-3">
                      <span
                        className={`font-semibold text-foreground shrink-0 ${isCancelled ? "line-through" : ""}`}
                      >
                        {isCancelled ? claim.number : displayNum ?? claim.number}.
                      </span>
                      <div className="flex flex-wrap items-center gap-2 ml-auto">
                        {isClaimAcceptedInOfficeAction(displayNum ?? claim.number) ? (
                          <span
                            className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                            title="Office action outcome"
                          >
                            Accepted
                          </span>
                        ) : (
                          <span
                            className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                            title="Office action outcome"
                          >
                            Rejected
                          </span>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => startEvaluateClaim(claim.id)}
                        >
                          Evaluate
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleCancelClaim(claim.id)}
                          className={cancelledClaimIds.has(claim.id) ? "border-amber-500 text-amber-600 dark:text-amber-400" : ""}
                        >
                          {cancelledClaimIds.has(claim.id) ? "Uncancel" : "Cancel"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleRevertClaim(claim.id)}
                        >
                          Revert
                        </Button>
                        {warningMessage && (
                          <div
                            className="text-amber-500 dark:text-amber-400 shrink-0"
                            title={warningMessage}
                          >
                            <AlertTriangle className="w-5 h-5" aria-hidden />
                          </div>
                        )}
                      </div>
                    </div>
                    <div className={`flex gap-3 ${isCancelled ? "line-through" : ""}`}>
                      <ClaimRefEditor
                        key={`${claim.id}-${revisionCounter}`}
                        displayText={stripLeadingClaimNumber(
                          resolveRefsToDisplay(claim.text, getDisplayNumber, cancelledClaimIds)
                        )}
                        onChangeStored={(stored) => handleClaimTextChange(claim.id, stored)}
                        getClaimIdByNumber={getClaimIdByDisplayNumber}
                        revision={revisionCounter}
                        claimNumbers={displayNumbers}
                        currentClaimNumber={displayNum ?? 0}
                        className="flex-1 text-sm text-muted-foreground bg-transparent border-none focus:outline-none focus:ring-0 p-0 font-sans leading-relaxed min-w-0 whitespace-pre-wrap [&_.claim-ref-pill]:bg-primary/15 [&_.claim-ref-pill]:text-primary [&_.claim-ref-pill]:rounded [&_.claim-ref-pill]:px-1 [&_.claim-ref-pill]:font-medium [&_.claim-ref-pill-not-found]:bg-destructive/15 [&_.claim-ref-pill-not-found]:text-destructive"
                        aria-label={`Claim ${claim.number} text`}
                      />
                    </div>
                    <Collapsible className="mt-4 pt-4 border-t border-border">
                      <CollapsibleTrigger className="flex flex-wrap items-center gap-2 w-full text-left text-sm font-medium text-foreground hover:text-foreground/90">
                        <span className="flex items-center gap-2 min-w-0">
                          <ChevronRight className="h-4 w-4 shrink-0 transition-transform data-[state=open]:rotate-90" />
                          Recommendation
                        </span>
                        {(() => {
                          const n = displayNum ?? claim.number;
                          const pill = getRecommendationPillInfo(n);
                          const showHighValue =
                            isClaimHighValueForRecommendation(n);
                          const highValuePill = showHighValue ? (
                            <span
                              className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200"
                              title="Marked high-value by AI"
                            >
                              High Value
                            </span>
                          ) : null;

                          if (pill.kind === "cancel") {
                            return (
                              <span
                                className="ml-auto shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                                title="Recommendation: cancel this claim"
                              >
                                Cancel
                              </span>
                            );
                          }
                          if (pill.kind === "modify") {
                            return (
                              <div className="ml-auto flex flex-wrap items-center gap-2">
                                <span
                                  className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                                  title="Recommendation: amend claim text"
                                >
                                  Modify
                                </span>
                                {highValuePill}
                              </div>
                            );
                          }
                          // keep
                          return (
                            <div className="ml-auto flex flex-wrap items-center gap-2">
                              <span
                                className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300 ${pill.keepBecauseDependentModified ? "ring-1 ring-green-600/50 dark:ring-green-400/40" : ""}`}
                                title={
                                  pill.keepBecauseDependentModified
                                    ? "Keep claim text as-is for now; a claim this depends on is being modified—revisit after amendment."
                                    : "Recommendation: keep claim as-is"
                                }
                              >
                                Keep
                                {pill.keepBecauseDependentModified && (
                                  <sup className="ml-0.5 font-bold text-green-700 dark:text-green-400" aria-hidden>
                                    *
                                  </sup>
                                )}
                                {pill.keepBecauseDependentModified && (
                                  <span className="sr-only">(keep because dependent claim is being modified)</span>
                                )}
                              </span>
                              {highValuePill}
                            </div>
                          );
                        })()}
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <div className="pt-3 space-y-3">
                          {evaluatingClaimId === claim.id ? (
                            <div className="flex items-center justify-center py-8 text-muted-foreground" aria-label="Loading recommendation">
                              <Loader2 className="h-8 w-8 animate-spin" />
                            </div>
                          ) : (
                              <>
                              <div>
                                <p className="text-xs font-medium text-muted-foreground uppercase mb-1">Recommended Claim</p>
                                <p className="text-sm text-foreground whitespace-pre-wrap">
                                  {getClaimRecommendation(claim.number).recommendedClaim}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs font-medium text-muted-foreground uppercase mb-1">Explanation</p>
                                <p className="text-sm text-muted-foreground">
                                  {getClaimRecommendation(claim.number).explanation}
                                </p>
                              </div>
                              <Button
                                type="button"
                                variant="default"
                                size="sm"
                                className="mt-2"
                                onClick={() => handleAcceptRecommendation(claim.id, claim.number)}
                              >
                                Accept Recommendation
                              </Button>
                            </>
                          )}
                        </div>
                      </CollapsibleContent>
                    </Collapsible>
                  </Card>
                );
              })}
            </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
