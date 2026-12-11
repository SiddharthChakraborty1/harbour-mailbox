import type { RequestSummary } from "../types";

// AI classification of the newest client message waiting to be sorted.
// A hint for staff only: it never sorts, assigns or closes anything itself.
const labels = {
  pending: "AI classification pending…",
  requires_attention: "AI classification: Requires attention",
  no_action_needed: "AI classification: No action needed",
  needs_review: "AI classification: Needs review",
  skipped: "Review manually · AI classification skipped",
  unavailable: "Review manually · AI classification unavailable",
};

export default function TriageLabel({ value }: { value: RequestSummary["triage_label"] }) {
  if (!value) return null;
  return <span className="small opening-label" data-status={value} title="AI hint about the client message waiting to be sorted">
    {labels[value]}
  </span>;
}
