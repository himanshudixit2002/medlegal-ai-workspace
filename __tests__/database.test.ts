import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { createDatabase, createUser, runAs, SCHEMA, SCHEMA_V1, SCHEMA_V2, type ApiRole, type Row } from "./helpers/database";

let db: PGlite;
let staff: string;
let reviewer: string;
let otherStaff: string;

const as =
  (role: ApiRole, user: () => string | null) =>
  <T extends Row = Row>(sql: string, params: unknown[] = []) =>
    runAs<T>(db, role, user(), sql, params);
const asStaff = as("authenticated", () => staff);
const asReviewer = as("authenticated", () => reviewer);
const asAnon = as("anon", () => null);
const asServer = as("service_role", () => null);

const DOCS = [{ title: "Clinic note", kind: "visit", pages: ["Shoulder pain since 03/04/2025.", "Page two."] }];

const createCase = async (assigned: string | null = null) => {
  const { rows } = await asStaff<{ id: string }>("select create_case('Alias', 'a@example.com', $1, null, $2) as id", [
    assigned,
    DOCS,
  ]);
  return rows[0]!.id;
};

const claim = (over: Row = {}) => ({
  kind: "finding",
  text: "Shoulder pain",
  date_text: null,
  end_date_text: null,
  data: {},
  sources: [],
  grounded: true,
  ...over,
});

const analyze = async (id: string, options: { claims?: Row[]; status?: string; revision?: number; update?: Row | null } = {}) => {
  const { claims = [claim()], status = "success", revision = 1 } = options;
  const update =
    options.update === undefined
      ? {
          status: "ai_drafted",
          structured_output: { draft_summary: "Draft", specialty: "Orthopedics", urgency: "low", contradictions: [] },
        }
      : options.update;
  const run = {
    prompt_version: "v2.0", model: "m", status, confidence_score: 0.9, latency_ms: 5, retry_count: 0,
    raw_response: {}, triggered_by: staff,
  };
  const { rows } = await asServer<{ outcome: string }>("select apply_ai_run($1, $2, $3, $4, $5) as outcome", [
    id, revision, run, update, JSON.stringify(claims),
  ]);
  return rows[0]!.outcome;
};

const getCase = async (id: string) => (await db.query<Row>("select * from cases where id = $1", [id])).rows[0]!;
const getClaims = async (id: string) =>
  (await db.query<Row>("select * from claims where case_id = $1 order by position", [id])).rows;

beforeAll(async () => {
  db = await createDatabase(SCHEMA, SCHEMA); // Twice, to prove it can be re-run.
  staff = await createUser(db, "staff@example.com", "staff");
  reviewer = await createUser(db, "reviewer@example.com", "reviewer");
  otherStaff = await createUser(db, "admin@example.com", "admin");
}, 30_000);

describe("accounts", () => {
  it("gives unknown roles staff access, not reviewer access", async () => {
    const { rows } = await db.query<Row>("select role from profiles where id = $1", [otherStaff]);
    expect(rows[0]!.role).toBe("staff");
  });

  it("stops users changing their own role", async () => {
    await expect(asStaff("update profiles set role = 'reviewer'")).rejects.toThrow(/permission denied/);
  });

  it.each(["profiles", "cases", "ai_runs", "documents", "document_pages", "claims", "comments", "activity", "questions", "ai_calls", "case_overview",
    "playbooks", "tasks", "record_requests", "drafts", "draft_versions", "shares", "notifications"])(
    "hides %s from signed-out visitors",
    async (table) => {
      await expect(asAnon(`select * from ${table}`)).rejects.toThrow(/permission denied/);
    },
  );
});

