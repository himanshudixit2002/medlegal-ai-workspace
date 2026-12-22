import type { Metadata } from "next";
import Link from "next/link";
import { Assignment } from "@/components/assignment";
import { CaseBanners } from "@/components/case-banners";
import { CaseBrief } from "@/components/case-brief";
import { CrmButton } from "@/components/crm-button";
import { EmptyOutput } from "@/components/empty-output";
import { requireProfile } from "@/lib/auth";
import { getCase, getClaims, getPeople, getPlaybooks, getRuns } from "@/lib/cases";
import { formatConfidence, formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Case" };

export default async function CaseOverviewPage({ params }: PageProps<"/cases/[id]">) {
  const profile = await requireProfile();
  const kase = await getCase((await params).id);
  const [claims, runs, people, playbooks] = await Promise.all([
    getClaims(kase.current_run_id),
    getRuns(kase.id),
    getPeople(),
    getPlaybooks(),
  ]);
  const checked = claims.filter((claim) => claim.status !== "unreviewed").length;
  const approver = people.find((person) => person.id === kase.approved_by);

  return (
    <div className="space-y-6">
      <CaseBanners kase={kase} runs={runs} />
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="space-y-8 max-lg:order-2">
          {kase.structured_output ? (
            <>
              <section>
                <h2 className="mb-2 text-lg font-bold">{kase.status === "approved" ? "Approved summary" : "Draft summary"}</h2>
                <p className="max-w-prose leading-relaxed whitespace-pre-line">{kase.summary}</p>
              </section>
              <CaseBrief claims={claims} />
            </>
          ) : (
            <EmptyOutput role={profile.role} />
          )}
        </div>

        <aside className="card space-y-5 p-5">
          {kase.structured_output && (
            <div>
              <p className="text-sm text-muted">Claims checked</p>
              <p className="text-2xl font-bold tabular-nums">
                {checked} of {claims.length}
              </p>
              <p className="mt-1 text-sm text-muted">AI confidence {formatConfidence(kase.structured_output.confidence_score)}</p>
              <Link href={`/cases/${kase.id}/review`} className="btn btn-primary mt-3 w-full">
                {profile.role === "reviewer" && kase.status !== "approved"
                  ? checked === claims.length ? "Finish review" : checked > 0 ? "Continue review" : "Start review"
                  : "View review"}
              </Link>
            </div>
          )}
          {kase.approved_at && (
            <p className="text-sm">
              Approved{approver && ` by ${approver.full_name || approver.email}`} on {formatDateTime(kase.approved_at)}
            </p>
          )}
          <Assignment kase={kase} reviewers={people.filter((person) => person.role === "reviewer")} playbooks={playbooks} canEdit={profile.role === "staff"} />
          {profile.role === "staff" && (
            <CrmButton caseId={kase.id} approved={kase.status === "approved"} sentAt={kase.crm_sent_at && formatDateTime(kase.crm_sent_at)} />
          )}
        </aside>
      </div>
    </div>
  );
}
