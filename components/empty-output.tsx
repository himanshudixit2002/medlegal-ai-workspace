import type { Role } from "@/lib/types";

export function EmptyOutput({ role }: { role: Role }) {
  return (
    <div className="card border-dashed px-6 py-12">
      <p className="font-semibold">Nothing to show yet</p>
      <p className="mt-1 max-w-prose text-sm text-muted">
        {role === "staff"
          ? "Select Analyze with Claude to extract a timeline, findings, contradictions, missing records, and a draft summary."
          : "A staff member needs to run the analysis first."}
      </p>
    </div>
  );
}