describe("creating cases", () => {
  it("stores documents by page with a fingerprint", async () => {
    const id = await createCase(reviewer);
    const { rows } = await asReviewer("select * from documents where case_id = $1", [id]);
    expect(rows[0]).toMatchObject({ title: "Clinic note", page_count: 2, created_by: staff });
    expect(rows[0]!.fingerprint).toMatch(/^[0-9a-f]{64}$/);
  });

  it("rejects reviewers, direct inserts, bad assignments, and empty documents", async () => {
    await expect(asReviewer("select create_case('A', 'a@example.com', null, null, $1)", [DOCS])).rejects.toThrow(/Only staff/);
    await expect(asStaff("insert into cases (claimant_alias, contact_email) values ('A', 'a@example.com')")).rejects.toThrow(/permission denied/);
    await expect(createCase(otherStaff)).rejects.toThrow(/must be a reviewer/);
    await expect(
      asStaff("select create_case('A', 'a@example.com', null, null, $1)", [[{ title: "Blank", pages: [" "] }]]),
    ).rejects.toThrow(/at least one page/);
  });

  it("enforces the size limit", async () => {
    const big = [{ title: "Big", pages: ["x".repeat(200_001)] }];
    await expect(asStaff("select create_case('A', 'a@example.com', null, null, $1)", [big])).rejects.toThrow(/200,000/);
  });
});

describe("applying AI runs", () => {
  it("is server only", async () => {
    const id = await createCase();
    await expect(asStaff("select apply_ai_run($1, 1, '{}', null, '[]')", [id])).rejects.toThrow(/permission denied/);
    await expect(asStaff("insert into ai_runs (case_id, prompt_version, model, status, latency_ms) values ($1, 'v', 'm', 'success', 1)", [id])).rejects.toThrow(/permission denied/);
  });

  it("saves the draft, claims, run, and activity together", async () => {
    const id = await createCase();
    expect(await analyze(id)).toBe("applied");
    expect(await getCase(id)).toMatchObject({ status: "ai_drafted", summary: "Draft", specialty: "Orthopedics" });
    expect(await getClaims(id)).toHaveLength(1);
    const { rows } = await db.query<Row>("select action, actor_id from activity where case_id = $1 order by id", [id]);
    expect(rows).toEqual([
      { action: "created", actor_id: staff },
      { action: "analysis_success", actor_id: staff },
    ]);
  });

  it("logs but does not apply a result when the case changed meanwhile", async () => {
    const id = await createCase();
    await asStaff("select add_documents($1, $2)", [id, DOCS]);
    expect(await analyze(id, { revision: 1 })).toBe("stale");
    expect(await getCase(id)).toMatchObject({ status: "pending", structured_output: null });
    expect((await db.query("select 1 from ai_runs where case_id = $1", [id])).rows).toHaveLength(1);
  });

  it("keeps the summary and claims when a later run fails", async () => {
    const id = await createCase();
    await analyze(id);
    await analyze(id, { status: "failed_validation", revision: 2, update: { status: "needs_human_review" } });
    expect(await getCase(id)).toMatchObject({ status: "needs_human_review", summary: "Draft" });
    expect(await getClaims(id)).toHaveLength(1);
  });

  it("keeps the replaced summary and old claims after a successful re-run", async () => {
    const id = await createCase();
    await analyze(id);
    await analyze(id, { revision: 2 });
    expect(await getClaims(id)).toHaveLength(2);
    const { rows } = await db.query<Row>("select raw_response from ai_runs where case_id = $1", [id]);
    expect(rows.map((row) => row.raw_response)).toContainEqual({ replaced_summary: "Draft" });
  });
});

