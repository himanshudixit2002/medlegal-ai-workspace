import type { Metadata } from "next";
import { EmptyOutput } from "@/components/empty-output";
import { PrintButton } from "@/components/print-button";
import { ReportArticle } from "@/components/report-article";
import { ReportTools } from "@/components/report-tools";
import { requireProfile } from "@/lib/auth";
import { getCase, getClaims, getDocuments, getPersonNames, getRuns } from "@/lib/cases";
import { createClient } from "@/lib/supabase/server";
import type { Share } from "@/lib/types";

export const metadata: Metadata = { title: "Proof report" };

export default async function ReportPage({ params }: PageProps<"/cases/[id]/report">) {
  const profile = await requireProfile();
  const kase = await getCase((await params).id);
  if (!kase.structured_output) return <EmptyOutput role={profile.role} />;

  const supabase = await createClient();
  const [claims, documents, names, runs, shares] = await Promise.all([
    getClaims(kase.current_run_id),
    getDocuments(kase.id),
    getPersonNames(),
    getRuns(kase.id),
    supabase
      .from("shares")
      .select("id, expires_at, revoked_at, view_count, last_viewed_at, created_by, created_at")
      .eq("case_id", kase.id)
      .order("created_at", { ascending: false })
      .limit(20)
      .overrideTypes<Share[], { merge: false }>(),
  ]);
  if (shares.error) throw new Error(`Could not load share links: ${shares.error.message}`);

  return (
    <div className="space-y-6">
      <div className="space-y-4" data-no-print>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-prose text-sm text-muted">
            Shows every claim, the passage behind it, and who checked it, so anyone can retrace the review.
          </p>
          <PrintButton />
        </div>
        <ReportTools caseId={kase.id} caseCode={kase.case_code} approved={kase.status === "approved"} claims={claims} documents={documents} shares={shares.data} names={names} />
      </div>
      <ReportArticle kase={kase} claims={claims} documents={documents} names={names} run={runs.find((item) => item.id === kase.current_run_id) ?? null} />
    </div>
  );
}
