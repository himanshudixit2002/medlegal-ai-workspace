import type { Metadata } from "next";
import { CLAIM_STATUS } from "@/components/badges";
import { claimContext, KIND_LABELS, KINDS, OriginalClaim } from "@/components/claim-content";
import { EmptyOutput } from "@/components/empty-output";
import { PrintButton } from "@/components/print-button";
import { sourceLabel } from "@/components/source-label";
import { requireProfile } from "@/lib/auth";
import { getCase, getClaims, getDocuments, getPersonNames, getRuns } from "@/lib/cases";
import { formatConfidence, formatDateTime } from "@/lib/format";
import type { CaseDocument, Claim } from "@/lib/types";

export const metadata: Metadata = { title: "Proof report" };

export default async function ReportPage({ params }: PageProps<"/cases/[id]/report">) {
  const profile = await requireProfile();
  const kase = await getCase((await params).id);
  if (!kase.structured_output) return <EmptyOutput role={profile.role} />;

  const [claims, documents, names, runs] = await Promise.all([
    getClaims(kase.current_run_id),
    getDocuments(kase.id),
    getPersonNames(),
    getRuns(kase.id),
  ]);
  const run = runs.find((item) => item.id === kase.current_run_id);
  const approved = kase.status === "approved";
  const count = (status: Claim["status"]) => claims.filter((claim) => claim.status === status).length;
  const accepted = claims.filter((claim) => claim.status !== "rejected");
  const rejected = claims.filter((claim) => claim.status === "rejected");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3" data-no-print>
        <p className="max-w-prose text-sm text-muted">
          Shows every claim, the passage behind it, and who checked it, so anyone can retrace the review.
        </p>
        <PrintButton />
      </div>

      <article className="card mx-auto max-w-4xl space-y-8 p-6 text-sm sm:p-10 print:max-w-none print:border-0 print:p-0">
        <header className="border-b-2 border-ink pb-4">
          <p className="font-semibold text-petrol">MedLegal AI Workspace</p>
          <h2 className="mt-1 text-2xl font-bold">Proof report for {kase.case_code}</h2>
          <p className="mt-1">
            {kase.claimant_alias}, {kase.specialty}. Synthetic data only.
          </p>
          <p className="mt-3 text-base font-bold">
            {approved
              ? `Approved by ${(kase.approved_by && names[kase.approved_by]) || "a reviewer"} on ${formatDateTime(kase.approved_at!)}`
              : `Draft. Not approved. ${count("unreviewed")} of ${claims.length} claims still need checking.`}
          </p>
          {approved && (
            <p className="mt-1">
              {claims.length} claims checked: {count("verified")} verified, {count("corrected")} corrected, {count("rejected")} rejected
              {count("unreviewed") > 0 && `, ${count("unreviewed")} approved before claim review existed`}.
            </p>
          )}
        </header>

        <section>
          <h3 className="mb-2 text-lg font-bold">Summary</h3>
          <p className="max-w-prose leading-relaxed whitespace-pre-line">{kase.summary}</p>
        </section>

        {KINDS.map((kind) => {
          const items = accepted.filter((claim) => claim.kind === kind);
          return (
            items.length > 0 && (
              <ClaimSection key={kind} title={KIND_LABELS[kind].many} claims={items} documents={documents} names={names} />
            )
          );
        })}
        {rejected.length > 0 && <ClaimSection title="Rejected claims" claims={rejected} documents={documents} names={names} />}

        <section className="break-inside-avoid">
          <h3 className="mb-2 text-lg font-bold">Documents analyzed</h3>
          <ol className="divide-y divide-line border-y border-line">
            {documents.map((document, i) => (
              <li key={document.id} className="py-2">
                <p>
                  {i + 1}. <span className="font-semibold">{document.title}</span>, {document.pages.length}{" "}
                  {document.pages.length === 1 ? "page" : "pages"}
                  {run && document.created_at > run.created_at && <span className="font-semibold text-amber-800"> (added after the analysis)</span>}
                </p>
                <p className="font-record text-xs break-all text-muted">SHA-256 {document.fingerprint}</p>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-muted">The fingerprint changes if any character of a document&apos;s text changes.</p>
        </section>

        {run && (
          <section className="break-inside-avoid">
            <h3 className="mb-2 text-lg font-bold">How the draft was made</h3>
            <p className="max-w-prose">
              {run.model} drafted this on {formatDateTime(run.created_at)} using prompt {run.prompt_version}, with a self-reported
              confidence of {formatConfidence(run.confidence_score)}.{" "}
              {run.status === "repaired" && "Its first response failed validation and the second passed. "}
              {run.status === "failed_validation" && "It failed validation twice, and the low-confidence draft was kept for review. "}
              The app looked up every quote in the records automatically. {claims.filter((claim) => claim.grounded).length} of {claims.length}{" "}
              claims had all their quotes found word for word.
            </p>
          </section>
        )}
      </article>
    </div>
  );
}

function ClaimSection({
  title,
  claims,
  documents,
  names,
}: {
  title: string;
  claims: Claim[];
  documents: CaseDocument[];
  names: Record<string, string>;
}) {
  return (
    <section>
      <h3 className="mb-2 text-lg font-bold">{title}</h3>
      <ol className="divide-y divide-line border-y border-line">
        {claims.map((claim) => (
          <li key={claim.id} className="grid break-inside-avoid gap-x-6 gap-y-2 py-3 sm:grid-cols-[1fr_12rem] print:grid-cols-[1fr_11rem]">
            <div>
              <p className="text-muted">{claimContext(claim)}</p>
              <p className="font-semibold">{claim.text}</p>
              <OriginalClaim claim={claim} />
              {claim.sources.map((source, i) => (
                <div key={i} className="mt-2 border-l-2 border-line pl-3">
                  {source.says && <p>{source.says}</p>}
                  <p className="font-record text-xs">&ldquo;{source.quote}&rdquo;</p>
                  <p className="text-xs text-muted">
                    {source.found ? sourceLabel(source, documents) : <strong className="text-amber-800">Quote not found in the records</strong>}
                  </p>
                </div>
              ))}
            </div>
            <div className="text-xs">
              <p className={`font-semibold ${CLAIM_STATUS[claim.status].className}`}>{CLAIM_STATUS[claim.status].label}</p>
              {claim.reviewed_at && (
                <p className="text-muted">
                  {(claim.reviewed_by && names[claim.reviewed_by]) || "A reviewer"}, {formatDateTime(claim.reviewed_at)}
                </p>
              )}
              {claim.note && <p className="mt-1">{claim.note}</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