describe("checking claims", () => {
  let id: string;
  let claims: Row[];
  const check = (claimId: unknown, set: string) => asReviewer(`update claims set ${set} where id = $1`, [claimId]);

  beforeAll(async () => {
    id = await createCase();
    await analyze(id, { claims: [claim(), claim({ grounded: false, text: "Not in the records" })] });
    claims = await getClaims(id);
  });

  it("is reviewer only, and can't touch the AI's evidence", async () => {
    expect((await asStaff("update claims set status = 'verified'")).count).toBe(0);
    await expect(check(claims[0]!.id, "grounded = true")).rejects.toThrow(/permission denied/);
    await expect(check(claims[0]!.id, "reviewed_by = null")).rejects.toThrow(/permission denied/);
  });

  it("blocks approval until every claim is checked", async () => {
    await expect(asReviewer("update cases set status = 'approved' where id = $1", [id])).rejects.toThrow(/Every claim/);
  });

  it("records who verified a claim, and ignores text changes that aren't corrections", async () => {
    await check(claims[0]!.id, "status = 'verified', text = 'Sneaky edit'");
    expect((await getClaims(id))[0]).toMatchObject({ status: "verified", text: "Shoulder pain", reviewed_by: reviewer });
  });

  it("needs a note to verify a claim whose quote wasn't found", async () => {
    await expect(check(claims[1]!.id, "status = 'verified', note = ' '")).rejects.toThrow(/Add a note/);
    await check(claims[1]!.id, "status = 'verified', note = 'Confirmed by phone'");
  });

  it("needs a correction to change something, and restores the original on undo", async () => {
    await expect(check(claims[0]!.id, "status = 'corrected'")).rejects.toThrow(/has to change/);
    await check(claims[0]!.id, "status = 'corrected', text = 'Left shoulder pain'");
    expect((await getClaims(id))[0]).toMatchObject({ text: "Left shoulder pain" });
    await check(claims[0]!.id, "status = 'unreviewed'");
    expect((await getClaims(id))[0]).toMatchObject({ text: "Shoulder pain", reviewed_by: null });
    await check(claims[0]!.id, "status = 'rejected'");
  });

  it("approves once everything is checked, then locks the claims", async () => {
    await asReviewer("update cases set status = 'approved' where id = $1", [id]);
    expect(await getCase(id)).toMatchObject({ status: "approved", approved_by: reviewer });
    expect((await check(claims[0]!.id, "status = 'verified'")).count).toBe(0);
    await expect(asReviewer("update cases set summary = 'x' where id = $1", [id])).rejects.toThrow(/Reopen/);
    await expect(asStaff("select add_documents($1, $2)", [id, DOCS])).rejects.toThrow(/reopen/);
  });

  it("clears the approval when the case is reopened", async () => {
    await asServer("select mark_crm_sent($1, $2, 'key')", [id, staff]);
    await asReviewer("update cases set status = 'ai_drafted' where id = $1", [id]);
    expect(await getCase(id)).toMatchObject({ approved_at: null, approved_by: null, crm_sent_at: null });
  });
});

describe("case permissions", () => {
  it("lets staff assign and schedule, but not write summaries or approve", async () => {
    const id = await createCase();
    await analyze(id, { claims: [] });
    await asStaff("update cases set assigned_reviewer = $2, due_date = '2027-01-05' where id = $1", [id, reviewer]);
    expect(await getCase(id)).toMatchObject({ assigned_reviewer: reviewer, revision: 2 });
    await expect(asStaff("update cases set status = 'approved' where id = $1", [id])).rejects.toThrow(/Your role/);
    await expect(asStaff("update cases set summary = 'x' where id = $1", [id])).rejects.toThrow(/Your role/);
  });

  it("keeps reviewers to the summary and status", async () => {
    const id = await createCase();
    await analyze(id, { claims: [] });
    await expect(asReviewer("update cases set due_date = '2027-01-05' where id = $1", [id])).rejects.toThrow(/Your role/);
    await expect(asReviewer("update cases set status = 'pending' where id = $1", [id])).rejects.toThrow(/not allowed/);
    await expect(asReviewer("update cases set structured_output = '{}' where id = $1", [id])).rejects.toThrow(/permission denied/);
  });

  it("lets nobody delete, forge activity, or post as someone else", async () => {
    for (const run of [asStaff, asReviewer]) {
      for (const table of ["cases", "claims", "comments", "activity", "ai_runs", "documents"]) {
        await expect(run(`delete from ${table}`)).rejects.toThrow(/permission denied/);
      }
    }
    const id = await createCase();
    await expect(asStaff("insert into activity (case_id, action) values ($1, 'approved')", [id])).rejects.toThrow(/permission denied/);
    await expect(asStaff("insert into comments (case_id, body, author_id) values ($1, 'hi', $2)", [id, reviewer])).rejects.toThrow(/permission denied/);
    await asReviewer("insert into comments (case_id, body) values ($1, 'hi')", [id]);
  });
});

