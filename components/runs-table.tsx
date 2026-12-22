"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { formatConfidence, formatDateTime } from "@/lib/format";
import type { AiRunRow, Profile } from "@/lib/types";
import { RunStatusBadge } from "./badges";

export type RunRow = Omit<AiRunRow, "raw_response" | "reviewed_by"> & {
  case: { case_code: string } | null;
  reviewer: Pick<Profile, "full_name" | "email"> | null;
};

export function RunsTable({ runs }: { runs: RunRow[] }) {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-white">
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
  );
}
