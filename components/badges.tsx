import type { RunStatus } from "@/lib/ai/validator";
import type { CaseStatus, ClaimStatus, Urgency } from "@/lib/types";
import { CLAIM_STATUS_LABELS } from "./claim-content";
import { Icon, type IconName } from "./icons";

export const CASE_STATUS_LABELS: Record<CaseStatus, string> = {
  pending: "Pending",
  ai_drafted: "AI drafted",
  needs_human_review: "Needs human review",
  approved: "Approved",
};

const CASE_STATUS_STYLES: Record<CaseStatus, string> = {
  pending: "bg-slate-200 text-slate-800",
  ai_drafted: "bg-sky-100 text-sky-900",
  needs_human_review: "bg-amber-100 text-amber-950",
  approved: "bg-emerald-100 text-emerald-900",
};

const RUN_STATUS: Record<RunStatus, [label: string, className: string]> = {
  success: ["Success", "bg-emerald-100 text-emerald-900"],
  repaired: ["Repaired", "bg-sky-100 text-sky-900"],
  failed_validation: ["Failed validation", "bg-amber-100 text-amber-950"],
  api_error: ["API error", "bg-red-100 text-red-900"],
};

const URGENCY: Record<Urgency, [label: string, className: string]> = {
  low: ["Low", "bg-slate-400"],
  medium: ["Medium", "bg-amber-500"],
  high: ["High", "bg-red-600"],
};

export const CLAIM_STATUS: Record<ClaimStatus, { label: string; icon: IconName; className: string }> = {
  unreviewed: { label: CLAIM_STATUS_LABELS.unreviewed, icon: "circle", className: "text-slate-500" },
  verified: { label: CLAIM_STATUS_LABELS.verified, icon: "check", className: "text-emerald-700" },
  corrected: { label: CLAIM_STATUS_LABELS.corrected, icon: "pencil", className: "text-amber-700" },
  rejected: { label: CLAIM_STATUS_LABELS.rejected, icon: "cross", className: "text-red-700" },
};

function Badge({ label, className }: { label: string; className: string }) {
  return (
    <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${className}`}>
      {label}
    </span>
  );
}

export const CaseStatusBadge = ({ status }: { status: CaseStatus }) => (
  <Badge label={CASE_STATUS_LABELS[status]} className={CASE_STATUS_STYLES[status]} />
);

export function RunStatusBadge({ status }: { status: RunStatus }) {
  const [label, className] = RUN_STATUS[status];
  return <Badge label={label} className={className} />;
}

export function UrgencyLabel({ urgency }: { urgency: Urgency }) {
  const [label, className] = URGENCY[urgency];
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`size-2 rounded-full ${className}`} aria-hidden />
      {label}
    </span>
  );
}

export function ClaimStatusLabel({ status }: { status: ClaimStatus }) {
  const { label, icon, className } = CLAIM_STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap ${className}`}>
      <Icon name={icon} className="size-4" />
      {label}
    </span>
  );
}

export function SafetyBadge() {
  return (
    <span className="inline-block rounded border border-petrol/25 bg-petrol/5 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-petrol">
      HIPAA-Safe Demo • 100% Synthetic Data Only
    </span>
  );
}
