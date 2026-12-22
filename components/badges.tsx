import type { RunStatus } from "@/lib/ai/validator";
import type { CaseStatus, Urgency } from "@/lib/types";

const CASE_STATUS: Record<CaseStatus, [label: string, className: string]> = {
  pending: ["Pending", "bg-slate-200 text-slate-800"],
  ai_drafted: ["AI drafted", "bg-sky-100 text-sky-900"],
  needs_human_review: ["Needs human review", "bg-amber-100 text-amber-950"],
  approved: ["Approved", "bg-emerald-100 text-emerald-900"],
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

function Badge({ value: [label, className] }: { value: [string, string] }) {
  return (
    <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${className}`}>
      {label}
    </span>
  );
}

export const CaseStatusBadge = ({ status }: { status: CaseStatus }) => <Badge value={CASE_STATUS[status]} />;
export const RunStatusBadge = ({ status }: { status: RunStatus }) => <Badge value={RUN_STATUS[status]} />;

export function UrgencyLabel({ urgency }: { urgency: Urgency }) {
  const [label, className] = URGENCY[urgency];
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`size-2 rounded-full ${className}`} aria-hidden />
      {label}
    </span>
  );
}

export function SafetyBadge() {
  return (
    <span className="inline-block rounded border border-petrol/25 bg-petrol/5 px-2 py-0.5 text-xs font-medium text-petrol">
      HIPAA-Safe Demo • 100% Synthetic Data Only
    </span>
  );
}
