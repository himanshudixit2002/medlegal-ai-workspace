import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { HttpError } from "./api";
import { createClient } from "./supabase/server";
import type { AiRunRow, CaseDocument, CaseOverview, CaseRow, Claim, Person, Playbook, RecordRequest, TaskRow } from "./types";

// Every loader runs as the signed-in user, so RLS applies.

export const CASE_LIST_LIMIT = 200;

export const CASE_COLUMNS =
  "id, case_code, claimant_alias, contact_email, specialty, urgency, structured_output, summary, status, assigned_reviewer, current_run_id, due_date, revision, documents_updated_at, approved_at, approved_by, crm_sent_at, created_by, incident_date, playbook_id, created_at";
export const CLAIM_COLUMNS =
  "id, kind, position, text, date_text, end_date_text, data, sources, grounded, original, origin, status, note, reviewed_by, reviewed_at";
export const DOCUMENT_COLUMNS =
  "id, title, kind, document_date, provider, excluded_pages, origin, fingerprint, created_at, document_pages(page_number, content)";

function unwrap<T>(result: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (result.error || !result.data) throw new Error(`Could not load ${what}: ${result.error?.message ?? "no data"}`);
  return result.data;
}

const findCase = cache(async (id: string): Promise<CaseRow | null> => {
  if (!z.uuid().safeParse(id).success) return null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cases")
    .select(CASE_COLUMNS)
    .eq("id", id)
    .maybeSingle<CaseRow>();
  if (error) throw new Error(`Could not load case: ${error.message}`);
  return data;
});

/** For pages: shows the 404 page if the case doesn't exist. */
export async function getCase(id: string): Promise<CaseRow> {
  return (await findCase(id)) ?? notFound();
}

/** For API routes: throws a JSON 404 if the case doesn't exist. */
export async function requireCase(id: string): Promise<CaseRow> {
  const kase = await findCase(id);
  if (!kase) throw new HttpError(404, "Case not found.");
  return kase;
}

export type DocumentRow = Omit<CaseDocument, "pages"> & { document_pages: { page_number: number; content: string }[] };

export const toDocument = ({ document_pages, ...document }: DocumentRow): CaseDocument => ({
  ...document,
  pages: document_pages.sort((a, b) => a.page_number - b.page_number).map((page) => page.content),
});

export const getDocuments = cache(async (caseId: string): Promise<CaseDocument[]> => {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("documents")
      .select(DOCUMENT_COLUMNS)
      .eq("case_id", caseId)
      .order("position")
      .overrideTypes<DocumentRow[], { merge: false }>(),
    "documents",
  );
  return rows.map(toDocument);
});

/** The claims from the case's current AI run, or an empty list before the first one. */
export const getClaims = cache(async (runId: string | null): Promise<Claim[]> => {
  if (!runId) return [];
  const supabase = await createClient();
  return unwrap(
    await supabase
      .from("claims")
      .select(CLAIM_COLUMNS)
      .eq("run_id", runId)
      .order("position")
      .overrideTypes<Claim[], { merge: false }>(),
    "claims",
  );
});

export const getRuns = cache(async (caseId: string): Promise<AiRunRow[]> => {
  const supabase = await createClient();
  return unwrap(
    await supabase
      .from("ai_runs")
      .select(
        "id, case_id, prompt_version, model, status, confidence_score, latency_ms, retry_count, error_message, created_at",
      )
      .eq("case_id", caseId)
      .order("created_at", { ascending: false })
      .limit(50)
      .overrideTypes<AiRunRow[], { merge: false }>(),
    "AI runs",
  );
});

export const getPeople = cache(async (): Promise<(Person & { role: string })[]> => {
  const supabase = await createClient();
  return unwrap(
    await supabase
      .from("profiles")
      .select("id, full_name, email, role")
      .order("full_name")
      .overrideTypes<(Person & { role: string })[], { merge: false }>(),
    "people",
  );
});

export const getPlaybooks = cache(async (): Promise<Playbook[]> => {
  const supabase = await createClient();
  return unwrap(
    await supabase
      .from("playbooks")
      .select("id, name, instructions")
      .order("name")
      .overrideTypes<Playbook[], { merge: false }>(),
    "playbooks",
  );
});

export const getCaseTasks = cache(async (caseId: string): Promise<TaskRow[]> => {
  const supabase = await createClient();
  return unwrap(
    await supabase
      .from("tasks")
      .select("id, case_id, kind, title, due_date, assignee_id, status, source_key, completed_at, created_at")
      .eq("case_id", caseId)
      .order("created_at")
      .overrideTypes<TaskRow[], { merge: false }>(),
    "tasks",
  );
});

export const getRecordRequests = cache(async (caseId: string): Promise<RecordRequest[]> => {
  const supabase = await createClient();
  return unwrap(
    await supabase
      .from("record_requests")
      .select("id, record_name, recipient, letter, status, sent_on, follow_up_on, created_at")
      .eq("case_id", caseId)
      .order("created_at")
      .overrideTypes<RecordRequest[], { merge: false }>(),
    "record requests",
  );
});

export async function getPersonNames(): Promise<Record<string, string>> {
  return Object.fromEntries((await getPeople()).map((person) => [person.id, person.full_name || person.email]));
}

export const getCaseOverviews = cache(async (): Promise<CaseOverview[]> => {
  const supabase = await createClient();
  return unwrap(
    await supabase
      .from("case_overview")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(CASE_LIST_LIMIT)
      .overrideTypes<CaseOverview[], { merge: false }>(),
    "cases",
  );
});
