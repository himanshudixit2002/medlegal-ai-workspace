import { readBills } from "./bills";
import type { CaseRow, Claim, RecordRequest, TaskRow } from "./types";

export interface ReadinessStep {
  label: string;
  done: boolean;
  /** What is left, when it isn't done. */
  detail: string;
  /** The case page where it gets done. */
  tab: "" | "/review" | "/records" | "/follow-up" | "/bills";
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What still stands between a case and a finished report. A checklist rather than a score. */
export function assessReadiness(
  kase: Pick<CaseRow, "structured_output" | "status">,
  claims: Claim[],
  hasNewDocuments: boolean,
  requests: Pick<RecordRequest, "status" | "record_name">[],
  tasks: Pick<TaskRow, "status">[],
): ReadinessStep[] {
  const current = claims.filter((claim) => claim.status !== "rejected");
  const unchecked = claims.filter((claim) => claim.status === "unreviewed").length;
  const settled = new Set(requests.filter((item) => item.status === "received" || item.status === "unavailable").map((item) => item.record_name));
  const missing = current.filter((claim) => claim.kind === "missing_record" && !settled.has(claim.text)).length;
  const duplicates = readBills(claims).filter((line) => line.duplicateOf).length;
  const open = tasks.filter((task) => task.status === "open").length;

  return [
    {
      label: "Records analyzed",
      done: kase.structured_output !== null && !hasNewDocuments,
      detail: kase.structured_output === null ? "Not analyzed yet" : "New documents haven't been analyzed",
      tab: "/records",
    },
    { label: "Claims checked", done: claims.length > 0 && unchecked === 0, detail: claims.length === 0 ? "No claims yet" : `${count(unchecked, "claim")} left`, tab: "/review" },
    { label: "Missing records settled", done: claims.length > 0 && missing === 0, detail: `${count(missing, "record")} still missing`, tab: "/follow-up" },
    { label: "Bills free of duplicates", done: claims.length > 0 && duplicates === 0, detail: `${count(duplicates, "possible duplicate")}`, tab: "/bills" },
    { label: "Tasks finished", done: open === 0, detail: `${count(open, "task")} open`, tab: "/follow-up" },
    { label: "Summary approved", done: kase.status === "approved", detail: "Waiting for a reviewer", tab: "/review" },
  ];
}
