import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AnalyzePanel } from "@/components/analyze-panel";
import { CaseStatusBadge, UrgencyLabel } from "@/components/badges";
import { CaseReview } from "@/components/case-review";
import { Notice } from "@/components/notice";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { AiRunRow, CaseRow } from "@/lib/types";

export const metadata: Metadata = { title: "Case" };

type LatestRun = Pick<AiRunRow, "status" | "error_message" | "confidence_score">;

function reviewMessage(kase: CaseRow, run: LatestRun | null): string {
  if (!kase.structured_output) return "No draft was saved. Run the analysis again, or review the notes by hand.";
  const savedLowConfidenceDraft =
    run?.confidence_score != null && run.confidence_score === kase.structured_output.confidence_score;
  return savedLowConfidenceDraft
    ? "Claude's low-confidence draft is shown below. Check every line against the notes before approving it."
    : "The previous summary was kept and is shown below. The failed output was not applied.";
}

export default async function CasePage({ params }: PageProps<"/cases/[id]">) {
  const profile = await requireProfile();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const [caseResult, runResult] = await Promise.all([
    supabase.from("cases").select("*").eq("id", id).maybeSingle<CaseRow>(),
    supabase
      .from("ai_runs")
      .select("status, error_message, confidence_score")
      .eq("case_id", id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<LatestRun>(),
  ]);
  if (caseResult.error) throw new Error(`Could not load case: ${caseResult.error.message}`);
  if (runResult.error) throw new Error(`Could not load AI runs: ${runResult.error.message}`);
  const kase = caseResult.data;
  if (!kase) notFound();
  const run = runResult.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold">{kase.case_code}</h1>
            <CaseStatusBadge status={kase.status} />
          </div>
          <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm *:flex *:gap-1.5 [&_dt]:text-muted">
            <div>
              <dt>Claimant</dt>
              <dd className="font-semibold">{kase.claimant_alias}</dd>
            </div>
            {kase.structured_output && (
              <>
                <div>
                  <dt>Specialty</dt>
                  <dd className="font-semibold">{kase.specialty}</dd>
                </div>
                <div>
                  <dt>Urgency</dt>
                  <dd className="font-semibold">
                    <UrgencyLabel urgency={kase.urgency} />
                  </dd>
                </div>
              </>
            )}
          </dl>
        </div>
        {profile.role === "staff" && <AnalyzePanel caseId={kase.id} hasOutput={kase.structured_output !== null} />}
      </div>

      {kase.status === "needs_human_review" && (
        <Notice tone="warning">
          <p className="font-bold">AI output failed validation. This case needs human review.</p>
          <p className="mt-1">{reviewMessage(kase, run)}</p>
          {run?.error_message && (
            <details className="mt-2">
              <summary className="font-semibold">Show what failed</summary>
              <pre className="mt-2 font-record text-xs whitespace-pre-wrap">{run.error_message}</pre>
            </details>
          )}
        </Notice>
      )}

      <CaseReview kase={kase} role={profile.role} />
    </div>
  );
}
