import Link from "next/link";
import { formatRecordDate } from "@/lib/dates";
import type { CaseOverview } from "@/lib/types";
import { CaseStatusBadge, UrgencyLabel } from "./badges";

export function DueDate({ kase, today }: { kase: CaseOverview; today: string }) {
  if (!kase.due_date) return null;
  const late = kase.due_date < today && kase.status !== "approved";
  return (
    <span className={late ? "font-semibold text-red-700" : "text-muted"}>
      {late ? "Overdue, " : "Due "}
      {formatRecordDate(kase.due_date)}
    </span>
  );
}

export function ClaimProgress({ kase }: { kase: CaseOverview }) {
  if (kase.claims_total === 0) return null;
  return (
    <span className="flex items-center gap-2 text-xs text-muted tabular-nums">
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-line" aria-hidden>
        <span className="block h-full bg-petrol" style={{ width: `${(kase.claims_reviewed / kase.claims_total) * 100}%` }} />
      </span>
      {kase.claims_reviewed} of {kase.claims_total} checked
    </span>
  );
}

/** A compact case card for the home page, the board, and phone lists. */
export function CaseCard({ kase, today, showStatus = true }: { kase: CaseOverview; today: string; showStatus?: boolean }) {
  return (
    <Link href={`/cases/${kase.id}`} className="card block space-y-2 p-4 text-sm hover:border-petrol">
      <span className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold">{kase.claimant_alias}</span>
        {showStatus && <CaseStatusBadge status={kase.status} />}
      </span>
      <span className="flex flex-wrap gap-x-4 gap-y-1">
        <span className="text-muted">{kase.case_code}</span>
        {kase.has_output && (
          <>
            <span>{kase.specialty}</span>
            <UrgencyLabel urgency={kase.urgency} />
          </>
        )}
      </span>
      <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <ClaimProgress kase={kase} />
        <DueDate kase={kase} today={today} />
      </span>
      {kase.has_new_documents && <span className="block text-xs font-semibold text-amber-800">New documents not analyzed yet</span>}
    </Link>
  );
}
