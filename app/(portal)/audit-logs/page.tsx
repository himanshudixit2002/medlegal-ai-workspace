import type { Metadata } from "next";
import { RunsTable, type RunRow } from "@/components/runs-table";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "AI runs" };

const PAGE_SIZE = 100;

export default async function AuditLogsPage() {
  await requireProfile();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_runs")
    .select(
      "id, case_id, prompt_version, model, status, confidence_score, latency_ms, retry_count, error_message, created_at, case:cases!case_id(case_code), reviewer:profiles!reviewed_by(full_name, email)",
    )
    .order("created_at", { ascending: false })
    .limit(PAGE_SIZE)
    .overrideTypes<RunRow[], { merge: false }>();
  if (error) throw new Error(`Could not load AI runs: ${error.message}`);

  return (
    <>
      <h1 className="text-2xl font-bold">AI runs</h1>
      <p className="mt-1 mb-6 text-sm text-muted">
        Every analysis is logged by the server, including failures. Entries can&apos;t be edited here.
        {data.length === PAGE_SIZE && ` Showing the ${PAGE_SIZE} most recent.`}
      </p>
      {data.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface px-6 py-12">
          <p className="font-semibold">No runs yet</p>
          <p className="mt-1 text-sm text-muted">Runs appear here after staff analyze a case.</p>
        </div>
      ) : (
        <RunsTable runs={data} />
      )}
    </>
  );
}
