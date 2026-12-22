import type { Metadata } from "next";
import { ReviewOutcomes, RunOutcomes, type ClaimCount } from "@/components/insight-charts";
import type { RunStatus } from "@/lib/ai/validator";
import { requireProfile } from "@/lib/auth";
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
    </div>
  );
}
