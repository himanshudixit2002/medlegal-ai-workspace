import type { CaseOverview, Profile } from "./types";

export interface QueueSection {
  title: string;
  hint: string;
  cases: CaseOverview[];
}

/** Overdue and soonest first, then cases without a due date, oldest first. */
const byDueDate = (a: CaseOverview, b: CaseOverview) =>
  (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || a.created_at.localeCompare(b.created_at);

/** Splits cases into what this person should do next. Every open case lands in one section at most. */
export function buildQueue(cases: CaseOverview[], profile: Pick<Profile, "id" | "role">): QueueSection[] {
  const open = [...cases].sort(byDueDate);
  const needsAnalysis = (kase: CaseOverview) => kase.status !== "approved" && (!kase.has_output || kase.has_new_documents);
  const reviewable = open.filter((kase) => kase.status !== "approved" && kase.has_output);

  if (profile.role === "reviewer") {
    return [
      { title: "Assigned to you", hint: "Check each claim, then approve the summary.", cases: reviewable.filter((kase) => kase.assigned_reviewer === profile.id) },
      { title: "Not assigned to anyone", hint: "Pick up any of these.", cases: reviewable.filter((kase) => !kase.assigned_reviewer) },
    ];
  }
  return [
    { title: "Needs analysis", hint: "New cases, and cases with documents Claude hasn't read.", cases: open.filter(needsAnalysis) },
    { title: "Ready to send", hint: "Approved, but not in the CRM yet.", cases: open.filter((kase) => kase.status === "approved" && !kase.crm_sent_at) },
    { title: "With reviewers", hint: "Waiting for claims to be checked.", cases: reviewable.filter((kase) => !needsAnalysis(kase)) },
  ];
}
