import type { BodyRegion, EventCategory, Stance, WorkCapacity } from "@/lib/ai/schema";
import { formatRecordDate, formatRecordRange } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import type { Claim, ClaimKind, ClaimStatus } from "@/lib/types";

export const KIND_LABELS: Record<ClaimKind, { one: string; many: string }> = {
  event: { one: "Timeline event", many: "Timeline" },
  finding: { one: "Finding", many: "Key findings" },
  contradiction: { one: "Contradiction", many: "Contradictions" },
  missing_record: { one: "Missing record", many: "Missing records" },
  diagnosis: { one: "Diagnosis", many: "Diagnoses" },
  medication: { one: "Medication", many: "Medications" },
  work_status: { one: "Work status", many: "Work status" },
  bill: { one: "Bill", many: "Bills" },
};
export const CLAIM_STATUS_LABELS: Record<ClaimStatus, string> = {
  unreviewed: "To check",
  verified: "Verified",
  corrected: "Corrected",
  rejected: "Rejected",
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

export const REGION_LABELS: Record<BodyRegion, string> = {
  head: "Head", neck: "Neck", shoulder: "Shoulder", arm: "Arm", hand: "Hand", chest: "Chest", abdomen: "Abdomen",
  back: "Back", hip: "Hip", leg: "Leg", knee: "Knee", foot: "Foot", other: "Other",
};

export const CAPACITY_LABELS: Record<WorkCapacity, string> = {
  full: "Full duty",
  restricted: "Restricted duty",
  off: "Off work",
};

/** The one-line context above a claim: its date, category, or stance. */
export function claimContext(claim: Claim): string {
  if (claim.kind === "event") {
    const date = formatRecordRange(claim.date_text, claim.end_date_text);
    return claim.data.category ? `${date}, ${CATEGORY_LABELS[claim.data.category].toLowerCase()}` : date;
  }
  const { data } = claim;
  if (claim.kind === "finding" && data.stance) return STANCE_LABELS[data.stance];
  if (claim.kind === "diagnosis") {
    return [data.body_region && REGION_LABELS[data.body_region], data.code, data.pre_existing && "existed before the incident"].filter(Boolean).join(", ");
  }
  if (claim.kind === "medication") return data.dose ?? "No dose stated";
  if (claim.kind === "work_status") {
    return `${formatRecordRange(claim.date_text, claim.end_date_text)}${data.capacity ? `, ${CAPACITY_LABELS[data.capacity].toLowerCase()}` : ""}`;
  }
  if (claim.kind === "bill") {
    return `${formatRecordDate(claim.date_text)}, ${formatMoney(data.billed ?? 0)} billed, ${formatMoney(data.paid ?? 0)} paid`;
  }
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
        {claim.kind === "bill" && claim.original.data && ` (${formatMoney(claim.original.data.billed ?? 0)} billed, ${formatMoney(claim.original.data.paid ?? 0)} paid)`}
      </del>
    </p>
  );
}
