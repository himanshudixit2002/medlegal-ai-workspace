import type { Metadata } from "next";
import { ReviewOutcomes, RunOutcomes, type ClaimCount } from "@/components/insight-charts";
import type { RunStatus } from "@/lib/ai/validator";
import { estimateCost } from "@/lib/ai-cost";
import { requireProfile } from "@/lib/auth";
import { formatMoney } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { CaseStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Insights" };

interface Insights {
  cases: Partial<Record<CaseStatus, number>>;
  runs: Partial<Record<RunStatus, number>>;
  claims: ClaimCount[];
  claims_total: number;
  claims_grounded: number;
  ungrounded_checked: number;
  ungrounded_caught: number;
  avg_confidence: number | null;
  median_latency_ms: number | null;
  median_hours_to_approval: number | null;
  added_by_people: number;
  usage: { kind: string; model: string | null; calls: number; input: number; output: number }[];
}

const percent = (part: number, whole: number) => (whole === 0 ? "None yet" : `${Math.round((part / whole) * 100)}%`);

function duration(hours: number | null): string {
  if (hours === null) return "None yet";
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  return hours < 48 ? `${hours.toFixed(1)} hours` : `${(hours / 24).toFixed(1)} days`;
}

export default async function InsightsPage() {
  await requireProfile();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("workspace_insights");
  if (error) throw new Error(`Could not load insights: ${error.message}`);
  const insights = data as Insights;

  const checked = insights.claims.reduce((total, row) => total + row.n, 0);
  const verified = insights.claims.filter((row) => row.status === "verified").reduce((total, row) => total + row.n, 0);
  const totalRuns = Object.values(insights.runs).reduce((total, count) => total + count, 0);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Insights</h1>
        <p className="mt-1 text-sm text-muted">How well Claude&apos;s drafts hold up when people check them. Simulated runs aren&apos;t counted.</p>
      </div>

      {insights.avg_confidence !== null && checked > 0 && (
        <p className="max-w-prose text-xl leading-snug font-semibold">
          Claude rated its own confidence at {Math.round(insights.avg_confidence * 100)}% on average. Reviewers verified{" "}
          {percent(verified, checked)} of its claims without changes.
        </p>
      )}

      <dl className="grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Claims checked", `${checked} of ${insights.claims_total}`, "Across every analysis"],
          ["Quotes found word for word", percent(insights.claims_grounded, insights.claims_total), "Looked up automatically"],
          ["Unfound quotes that were wrong", percent(insights.ungrounded_caught, insights.ungrounded_checked), "Corrected or rejected on review"],
          ["Median time to approval", duration(insights.median_hours_to_approval), "From creating the case"],
        ].map(([label, value, hint]) => (
          <div key={label} className="flex flex-col bg-surface p-5">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1 text-2xl font-bold">{value}</dd>
            <dd className="mt-1 text-sm text-muted">{hint}</dd>
          </div>
        ))}
      </dl>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <ReviewOutcomes counts={insights.claims} />
        <RunOutcomes runs={insights.runs} total={totalRuns} medianLatencyMs={insights.median_latency_ms} />
      </div>
      <p className="text-sm">
        {insights.added_by_people === 0
          ? "Reviewers haven't had to add any facts that Claude missed."
          : `Reviewers added ${insights.added_by_people} ${insights.added_by_people === 1 ? "fact" : "facts"} that Claude missed.`}
      </p>
      <Usage usage={insights.usage} />
    </div>
  );
}

const USAGE_LABELS: Record<string, string> = { analysis: "Analyses", question: "Questions", draft: "Drafts", transcription: "Scans read" };

function Usage({ usage }: { usage: Insights["usage"] }) {
  if (usage.length === 0) return null;
  const rows = usage.map((row) => ({ ...row, cost: estimateCost(row.model, row.input, row.output) }));
  const known = rows.every((row) => row.cost !== null);
  const total = rows.reduce((sum, row) => sum + (row.cost ?? 0), 0);
  return (
    <section className="card">
      <div className="border-b border-line px-5 py-3">
        <h2 className="font-bold">Claude usage</h2>
        <p className="text-sm text-muted">
          About {formatMoney(total)} so far{!known && ", not counting models without a listed price"}. Estimated from list prices, so check your
          Anthropic bill for the real figure.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr className="*:px-5 *:py-2.5 *:font-semibold">
              <th scope="col">Used for</th>
              <th scope="col">Model</th>
              <th scope="col" className="text-right">
                Calls
              </th>
              <th scope="col" className="text-right">
                Tokens in
              </th>
              <th scope="col" className="text-right">
                Tokens out
              </th>
              <th scope="col" className="text-right">
                Estimate
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={`${row.kind}-${row.model}`} className="*:px-5 *:py-2.5 tabular-nums">
                <th scope="row" className="font-semibold">
                  {USAGE_LABELS[row.kind] ?? row.kind}
                </th>
                <td className="text-muted">{row.model ?? "Not recorded"}</td>
                <td className="text-right">{row.calls}</td>
                <td className="text-right">{row.input.toLocaleString("en-US")}</td>
                <td className="text-right">{row.output.toLocaleString("en-US")}</td>
                <td className="text-right">{row.cost === null ? "Unknown" : formatMoney(row.cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
