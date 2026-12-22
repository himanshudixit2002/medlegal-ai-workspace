"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { formatConfidence, formatDateTime } from "@/lib/format";
import type { AiRunRow, Person } from "@/lib/types";
import { RunStatusBadge } from "./badges";

export type RunRow = AiRunRow & {
  case: { case_code: string } | null;
  reviewer: Pick<Person, "full_name" | "email"> | null;
};

export function RunsTable({ runs }: { runs: RunRow[] }) {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <>
      <ul className="space-y-3 lg:hidden">
        {runs.map((run) => (
          <li key={run.id} className="card space-y-2 p-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <Link href={`/cases/${run.case_id}`} className="link">
                {run.case?.case_code ?? "View case"}
              </Link>
              <RunStatusBadge status={run.status} />
            </div>
            <p className="text-muted">
              {formatDateTime(run.created_at)}, {run.model}, prompt {run.prompt_version}
            </p>
            <p>
              Confidence {formatConfidence(run.confidence_score)}, {run.latency_ms.toLocaleString("en-US")} ms, {run.retry_count}{" "}
              {run.retry_count === 1 ? "retry" : "retries"}
            </p>
            {run.error_message && (
              <details>
                <summary className="font-semibold text-petrol">Show errors</summary>
                <pre className="mt-2 font-record text-xs wrap-break-word whitespace-pre-wrap">{run.error_message}</pre>
              </details>
            )}
          </li>
        ))}
      </ul>
      <div className="card overflow-x-auto max-lg:hidden">
      <table className="w-full min-w-5xl text-left text-sm">
        <thead className="border-b border-line text-muted">
          <tr className="*:px-4 *:py-3 *:font-semibold">
            <th scope="col">Time</th>
            <th scope="col">Case</th>
            <th scope="col">Status</th>
            <th scope="col">Confidence</th>
            <th scope="col">Latency</th>
            <th scope="col">Retries</th>
            <th scope="col">Prompt</th>
            <th scope="col">Model</th>
            <th scope="col">Approved by</th>
            <th scope="col">Errors</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((run) => {
            const open = openId === run.id;
            return (
              <Fragment key={run.id}>
                <tr className="border-t border-line first:border-t-0 *:px-4 *:py-3 *:whitespace-nowrap">
                  <td className="text-muted">{formatDateTime(run.created_at)}</td>
                  <td>
                    <Link href={`/cases/${run.case_id}`} className="link">
                      {run.case?.case_code ?? "View case"}
                    </Link>
                  </td>
                  <td>
                    <RunStatusBadge status={run.status} />
                  </td>
                  <td className="tabular-nums">{formatConfidence(run.confidence_score)}</td>
                  <td className="tabular-nums">{run.latency_ms.toLocaleString("en-US")} ms</td>
                  <td className="tabular-nums">{run.retry_count}</td>
                  <td>{run.prompt_version}</td>
                  <td>{run.model}</td>
                  <td>{run.reviewer ? run.reviewer.full_name || run.reviewer.email : ""}</td>
                  <td>
                    {run.error_message && (
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={`error-${run.id}`}
                        onClick={() => setOpenId(open ? null : run.id)}
                        className="link"
                      >
                        {open ? "Hide" : "Show"}
                      </button>
                    )}
                  </td>
                </tr>
                {open && (
                  <tr id={`error-${run.id}`}>
                    <td colSpan={10} className="bg-page px-4 py-3">
                      <pre className="font-record text-xs leading-relaxed whitespace-pre-wrap">{run.error_message}</pre>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      </div>
    </>
  );
}
