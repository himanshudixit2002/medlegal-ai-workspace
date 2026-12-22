import type { Metadata } from "next";
import { DraftsView } from "@/components/drafts-view";
import { EmptyOutput } from "@/components/empty-output";
import { requireProfile } from "@/lib/auth";
import { getCase, getClaims } from "@/lib/cases";
import { createClient } from "@/lib/supabase/server";
import type { Claim, Draft } from "@/lib/types";

export const metadata: Metadata = { title: "Drafts" };

export default async function DraftsPage({ params }: PageProps<"/cases/[id]/drafts">) {
  const profile = await requireProfile();
  const kase = await getCase((await params).id);
  if (!kase.structured_output) return <EmptyOutput role={profile.role} />;

  const supabase = await createClient();
  const { data: drafts, error } = await supabase
    .from("drafts")
    .select("id, kind, title, body, version, run_id, model, updated_by, created_at, updated_at")
    .eq("case_id", kase.id)
    .order("created_at", { ascending: false })
    .limit(30)
    .overrideTypes<Draft[], { merge: false }>();
  if (error) throw new Error(`Could not load drafts: ${error.message}`);

  // A draft cites the claims it was written from, which may be from an earlier analysis.
  const runIds = [...new Set([kase.current_run_id, ...drafts.map((draft) => draft.run_id)])].filter((id) => id !== null);
  const claimsByRun: Record<string, Claim[]> = Object.fromEntries(
    await Promise.all(runIds.map(async (runId) => [runId, await getClaims(runId)] as const)),
  );
  return <DraftsView caseId={kase.id} currentRunId={kase.current_run_id} drafts={drafts} claimsByRun={claimsByRun} />;
}
