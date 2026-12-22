"use client";

import { useState } from "react";
import { groupBills, readBills, totalBills, type BillGrouping, type BillLine } from "@/lib/bills";
import { downloadText, toCsv } from "@/lib/csv";
import { formatRecordDate } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import type { Claim } from "@/lib/types";
import { ClaimStatusLabel } from "./badges";
import { Icon } from "./icons";
import { SourceLink, useSources } from "./source";
import { sourceLabel } from "./source-label";

export function BillsView({ claims, caseCode }: { claims: Claim[]; caseCode: string }) {
  const { documents } = useSources();
  const [grouping, setGrouping] = useState<BillGrouping>("provider");
  const [skipDuplicates, setSkipDuplicates] = useState(true);

  const lines = readBills(claims);
  const duplicates = lines.filter((line) => line.duplicateOf);
  const counted = skipDuplicates ? lines.filter((line) => !line.duplicateOf) : lines;
  const totals = totalBills(counted);
  const groups = groupBills(lines, grouping).map((group) => ({
    ...group,
    totals: totalBills(group.lines.filter((line) => counted.includes(line))),
  }));

  if (lines.length === 0) {
    return (
      <div className="card px-6 py-12">
        <p className="font-semibold">No bills found</p>
        <p className="mt-1 max-w-prose text-sm text-muted">Add billing statements to the case and run the analysis to see charges by provider.</p>
      </div>
    );
  }

  const exportCsv = () =>
    downloadText(
      `${caseCode}-bills.csv`,
      toCsv(
        ["Provider", "Date", "Code", "Service", "Billed", "Paid and adjusted", "Outstanding", "Possible duplicate", "Review status", "Source"],
        lines.map((line) => [
          line.provider, line.claim.date_text, line.claim.data.code ?? "", line.claim.text, line.billed, line.paid,
          Math.round((line.billed - line.paid) * 100) / 100, line.duplicateOf ? "Yes" : "No", line.claim.status,
          line.claim.sources[0] ? sourceLabel(line.claim.sources[0], documents) : "",
        ]),
      ),
    );

  return (
    <div className="space-y-6">
      <dl className="grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3">
        {(
          [
            ["Billed", totals.billed],
            ["Paid and adjusted", totals.paid],
            ["Outstanding", totals.outstanding],
          ] as const
        ).map(([label, amount]) => (
          <div key={label} className="bg-surface p-5">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums">{formatMoney(amount)}</dd>
          </div>
        ))}
      </dl>

      {duplicates.length > 0 && (
        <div className="rounded-md border border-amber-400 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <p className="font-bold">
            {duplicates.length === 1 ? "1 charge may be billed twice" : `${duplicates.length} charges may be billed twice`}, worth{" "}
            {formatMoney(totalBills(duplicates).billed)}.
          </p>
          <label className="mt-1.5 flex cursor-pointer items-center gap-2">
            <input type="checkbox" checked={skipDuplicates} onChange={(event) => setSkipDuplicates(event.target.checked)} className="size-4 accent-petrol" />
            Leave possible duplicates out of the totals
          </label>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Group bills by" className="flex gap-2">
          {(["provider", "month"] as const).map((value) => (
            <button key={value} type="button" aria-pressed={grouping === value} onClick={() => setGrouping(value)} className="chip">
              By {value}
            </button>
          ))}
        </div>
        <button type="button" onClick={exportCsv} className="btn btn-secondary">
          Download CSV
        </button>
      </div>

      <div className="space-y-4">
        {groups.map((group) => (
          <section key={group.key} className="card">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-line px-5 py-3">
              <h2 className="font-bold">{grouping === "month" ? formatRecordDate(group.key) : group.key}</h2>
              <p className="text-sm tabular-nums">
                <span className="font-semibold">{formatMoney(group.totals.billed)}</span> <span className="text-muted">billed, </span>
                <span className="font-semibold">{formatMoney(group.totals.outstanding)}</span> <span className="text-muted">outstanding</span>
              </p>
            </div>
            <ul className="divide-y divide-line">
              {group.lines.map((line) => (
                <Line key={line.claim.id} line={line} showProvider={grouping === "month"} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="max-w-prose text-sm text-muted">
        Totals are added up by the app, not by AI. They include charges a reviewer hasn&apos;t checked yet and leave out rejected ones.
      </p>
    </div>
  );
}

function Line({ line: { claim, provider, billed, paid, duplicateOf }, showProvider }: { line: BillLine; showProvider: boolean }) {
  return (
    <li className="grid gap-x-5 gap-y-1 px-5 py-3 text-sm sm:grid-cols-[7rem_1fr_7rem_7rem_6.5rem]">
      <span className="text-muted">{formatRecordDate(claim.date_text)}</span>
      <div>
        <p>
          {claim.text}
          {claim.data.code && <span className="ml-2 text-muted">{claim.data.code}</span>}
        </p>
        {showProvider && <p className="text-muted">{provider}</p>}
        {duplicateOf && (
          <p className="flex items-center gap-1 font-semibold text-amber-800">
            <Icon name="flag" className="size-4" />
            Same date, service, and amount as another line
          </p>
        )}
        {claim.sources[0]?.found && <SourceLink source={claim.sources[0]} />}
      </div>
      <span className="tabular-nums sm:text-right">
        <span className="text-muted sm:hidden">Billed </span>
        {formatMoney(billed)}
      </span>
      <span className="text-muted tabular-nums sm:text-right">
        <span className="sm:hidden">Paid </span>
        {formatMoney(paid)}
        <span className="max-sm:hidden"> paid</span>
      </span>
      <span className="sm:text-right">
        <ClaimStatusLabel status={claim.status} />
      </span>
    </li>
  );
}
