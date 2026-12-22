import { readBills } from "./bills";
import { formatRecordDate } from "./dates";
import { findGaps } from "./gaps";
import type { Claim, TaskRow } from "./types";

export interface Suggestion {
  /** Stable for the same problem, so accepting or dismissing it is remembered. */
  source_key: string;
  title: string;
  reason: string;
}

const shorten = (text: string) => (text.length > 120 ? `${text.slice(0, 117)}…` : text);

/** Turns problems in a case into tasks a person can accept or dismiss. Plain rules, not AI. */
export function suggestTasks(claims: Claim[], existing: Pick<TaskRow, "source_key">[]): Suggestion[] {
  const known = new Set(existing.map((task) => task.source_key));
  const current = claims.filter((claim) => claim.status !== "rejected");
  const of = (kind: Claim["kind"]) => current.filter((claim) => claim.kind === kind);
  const gaps = findGaps(
    of("event").map((claim) => ({ category: claim.data.category ?? "other", date: claim.date_text, endDate: claim.end_date_text })),
  );

  return [
    ...of("contradiction").map((claim) => ({
      source_key: `contradiction:${claim.original.text}`,
      title: `Resolve: ${shorten(claim.text)}`,
      reason: "Two records disagree",
    })),
    ...of("missing_record").map((claim) => ({
      source_key: `missing:${claim.original.text}`,
      title: `Get: ${shorten(claim.text)}`,
      reason: "The records mention it but don't include it",
    })),
    ...gaps.map((gap) => ({
      source_key: `gap:${gap.from}:${gap.to}`,
      title: `Ask about the ${gap.days} days without treatment from ${formatRecordDate(gap.from)}`,
      reason: "Treatment gap of more than 30 days",
    })),
    ...readBills(current)
      .filter((line) => line.duplicateOf)
      .map((line) => ({
        source_key: `bill:${line.claim.original.text}:${line.claim.original.date_text}:${line.billed}`,
        title: `Ask ${line.provider} about a possible double charge for ${shorten(line.claim.text)}`,
        reason: "Same date, service, and amount as another bill",
      })),
  ]
    .map((item) => ({ ...item, source_key: item.source_key.slice(0, 300) }))
    .filter((item, index, all) => !known.has(item.source_key) && all.findIndex((other) => other.source_key === item.source_key) === index);
}
