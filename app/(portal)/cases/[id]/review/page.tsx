import type { Metadata } from "next";
import { CaseBanners } from "@/components/case-banners";
import { CaseReview } from "@/components/case-review";
import { EmptyOutput } from "@/components/empty-output";
import { requireProfile } from "@/lib/auth";
import { getCase, getClaims, getRuns } from "@/lib/cases";

export const metadata: Metadata = { title: "Review" };

export default async function ReviewPage({ params }: PageProps<"/cases/[id]/review">) {
  const profile = await requireProfile();
  const kase = await getCase((await params).id);
  const [claims, runs] = await Promise.all([getClaims(kase.current_run_id), getRuns(kase.id)]);

  return (
    <div className="space-y-6">
      <CaseBanners kase={kase} runs={runs} />
      {kase.structured_output ? (
        // A new run brings new claims, so the workspace starts over.
        <CaseReview key={kase.current_run_id} kase={kase} claims={claims} role={profile.role} />
      ) : (
        <EmptyOutput role={profile.role} />
      )}
    </div>
  );
}