describe("questions and insights", () => {
  it("limits each kind of paid call per person per day", async () => {
    const id = await createCase();
    const reserve = async (kind: string) =>
      (await asServer<{ q: string | null }>("select reserve_ai_call($1, $2, $3, 2) as q", [staff, id, kind])).rows[0]!.q;
    expect([await reserve("question"), await reserve("question"), await reserve("question")].map(Boolean)).toEqual([true, true, false]);
    expect(await reserve("analysis")).toBeTruthy();
    await expect(asStaff("select reserve_ai_call($1, $2, 'question', 99)", [staff, id])).rejects.toThrow(/permission denied/);
    await expect(asStaff("delete from ai_calls")).rejects.toThrow(/permission denied/);
  });

  it("summarizes the workspace for signed-in users only", async () => {
    const { rows } = await asStaff<{ i: Row }>("select workspace_insights() as i");
    expect(rows[0]!.i).toMatchObject({ claims_total: expect.any(Number), avg_confidence: expect.any(Number) });
    await expect(asAnon("select workspace_insights()")).rejects.toThrow(/permission denied/);
  });
});

describe("documents", () => {
  const update = (id: unknown, pages: number[], run = asStaff) =>
    run("select update_document($1, 'Renamed', 'imaging', '2025-03-04', 'Dr. A', $2)", [id, pages]);

  it("lets staff leave pages out, and marks the case as changed", async () => {
    const id = await createCase();
    const doc = (await db.query<Row>("select id from documents where case_id = $1", [id])).rows[0]!;
    await expect(update(doc.id, [2], asReviewer)).rejects.toThrow(/Only staff/);
    await update(doc.id, [2, 2, 99]);
    expect((await db.query<Row>("select excluded_pages, kind, provider from documents where id = $1", [doc.id])).rows[0]).toEqual({
      excluded_pages: [2], kind: "imaging", provider: "Dr. A",
    });
    expect(await getCase(id)).toMatchObject({ revision: 2 });
    await update(doc.id, [2]);
    expect(await getCase(id)).toMatchObject({ revision: 2 });
    await expect(update(doc.id, [1, 2])).rejects.toThrow(/At least one page/);
  });

  it("finds words across cases, whatever their ending", async () => {
    const { rows } = await asReviewer<{ excerpt: string }>("select * from search_records('shoulders pain')");
    expect(rows[0]!.excerpt).toContain("[[Shoulder]]");
    await expect(asAnon("select * from search_records('pain')")).rejects.toThrow(/permission denied/);
  });
});

describe("claims added by a reviewer", () => {
  it("must quote the page, and are kept apart from Claude's", async () => {
    const id = await createCase();
    const doc = (await db.query<Row>("select id from documents where case_id = $1", [id])).rows[0]!;
    const add = (quote: string, run = asReviewer) =>
      run("select add_claim($1, 'finding', 'Missed fact', null, '{}', $2, 1, $3)", [id, doc.id, quote]);
    await expect(add("Shoulder pain")).rejects.toThrow(/Run the analysis/);
    await analyze(id);
    await expect(add("Shoulder pain", asStaff)).rejects.toThrow(/Only reviewer/);
    await expect(add("Knee pain")).rejects.toThrow(/Select the supporting text/);
    await add("Shoulder pain");
    expect((await getClaims(id)).at(-1)).toMatchObject({ origin: "reviewer", added_by: reviewer, status: "verified", grounded: true });
  });

  it("lets a correction change a bill's amount, and undo restores it", async () => {
    const id = await createCase();
    await analyze(id, { claims: [claim({ kind: "bill", data: { billed: 100 } })] });
    const [bill] = await getClaims(id);
    const set = (sql: string) => asReviewer(`update claims set ${sql} where id = $1`, [bill!.id]);
    await set(`status = 'corrected', data = '{"billed": 120}'`);
    expect((await getClaims(id))[0]!.data).toEqual({ billed: 120 });
    await set(`status = 'unreviewed'`);
    expect((await getClaims(id))[0]!.data).toEqual({ billed: 100 });
  });
});

