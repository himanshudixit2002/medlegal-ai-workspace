import "server-only";
import type { CalendarItem } from "./calendar";
import { getCaseOverviews } from "./cases";
import { createClient } from "./supabase/server";
import type { TaskRow } from "./types";

export interface AgendaTask extends TaskRow {
  case: { case_code: string; claimant_alias: string } | null;
}

export async function getTasks(): Promise<AgendaTask[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("tasks")
    .select("id, case_id, kind, title, due_date, assignee_id, status, source_key, completed_at, created_at, case:cases!case_id(case_code, claimant_alias)")
    .eq("status", "open")
    .order("due_date")
    .limit(500)
    .overrideTypes<AgendaTask[], { merge: false }>();
  if (error) throw new Error(`Could not load tasks: ${error.message}`);
  return data;
}

/** Everything with a date: tasks, deadlines, case due dates, and record follow-ups. */
export async function getAgenda(tasks: AgendaTask[]): Promise<CalendarItem[]> {
  const supabase = await createClient();
  type Row = { id: string; record_name: string; follow_up_on: string; case_id: string; case: { case_code: string } | null };
  const [cases, requests] = await Promise.all([
    getCaseOverviews(),
    supabase
      .from("record_requests")
      .select("id, record_name, follow_up_on, case_id, case:cases!case_id(case_code)")
      .eq("status", "sent")
      .limit(500)
      .overrideTypes<Row[], { merge: false }>(),
  ]);
  if (requests.error) throw new Error(`Could not load record requests: ${requests.error.message}`);

  return [
    ...tasks.flatMap((task) =>
      task.due_date
        ? [{ id: task.id, date: task.due_date, title: task.title, kind: task.kind, caseId: task.case_id, caseCode: task.case?.case_code ?? "", done: false }]
        : [],
    ),
    ...cases.flatMap((kase) =>
      kase.due_date
        ? [{ id: `case-${kase.id}`, date: kase.due_date, title: `${kase.claimant_alias} is due`, kind: "case" as const, caseId: kase.id, caseCode: kase.case_code, done: kase.status === "approved" }]
        : [],
    ),
    ...requests.data.flatMap((item) =>
      item.follow_up_on
        ? [{ id: `request-${item.id}`, date: item.follow_up_on, title: `Follow up: ${item.record_name}`, kind: "request" as const, caseId: item.case_id, caseCode: item.case?.case_code ?? "", done: false }]
        : [],
    ),
  ].sort((a, b) => a.date.localeCompare(b.date));
}
