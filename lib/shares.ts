import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { CASE_COLUMNS, CLAIM_COLUMNS, DOCUMENT_COLUMNS, toDocument, type DocumentRow } from "./cases";
import { createAdminClient } from "./supabase/admin";
import type { AiRunRow, CaseDocument, CaseRow, Claim, Person } from "./types";

export const newShareToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export interface SharedReport {
  kase: CaseRow;
  claims: Claim[];
  documents: CaseDocument[];
  names: Record<string, string>;
  run: AiRunRow | null;
}

/**
 * Loads the report behind a share link, or null if the link doesn't work. The visitor isn't
 * signed in, so this skips RLS: open_share() is what decides whether they may see the case.
 */
export async function openShare(token: string): Promise<SharedReport | null> {
  if (!/^[\w-]{43}$/.test(token)) return null;
  const admin = createAdminClient();
  const { data: caseId, error } = await admin.rpc("open_share", { p_token_hash: hashToken(token) });
  if (error) throw new Error(`Could not open the link: ${error.message}`);
  if (!caseId) return null;

  const { data: kase } = await admin.from("cases").select(CASE_COLUMNS).eq("id", caseId).single<CaseRow>();
  if (!kase) return null;
  const [claims, documents, runs, people] = await Promise.all([
    admin.from("claims").select(CLAIM_COLUMNS).eq("run_id", kase.current_run_id).order("position").overrideTypes<Claim[], { merge: false }>(),
    admin.from("documents").select(DOCUMENT_COLUMNS).eq("case_id", caseId).order("position").overrideTypes<DocumentRow[], { merge: false }>(),
    admin
      .from("ai_runs")
      .select("id, case_id, prompt_version, model, status, confidence_score, latency_ms, retry_count, error_message, created_at")
      .eq("id", kase.current_run_id)
      .maybeSingle<AiRunRow>(),
    admin.from("profiles").select("id, full_name, email").overrideTypes<Person[], { merge: false }>(),
  ]);
  if (claims.error || documents.error || runs.error || people.error) throw new Error("Could not load the shared report.");
  return {
    kase,
    claims: claims.data,
    documents: documents.data.map(toDocument),
    // Outsiders see names, never email addresses.
    names: Object.fromEntries(people.data.map((person) => [person.id, person.full_name || "A reviewer"])),
    run: runs.data,
  };
}
