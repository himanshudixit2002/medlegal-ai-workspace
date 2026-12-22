import type { RunStatus } from "@/lib/ai/validator";
import type { ClaimKind } from "@/lib/types";
import { KIND_LABELS, KINDS } from "./claim-content";

type Outcome = "verified" | "corrected" | "rejected";
export interface ClaimCount {
  kind: ClaimKind;
  status: Outcome;
  n: number;
}

// Checked for color blindness and contrast as a set, in this order.
const OUTCOMES: { status: Outcome; label: string; color: string }[] = [
  { status: "verified", label: "Verified", color: "#0083a0" },
  { status: "corrected", label: "Corrected", color: "#c98500" },
  { status: "rejected", label: "Rejected", color: "#b3362b" },
];

const RUN_LABELS: { status: RunStatus; label: string }[] = [
  { status: "success", label: "Passed first time" },
  { status: "repaired", label: "Fixed by the retry" },
  { status: "failed_validation", label: "Sent to a person" },
  { status: "api_error", label: "API error" },
];

export function ReviewOutcomes({ counts }: { counts: ClaimCount[] }) {
  const countOf = (kind: ClaimKind, status: Outcome) => counts.find((row) => row.kind === kind && row.status === status)?.n ?? 0;
  const rows = KINDS.map((kind) => ({ kind, total: OUTCOMES.reduce((sum, { status }) => sum + countOf(kind, status), 0) }));
  const max = Math.max(1, ...rows.map((row) => row.total));

  return (
    <figure className="card p-5">
      <figcaption>
        <h2 className="font-bold">What reviewers did with each claim</h2>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {OUTCOMES.map(({ status, label, color }) => (
            <li key={status} className="flex items-center gap-1.5">
              <span className="size-3 rounded-sm" style={{ backgroundColor: color }} aria-hidden />
              {label}
            </li>
          ))}
        </ul>
      </figcaption>
      {rows.every((row) => row.total === 0) ? (
        <p className="mt-6 text-sm text-muted">No claims have been checked yet.</p>
      ) : (
        <>
          <div className="mt-5 space-y-4" aria-hidden>
            {rows.map(({ kind, total }) => (
              <div key={kind} className="grid grid-cols-[7.5rem_1fr_2rem] items-center gap-3 text-sm">
                <span>{KIND_LABELS[kind].many}</span>
                <span className="flex h-5 gap-0.5">
                  {OUTCOMES.map(({ status, label, color }) => {
                    const n = countOf(kind, status);
                    return (
                      n > 0 && (
                        <span
                          key={status}
                          title={`${label}: ${n} of ${total}`}
                          className="h-full last:rounded-r hover:brightness-110"
                          style={{ width: `${(n / max) * 100}%`, backgroundColor: color }}
                        />
                      )
                    );
                  })}
                </span>
                <span className="text-right font-semibold tabular-nums">{total}</span>
              </div>
            ))}
          </div>
          <details className="mt-5 text-sm">
            <summary className="text-muted">Show as a table</summary>
            <table className="mt-2 w-full text-left">
              <thead className="text-muted">
                <tr className="*:py-1 *:font-semibold">
                  <th scope="col">Claim type</th>
                  {OUTCOMES.map(({ status, label }) => (
                    <th key={status} scope="col" className="text-right">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {KINDS.map((kind) => (
                  <tr key={kind} className="*:py-1.5">
                    <th scope="row" className="font-normal">
                      {KIND_LABELS[kind].many}
                    </th>
                    {OUTCOMES.map(({ status }) => (
                      <td key={status} className="text-right tabular-nums">
                        {countOf(kind, status)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </figure>
  );
}

export function RunOutcomes({
  runs,
  total,
  medianLatencyMs,
}: {
  runs: Partial<Record<RunStatus, number>>;
  total: number;
  medianLatencyMs: number | null;
}) {
  const max = Math.max(1, ...Object.values(runs));
  return (
    <figure className="card p-5">
      <figcaption>
        <h2 className="font-bold">How each AI run ended</h2>
        <p className="mt-2 text-sm text-muted">
          {total} {total === 1 ? "run" : "runs"}
          {medianLatencyMs !== null && `, taking ${(medianLatencyMs / 1000).toFixed(1)} seconds at the median`}
        </p>
      </figcaption>
      {total === 0 ? (
        <p className="mt-6 text-sm text-muted">No analyses have been run yet.</p>
      ) : (
        <dl className="mt-5 space-y-4">
          {RUN_LABELS.map(({ status, label }) => {
            const n = runs[status] ?? 0;
            return (
              <div key={status} className="grid grid-cols-[8.5rem_1fr_2rem] items-center gap-3 text-sm" title={`${label}: ${n} of ${total}`}>
                <dt>{label}</dt>
                <dd className="h-5" aria-hidden>
                  {n > 0 && <span className="block h-full rounded-r bg-petrol" style={{ width: `${(n / max) * 100}%` }} />}
                </dd>
                <dd className="text-right font-semibold tabular-nums">{n}</dd>
              </div>
            );
          })}
        </dl>
      )}
    </figure>
  );
}
