import type { EventCategory, Stance } from "@/lib/ai/schema";
import { formatRecordRange } from "@/lib/dates";
import type { Claim, ClaimKind } from "@/lib/types";

export const KIND_LABELS: Record<ClaimKind, { one: string; many: string }> = {
  event: { one: "Timeline event", many: "Timeline" },
  finding: { one: "Finding", many: "Key findings" },
  contradiction: { one: "Contradiction", many: "Contradictions" },
  missing_record: { one: "Missing record", many: "Missing records" },
};
export const KINDS = Object.keys(KIND_LABELS) as ClaimKind[];

export const CATEGORY_LABELS: Record<EventCategory, string> = {
  injury: "Injury",
  visit: "Visit",
  imaging: "Imaging",
  procedure: "Procedure",
  therapy: "Therapy",
  medication: "Medication",
  evaluation: "Evaluation",
  work_status: "Work status",
  other: "Other",
};

export const STANCE_LABELS: Record<Stance, string> = {
  supports: "Supports the claim",
  challenges: "Challenges the claim",
  neutral: "Neutral",
};

/** The one-line context above a claim: its date, category, or stance. */
export function claimContext(claim: Claim): string {
  if (claim.kind === "event") {
    const date = formatRecordRange(claim.date_text, claim.end_date_text);
    return claim.data.category ? `${date}, ${CATEGORY_LABELS[claim.data.category].toLowerCase()}` : date;
  }
  if (claim.kind === "finding" && claim.data.stance) return STANCE_LABELS[claim.data.stance];
  return KIND_LABELS[claim.kind].one;
}

/** What Claude originally wrote, shown when a reviewer changed it. */
export function OriginalClaim({ claim }: { claim: Claim }) {
  if (claim.status !== "corrected") return null;
  const { text, date_text, end_date_text } = claim.original;
  const dateChanged = date_text !== claim.date_text || end_date_text !== claim.end_date_text;
  return (
    <p className="mt-1 text-xs text-muted">
      Claude wrote:{" "}
      <del>
        {dateChanged && `${formatRecordRange(date_text, end_date_text)}: `}
        {text}
      </del>
    </p>
  );
}