describe("tasks and notifications", () => {
  it("tells people about work given to them, not their own actions", async () => {
    const id = await createCase();
    await asStaff("insert into tasks (case_id, title, assignee_id) values ($1, 'Call clinic', $2)", [id, reviewer]);
    await asStaff("insert into tasks (case_id, title, assignee_id) values ($1, 'Mine', $2)", [id, staff]);
    await asStaff("insert into comments (case_id, body, mentions) values ($1, 'See this', $2)", [id, [reviewer]]);
    const mine = await asReviewer<Row>("select kind from notifications where case_id = $1 order by id", [id]);
    expect(mine.rows.map((row) => row.kind)).toEqual(["task_assigned", "mentioned"]);
    expect((await asStaff("select 1 from notifications where case_id = $1", [id])).count).toBe(0);
    expect((await asStaff("update notifications set read_at = now() where case_id = $1", [id])).count).toBe(0);
  });

  it("records who finished a task and suggests each one once", async () => {
    const id = await createCase();
    const add = () => asStaff<{ id: string }>("insert into tasks (case_id, title, source_key) values ($1, 'Gap', 'gap:1') returning id", [id]);
    const { rows } = await add();
    await expect(add()).rejects.toThrow(/unique/);
    await asReviewer("update tasks set status = 'done' where id = $1", [rows[0]!.id]);
    expect((await db.query<Row>("select completed_by from tasks where id = $1", [rows[0]!.id])).rows[0]!.completed_by).toBe(reviewer);
    await expect(asStaff("update tasks set completed_by = null")).rejects.toThrow(/permission denied/);
  });
});

describe("record requests and drafts", () => {
  it("sets a follow-up date when a request is sent", async () => {
    const id = await createCase();
    const insert = "insert into record_requests (case_id, record_name, letter) values ($1, 'MRI', 'Dear clinic') returning id";
    await expect(asReviewer(insert, [id])).rejects.toThrow(/row-level security/);
    await asStaff(insert, [id]);
    await asStaff("update record_requests set status = 'sent' where case_id = $1", [id]);
    const { rows } = await db.query<Row>("select follow_up_on - sent_on as days from record_requests where case_id = $1", [id]);
    expect(rows[0]!.days).toBe(14);
  });

  it("keeps every version of a draft", async () => {
    const id = await createCase();
    await expect(asStaff("insert into drafts (case_id, kind, title, body) values ($1, 'case_memo', 'Memo', 'One')", [id])).rejects.toThrow(/permission denied/);
    await asServer("insert into drafts (case_id, kind, title, body, created_by) values ($1, 'case_memo', 'Memo', 'One', $2)", [id, staff]);
    await asReviewer("update drafts set body = 'Two' where case_id = $1", [id]);
    await asReviewer("update drafts set title = 'Renamed' where case_id = $1", [id]);
    expect((await db.query<Row>("select version, body, updated_by from drafts where case_id = $1", [id])).rows).toEqual([{ version: 2, body: "Two", updated_by: reviewer }]);
    expect((await db.query<Row>("select version, body, saved_by from draft_versions")).rows).toEqual([{ version: 1, body: "One", saved_by: staff }]);
  });
});

describe("share links", () => {
  it("work only for approved cases, until revoked, expired, or reopened", async () => {
    const id = await createCase();
    await analyze(id, { claims: [] });
    const share = (hash: string) => asStaff<{ s: string }>("select create_share($1, $2, 7) as s", [id, hash]);
    const open = async (hash: string) => (await asServer<{ c: string | null }>("select open_share($1) as c", [hash])).rows[0]!.c;
    await expect(share("h1")).rejects.toThrow(/Only approved/);
    await asReviewer("update cases set status = 'approved' where id = $1", [id]);
    const { rows } = await share("h1");
    await share("h2");
    await share("h3");
    expect(await open("h1")).toBe(id);
    expect(await open("wrong")).toBeNull();
    await asStaff("select revoke_share($1)", [rows[0]!.s]);
    expect(await open("h1")).toBeNull();
    await db.query("update shares set expires_at = now() where token_hash = 'h2'");
    expect(await open("h2")).toBeNull();
    await asReviewer("update cases set status = 'ai_drafted' where id = $1", [id]);
    expect(await open("h3")).toBeNull();
  });

  it("never exposes token hashes or lets users open links directly", async () => {
    await expect(asStaff("select token_hash from shares")).rejects.toThrow(/permission denied/);
    await expect(asStaff("select open_share('h1')")).rejects.toThrow(/permission denied/);
  });
});

