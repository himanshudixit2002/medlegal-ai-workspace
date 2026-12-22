"use client";

import { STANCES } from "@/lib/ai/schema";
import type { Claim } from "@/lib/types";
import { ClaimStatusLabel } from "./badges";
import { STANCE_LABELS } from "./claim-content";
import { SourceExcerpt, SourceLink, useSources } from "./source";

/** The case at a glance: contradictions first, then evidence each way, then what's missing. */
export function CaseBrief({ claims }: { claims: Claim[] }) {
  const { documents } = useSources();
  const current = claims.filter((claim) => claim.status !== "rejected");
  const contradictions = current.filter((claim) => claim.kind === "contradiction");
  const findings = current.filter((claim) => claim.kind === "finding");
  const missing = current.filter((claim) => claim.kind === "missing_record");

  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-2 text-lg font-bold">Contradictions</h2>
        {contradictions.length === 0 ? (
          <p className="text-sm text-muted">No contradictions were found between the records.</p>
        ) : (
          <ul className="space-y-4">
            {contradictions.map((claim) => (
              <li key={claim.id} className="card">
                <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-3">
                  <h3 className="font-semibold">{claim.text}</h3>
                  <ClaimStatusLabel status={claim.status} />
                </div>
                <div className="grid divide-line max-md:divide-y md:grid-cols-2 md:divide-x">
                  {claim.sources.map((source, i) => (
                    <div key={i} className="space-y-2 px-5 py-4">
                      <p className="font-semibold">{source.says}</p>
                      <SourceExcerpt source={source} documents={documents} />
                      {source.found && <SourceLink source={source} />}
                    </div>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold">Key findings</h2>
        {findings.length === 0 ? (
          <p className="text-sm text-muted">No key findings were extracted.</p>
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-3">
            {STANCES.map((stance) => {
              // Cases upgraded from version 1 have no stance, so they count as neutral.
              const items = findings.filter((claim) => (claim.data.stance ?? "neutral") === stance);
              return (
                <div key={stance} className="card p-5">
                  <h3 className="font-semibold">{STANCE_LABELS[stance]}</h3>
                  {items.length === 0 ? <p className="mt-2 text-sm text-muted">None</p> : <ClaimList claims={items} />}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold">Missing records</h2>
        {missing.length === 0 ? (
          <p className="text-sm text-muted">The records don&apos;t refer to anything that is missing.</p>
        ) : (
          <div className="card p-5 pt-3">
            <ClaimList claims={missing} />
          </div>
        )}
      </section>
    </div>
  );
}

function ClaimList({ claims }: { claims: Claim[] }) {
  return (
    <ul className="divide-y divide-line text-sm">
      {claims.map((claim) => (
        <li key={claim.id} className="space-y-1 py-3 last:pb-0">
          <div className="flex items-start justify-between gap-3">
            <p>{claim.text}</p>
            <ClaimStatusLabel status={claim.status} />
          </div>
          {claim.data.why && <p className="text-muted">{claim.data.why}</p>}
          {claim.sources.map((source, i) =>
            source.found ? (
              <SourceLink key={i} source={source} />
            ) : (
              <p key={i} className="text-xs font-semibold text-amber-800">
                Quote not found in the records
              </p>
            ),
          )}
        </li>
      ))}
    </ul>
  );
}
