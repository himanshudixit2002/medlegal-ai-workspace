"use client";

import Link from "next/link";
import { useState } from "react";
import { formatDate } from "@/lib/format";
import type { CaseOverview, CaseStatus, Urgency } from "@/lib/types";
import { CASE_STATUS_LABELS, CaseStatusBadge, UrgencyLabel } from "./badges";
import { CaseCard, ClaimProgress, DueDate } from "./case-items";

type View = "list" | "board";
const STATUSES = Object.keys(CASE_STATUS_LABELS) as CaseStatus[];

export function CaseBrowser({ cases, profileId, today, limit }: { cases: CaseOverview[]; profileId: string; today: string; limit: number }) {
  const [view, setView] = useState<View>("list");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<CaseStatus | "">("");
  const [urgency, setUrgency] = useState<Urgency | "">("");
  const [mine, setMine] = useState(false);

  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = cases.filter((kase) => {
    const text = `${kase.case_code} ${kase.claimant_alias} ${kase.has_output ? kase.specialty : ""} ${kase.reviewer_name ?? ""}`.toLowerCase();
    return (
      words.every((word) => text.includes(word)) &&
      (!urgency || (kase.has_output && kase.urgency === urgency)) &&
      (!mine || kase.assigned_reviewer === profileId)
    );
  });
  // The board already splits by status, so the status filter applies to the list only.
  const listed = status ? matching.filter((kase) => kase.status === status) : matching;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          aria-label="Search cases"
          placeholder="Search by claimant, code, specialty, or reviewer"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="field min-w-0 flex-[1_1_16rem]"
        />
        {view === "list" && (
          <select aria-label="Status" value={status} onChange={(event) => setStatus(event.target.value as CaseStatus | "")} className="field w-auto">
            <option value="">Any status</option>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {CASE_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        )}
        <select aria-label="Urgency" value={urgency} onChange={(event) => setUrgency(event.target.value as Urgency | "")} className="field w-auto">
          <option value="">Any urgency</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <button type="button" aria-pressed={mine} onClick={() => setMine(!mine)} className="chip">
          Assigned to me
        </button>
        <div role="group" aria-label="View" className="ml-auto flex rounded-md border border-line bg-surface p-0.5">
          {(["list", "board"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={view === value}
              onClick={() => setView(value)}
              className="rounded px-3 py-1.5 text-sm font-semibold text-muted capitalize aria-pressed:bg-page aria-pressed:text-ink"
            >
              {value}
            </button>
          ))}
        </div>
      </div>

      {view === "board" ? (
        <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 xl:grid xl:grid-cols-4">
          {STATUSES.map((value) => {
            const column = matching.filter((kase) => kase.status === value);
            return (
              <section key={value} className="w-[80vw] max-w-xs shrink-0 snap-center xl:w-auto xl:max-w-none">
                <h2 className="mb-3 flex items-center gap-2">
                  <CaseStatusBadge status={value} />
                  <span className="text-sm text-muted tabular-nums">{column.length}</span>
                </h2>
                <ul className="space-y-3">
                  {column.map((kase) => (
                    <li key={kase.id}>
                      <CaseCard kase={kase} today={today} showStatus={false} />
                    </li>
                  ))}
                  {column.length === 0 && <li className="rounded-lg border border-dashed border-line px-4 py-6 text-sm text-muted">No cases</li>}
                </ul>
              </section>
            );
          })}
        </div>
      ) : listed.length === 0 ? (
        <p className="card px-6 py-10 text-sm text-muted">No cases match these filters.</p>
      ) : (
        <>
          <ul className="space-y-3 lg:hidden">
            {listed.map((kase) => (
              <li key={kase.id}>
                <CaseCard kase={kase} today={today} />
              </li>
            ))}
          </ul>
          <div className="card overflow-x-auto max-lg:hidden">
            <CaseTable cases={listed} today={today} />
          </div>
        </>
      )}
      {cases.length >= limit && <p className="text-sm text-muted">Searching the {limit} most recent cases.</p>}
    </div>
  );
}

function CaseTable({ cases, today }: { cases: CaseOverview[]; today: string }) {
  return (
    <table className="w-full text-left text-sm">
      <thead className="border-b border-line text-muted">
        <tr className="*:px-4 *:py-3 *:font-semibold">
          <th scope="col">Case</th>
          <th scope="col">Claimant</th>
          <th scope="col">Specialty</th>
          <th scope="col">Urgency</th>
          <th scope="col">Status</th>
          <th scope="col">Claims</th>
          <th scope="col">Reviewer</th>
          <th scope="col">Due</th>
          <th scope="col">Created</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {cases.map((kase) => (
          <tr key={kase.id} className="*:px-4 *:py-3 hover:bg-page/60">
            <td className="whitespace-nowrap">
              <Link href={`/cases/${kase.id}`} className="link">
                {kase.case_code}
              </Link>
            </td>
            <td>{kase.claimant_alias}</td>
            {/* Specialty and urgency are placeholders until an analysis sets them. */}
            {kase.has_output ? (
              <>
                <td>{kase.specialty}</td>
                <td>
                  <UrgencyLabel urgency={kase.urgency} />
                </td>
              </>
            ) : (
              <td colSpan={2} className="text-muted">
                Set by AI analysis
              </td>
            )}
            <td>
              <CaseStatusBadge status={kase.status} />
            </td>
            <td className="whitespace-nowrap">
              <ClaimProgress kase={kase} />
            </td>
            <td className={kase.reviewer_name ? "" : "text-muted"}>{kase.reviewer_name ?? "Unassigned"}</td>
            <td className="whitespace-nowrap">
              <DueDate kase={kase} today={today} />
            </td>
            <td className="whitespace-nowrap text-muted">{formatDate(kase.created_at)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