describe("upgrading a version 2 database", () => {
  it("keeps cases, claims, and approvals", async () => {
    const old = await createDatabase(SCHEMA_V2);
    const author = await createUser(old, "old@example.com", "staff");
    const checker = await createUser(old, "checker@example.com", "reviewer");
    const { rows } = await runAs<{ id: string }>(old, "authenticated", author, "select create_case('A', 'a@example.com', null, null, $1) as id", [DOCS]);
    const id = rows[0]!.id;
    await runAs(old, "service_role", null, "select apply_ai_run($1, 1, $2, $3, $4)", [
      id,
      { prompt_version: "v2.0", model: "m", status: "success", confidence_score: 0.9, latency_ms: 1, retry_count: 0, raw_response: {}, triggered_by: author },
      { status: "ai_drafted", structured_output: { draft_summary: "Draft", specialty: "Ortho", urgency: "low", contradictions: [] } },
      JSON.stringify([claim()]),
    ]);
    await runAs(old, "authenticated", checker, "update claims set status = 'verified'");
    await runAs(old, "authenticated", checker, "update cases set status = 'approved'");
    await old.exec(SCHEMA);
    await old.exec(SCHEMA);
    expect((await old.query<Row>("select status, summary from cases")).rows).toEqual([{ status: "approved", summary: "Draft" }]);
    expect((await old.query<Row>("select status, reviewed_by from claims")).rows).toEqual([{ status: "verified", reviewed_by: checker }]);
  }, 30_000);
});

describe("upgrading a version 1 database", () => {
  it("turns notes into documents and AI output into claims without losing approvals", async () => {
    const old = await createDatabase(SCHEMA_V1);
    const author = await createUser(old, "old@example.com", "staff");
    const output = {
      specialty: "Orthopedics", urgency: "low", draft_summary: "Old summary", confidence_score: 0.9,
      timeline: [
        { event: "Fell", source_note: "fell from\n a ladder", date: "2025-03-04" },
        { event: "Invented", source_note: "never happened", date: "Undated" },
      ],
      key_findings: ["Tear"], missing_records: ["MRI report"],
    };
    const { rows } = await old.query<{ id: string }>(
      `insert into cases (claimant_alias, contact_email, raw_notes, structured_output, status, created_by)
       values ('A', 'a@example.com', 'Claimant fell from a ladder.', $1, 'approved', $2) returning id`,
      [output, author],
    );
    await old.query(
      "insert into ai_runs (case_id, prompt_version, model, status, latency_ms, confidence_score) values ($1, 'v1.2', 'm', 'success', 1, 0.9)",
      [rows[0]!.id],
    );
    await old.exec(SCHEMA);
    await old.exec(SCHEMA);

    const kase = (await old.query<Row>("select * from cases")).rows[0]!;
    expect(kase).toMatchObject({ status: "approved", summary: "Old summary" });
    expect(kase.current_run_id).toBeTruthy();
    expect((await old.query<Row>("select content from document_pages")).rows).toEqual([{ content: "Claimant fell from a ladder." }]);
    expect((await old.query<Row>("select kind, text, grounded from claims order by position")).rows).toEqual([
      { kind: "event", text: "Fell", grounded: true },
      { kind: "event", text: "Invented", grounded: false },
      { kind: "finding", text: "Tear", grounded: false },
      { kind: "missing_record", text: "MRI report", grounded: false },
    ]);
    expect((await old.query<Row>("select has_new_documents from case_overview")).rows[0]!.has_new_documents).toBe(false);
  }, 30_000);
});
