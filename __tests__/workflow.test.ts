import { describe, expect, it } from "vitest";
import { buildFeed, type ActivityRow } from "@/lib/activity";
import { DEMO_CLAIMS } from "@/lib/demo-case";
import { checkLocally } from "@/lib/local-check";
import type { CaseOverview } from "@/lib/types";
import { buildQueue } from "@/lib/work-queue";

const kase = (id: string, over: Partial<CaseOverview>): CaseOverview => ({
  id, case_code: id, claimant_alias: id, specialty: "Orthopedics", urgency: "low", status: "ai_drafted", due_date: null,
  assigned_reviewer: null, reviewer_name: null, created_at: "2026-01-01", updated_at: "2026-01-01", approved_at: null,
  crm_sent_at: null, has_output: true, document_count: 1, claims_total: 1, claims_reviewed: 0, has_new_documents: false,
  created_by: null, incident_date: null, open_tasks: 0, next_deadline: null, ...over,
});

describe("buildQueue", () => {
  const cases = [
    kase("new", { status: "pending", has_output: false }),
    kase("failed", { status: "needs_human_review", has_output: false }),
    kase("stale", { has_new_documents: true }),
    kase("mine-later", { assigned_reviewer: "me", due_date: "2027-02-01" }),
    kase("mine-soon", { assigned_reviewer: "me", due_date: "2027-01-01" }),
    kase("theirs", { assigned_reviewer: "other" }),
    kase("approved", { status: "approved" }),
    kase("sent", { status: "approved", crm_sent_at: "2026-02-01" }),
  ];
  const ids = (role: "staff" | "reviewer") => buildQueue(cases, { id: "me", role }).map((section) => section.cases.map((item) => item.id));

  it("sorts staff work into analysis, sending, and waiting", () => {
    expect(ids("staff")).toEqual([["new", "failed", "stale"], ["approved"], ["mine-soon", "mine-later", "theirs"]]);
  });

  it("shows reviewers their own cases by due date, then unassigned ones", () => {
    expect(ids("reviewer")).toEqual([["mine-soon", "mine-later"], ["stale"]]);
  });
});

describe("buildFeed", () => {
  const row = (id: number, action: string, actor_id: string, detail = {}): ActivityRow => ({
    id, action, actor_id, detail, created_at: `2026-01-01T00:00:0${id}Z`,
  });

  it("folds one person's consecutive claim checks and keeps comments in order", () => {
    const feed = buildFeed(
      [row(1, "created", "a", { documents: 2 }), row(2, "claim_verified", "b", { text: "One" }), row(3, "claim_rejected", "b", { text: "Two" }), row(5, "claim_verified", "b", { text: "Three" })],
      [{ id: "c1", author_id: "a", body: "Looks odd", created_at: "2026-01-01T00:00:04Z" }],
      { a: "Ann", b: "Ben" },
    );
    expect(feed.map((entry) => `${entry.actor} ${entry.text}`)).toEqual([
      "Ben checked claims (1 action)",
      "Ann commented",
      "Ben checked claims (2 actions)",
      "Ann created the case with 2 documents",
    ]);
    expect(feed[2]!.items).toEqual(["Rejected: Two", "Verified: One"]);
  });
});

describe("checkLocally", () => {
  const unfound = DEMO_CLAIMS.find((claim) => !claim.grounded)!;

  it("follows the database's rule for quotes that weren't found", () => {
    expect(checkLocally(unfound, { status: "verified" }).ok).toBe(false);
    expect(checkLocally(unfound, { status: "verified", note: "Called the clinic" }).ok).toBe(true);
  });

  it("restores the original wording on undo", () => {
    const corrected = checkLocally(DEMO_CLAIMS[0]!, { status: "corrected", text: "Changed", date_text: "2025-03-04" });
    if (!corrected.ok) throw new Error(corrected.error);
    expect(corrected.data.text).toBe("Changed");
    expect(checkLocally(corrected.data, { status: "unreviewed" })).toMatchObject({ ok: true, data: DEMO_CLAIMS[0] });
  });
});
