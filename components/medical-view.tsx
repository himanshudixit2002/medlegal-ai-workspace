"use client";

import { useState } from "react";
import type { BodyRegion, WorkCapacity } from "@/lib/ai/schema";
import { formatRecordRange } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import { summarizeProviders } from "@/lib/providers";
import type { Claim } from "@/lib/types";
import { ClaimStatusLabel } from "./badges";
import { BodyMap, type RegionState } from "./body-map";
import { CAPACITY_LABELS, REGION_LABELS } from "./claim-content";
import { SourceLink } from "./source";

const CAPACITY_STYLES: Record<WorkCapacity, string> = {
  full: "border-l-emerald-500",
  restricted: "border-l-amber-500",
  off: "border-l-red-600",
};

export function MedicalView({ claims }: { claims: Claim[] }) {
  const [region, setRegion] = useState<BodyRegion | null>(null);
  const current = claims.filter((claim) => claim.status !== "rejected");
  const diagnoses = current.filter((claim) => claim.kind === "diagnosis");
  const medications = current.filter((claim) => claim.kind === "medication");
  const work = current.filter((claim) => claim.kind === "work_status").sort((a, b) => (a.date_text ?? "").localeCompare(b.date_text ?? ""));
  const providers = summarizeProviders(current);

  const regions: Partial<Record<BodyRegion, RegionState>> = {};
  for (const { data } of diagnoses) {
    if (!data.body_region || data.body_region === "other") continue;
    // A new diagnosis matters more than an old one in the same place.
    if (regions[data.body_region] !== "new") regions[data.body_region] = data.pre_existing ? "pre_existing" : "new";
  }
  const shown = region ? diagnoses.filter((claim) => claim.data.body_region === region) : diagnoses;

  if (diagnoses.length + medications.length + work.length + providers.length === 0) {
    return (
      <div className="card px-6 py-12">
        <p className="font-semibold">No medical details yet</p>
        <p className="mt-1 max-w-prose text-sm text-muted">
          Diagnoses, medications, work restrictions, and providers appear here after an analysis. Cases analyzed before this feature need a new run.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section className="grid items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="card p-5">
          <BodyMap regions={regions} selected={region} onSelect={setRegion} />
        </div>
        <div>
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-bold">{region ? `Diagnoses: ${REGION_LABELS[region].toLowerCase()}` : "Diagnoses"}</h2>
            {region && (
              <button type="button" onClick={() => setRegion(null)} className="link text-sm">
                Show all
              </button>
            )}
          </div>
          <ClaimRows
            claims={shown}
            empty="No diagnoses were extracted."
            detail={({ data }) => [
              data.body_region && REGION_LABELS[data.body_region],
              data.code && `ICD-10 ${data.code}`,
              data.pre_existing ? "Existed before the incident" : null,
            ]}
          />
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold">Work capacity</h2>
        {work.length === 0 ? (
          <p className="text-sm text-muted">No work restrictions were extracted.</p>
        ) : (
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {work.map((claim, index) => (
              <li key={claim.id} className={`card space-y-1 border-l-4 p-4 text-sm ${CAPACITY_STYLES[claim.data.capacity ?? "restricted"]}`}>
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold">{CAPACITY_LABELS[claim.data.capacity ?? "restricted"]}</p>
                  <ClaimStatusLabel status={claim.status} />
                </div>
                <p className="text-muted">
                  {claim.end_date_text || index < work.length - 1
                    ? formatRecordRange(claim.date_text, claim.end_date_text ?? work[index + 1]!.date_text)
                    : `Since ${formatRecordRange(claim.date_text, null)}`}
                </p>
                <p>{claim.text}</p>
                {claim.sources[0]?.found && <SourceLink source={claim.sources[0]} />}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold">Medications</h2>
        <ClaimRows claims={medications} empty="No medications were extracted." detail={({ data }) => [data.dose, data.why]} />
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold">Providers</h2>
        {providers.length === 0 ? (
          <p className="text-sm text-muted">No providers were named.</p>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-muted">
                <tr className="*:px-5 *:py-3 *:font-semibold">
                  <th scope="col">Provider</th>
                  <th scope="col">Dates</th>
                  <th scope="col" className="text-right">
                    Events
                  </th>
                  <th scope="col" className="text-right">
                    Billed
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {providers.map((provider) => (
                  <tr key={provider.name} className="*:px-5 *:py-3">
                    <th scope="row" className="font-semibold">
                      {provider.name}
                    </th>
                    <td className="text-muted">{provider.first ? formatRecordRange(provider.first, provider.last) : "No dated events"}</td>
                    <td className="text-right tabular-nums">{provider.events}</td>
                    <td className="text-right tabular-nums">{formatMoney(provider.billed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function ClaimRows({
  claims,
  empty,
  detail,
}: {
  claims: Claim[];
  empty: string;
  detail: (claim: Claim) => (string | null | undefined | false)[];
}) {
  if (claims.length === 0) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ul className="card divide-y divide-line text-sm">
      {claims.map((claim) => (
        <li key={claim.id} className="flex items-start justify-between gap-4 px-5 py-3">
          <div>
            <p className="font-semibold">{claim.text}</p>
            <p className="text-muted">{detail(claim).filter(Boolean).join(", ")}</p>
            {claim.sources[0]?.found ? (
              <SourceLink source={claim.sources[0]} />
            ) : (
              <p className="text-xs font-semibold text-amber-800">Quote not found in the records</p>
            )}
          </div>
          <ClaimStatusLabel status={claim.status} />
        </li>
      ))}
    </ul>
  );
}
