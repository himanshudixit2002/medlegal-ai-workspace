export interface ActivityRow {
  id: number;
  actor_id: string | null;
  action: string;
  detail: { text?: string; note?: string; documents?: number; outcome?: string; reviewer_id?: string; pages?: number; days?: number };
  created_at: string;
}

export interface FeedEntry {
  key: string;
  actor: string;
  at: string;
  text: string;
  /** Individual claim checks folded into one entry. */
  items?: string[];
  comment?: string;
}

const CLAIM_VERBS: Record<string, string> = {
  claim_verified: "Verified",
  claim_corrected: "Corrected",
  claim_rejected: "Rejected",
  claim_unreviewed: "Cleared the check on",
};

const RUN_TEXT: Record<string, string> = {
  analysis_success: "ran the analysis. It passed validation.",
  analysis_repaired: "ran the analysis. The first response failed validation and the retry fixed it.",
  analysis_failed_validation: "ran the analysis. It failed validation twice, so the case was flagged.",
  analysis_api_error: "ran the analysis. Claude couldn't be reached or didn't finish.",
};

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function describe(row: ActivityRow, names: Record<string, string>): string {
  const { detail } = row;
  switch (row.action) {
    case "created":
      return `created the case with ${plural(detail.documents ?? 0, "document")}`;
    case "documents_added":
      return `added ${plural(detail.documents ?? 0, "document")}`;
    case "assigned":
      return detail.reviewer_id ? `assigned ${names[detail.reviewer_id] ?? "a reviewer"}` : "removed the reviewer";
    case "summary_edited":
      return "edited the summary";
    case "approved":
      return "approved the summary";
    case "reopened":
      return "reopened the case";
    case "claim_added":
      return `added a claim Claude missed: ${detail.text ?? ""}`;
    case "pages_excluded":
      return detail.pages === 0 ? `put every page of ${detail.text} back` : `left ${plural(detail.pages ?? 0, "page")} of ${detail.text} out of the analysis`;
    case "task_added":
      return `added a task: ${detail.text ?? ""}`;
    case "task_done":
      return `finished a task: ${detail.text ?? ""}`;
    case "task_open":
      return `reopened a task: ${detail.text ?? ""}`;
    case "task_dismissed":
      return `dismissed a task: ${detail.text ?? ""}`;
    case "request_draft":
      return `moved a request back to not sent: ${detail.text ?? ""}`;
    case "request_sent":
      return `sent a request: ${detail.text ?? ""}`;
    case "request_received":
      return `received a record: ${detail.text ?? ""}`;
    case "request_unavailable":
      return `marked a record as not existing: ${detail.text ?? ""}`;
    case "share_created":
      return `created a share link that works for ${plural(detail.days ?? 0, "day")}`;
    case "share_revoked":
      return "turned off a share link";
    case "share_viewed":
      return "opened the shared report";
    case "crm_sent":
      return "sent the case to the CRM";
    default: {
      const text = RUN_TEXT[row.action] ?? row.action.replaceAll("_", " ");
      return detail.outcome === "stale" ? `${text} The case had changed, so the result wasn't applied.` : text;
    }
  }
}

/** Merges activity and comments, newest first, folding runs of claim checks by one person. */
export function buildFeed(
  activity: ActivityRow[],
  comments: { id: string; author_id: string | null; body: string; created_at: string }[],
  names: Record<string, string>,
): FeedEntry[] {
  const nameOf = (id: string | null) => (id && names[id]) || "Someone";
  const rows = [
    ...activity.map((row) => ({ at: row.created_at, actor: row.actor_id, row, comment: null }) as const),
    ...comments.map((comment) => ({ at: comment.created_at, actor: comment.author_id, row: null, comment }) as const),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  const feed: FeedEntry[] = [];
  let previousChecker: string | null | undefined; // undefined when the last row wasn't a claim check
  for (const { at, actor, row, comment } of rows) {
    if (comment) {
      feed.push({ key: comment.id, actor: nameOf(actor), at, text: "commented", comment: comment.body });
      previousChecker = undefined;
      continue;
    }
    const verb = CLAIM_VERBS[row.action];
    if (!verb) {
      feed.push({ key: `a${row.id}`, actor: row.action === "share_viewed" ? "A visitor" : nameOf(actor), at, text: describe(row, names) });
      previousChecker = undefined;
      continue;
    }
    if (previousChecker !== actor) feed.push({ key: `a${row.id}`, actor: nameOf(actor), at, text: "", items: [] });
    previousChecker = actor;
    const entry = feed.at(-1)!;
    const item = `${verb}: ${row.detail.text ?? "a claim"}${row.detail.note ? ` (${row.detail.note})` : ""}`;
    entry.items = [...(entry.items ?? []), item];
    entry.text = `checked claims (${plural(entry.items.length, "action")})`;
  }
  return feed;
}
