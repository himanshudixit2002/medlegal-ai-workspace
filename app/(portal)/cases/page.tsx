import type { Metadata } from "next";
import Link from "next/link";
import { CaseStatusBadge, UrgencyLabel } from "@/components/badges";
import { requireProfile } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { CaseRow } from "@/lib/types";

export const metadata: Metadata = { title: "Cases" };

const PAGE_SIZE = 100;

type Row = Pick<CaseRow, "id" | "case_code" | "claimant_alias" | "specialty" | "urgency" | "status" | "created_at"> & {
  reviewer: { full_name: string; email: string } | null;
};

export default async function CasesPage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cases")
    .select(
      "id, case_code, claimant_alias, specialty, urgency, status, created_at, reviewer:profiles!assigned_reviewer(full_name, email)",
    )
    .order("created_at", { ascending: false })
    .limit(PAGE_SIZE)
    .overrideTypes<Row[], { merge: false }>();
  if (error) throw new Error(`Could not load cases: ${error.message}`);

  const isStaff = profile.role === "staff";

  return (
    <>
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Cases</h1>
        {isStaff && (
          <Link href="/cases/new" className="btn bg-petrol text-white hover:bg-petrol-dark">
            New case
          </Link>
        )}
      </div>

      {data.length === 0 ? (
        <div className="rounded-lg border border-line bg-white px-6 py-12">
          <p className="font-semibold">No cases yet</p>
          <p className="mt-1 text-sm text-muted">
            {isStaff
              ? "Create one from a sample record to see the full workflow."
              : "Cases appear here once a staff member adds them."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-white">
          <table className="w-full min-w-3xl text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr className="*:px-4 *:py-3 *:font-semibold">
                <th scope="col">Case</th>
                <th scope="col">Claimant</th>
                <th scope="col">Specialty</th>
                <th scope="col">Urgency</th>
                <th scope="col">Status</th>
                <th scope="col">Reviewer</th>
                <th scope="col">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.map((row) => (
                <tr key={row.id} className="*:px-4 *:py-3 hover:bg-page/60">
                  <td className="whitespace-nowrap">
                    <Link href={`/cases/${row.id}`} className="link">
                      {row.case_code}
                    </Link>
                  </td>
                  <td>{row.claimant_alias}</td>
                  {/* Specialty and urgency are placeholders until an AI run sets them. */}
                  {row.specialty === "Unclassified" ? (
                    <td colSpan={2} className="text-muted">
                      Set by AI analysis
                    </td>
                  ) : (
                    <>
                      <td>{row.specialty}</td>
                      <td>
                        <UrgencyLabel urgency={row.urgency} />
                      </td>
                    </>
                  )}
                  <td>
                    <CaseStatusBadge status={row.status} />
                  </td>
                  <td className={row.reviewer ? "" : "text-muted"}>
                    {row.reviewer ? row.reviewer.full_name || row.reviewer.email : "Unassigned"}
                  </td>
                  <td className="whitespace-nowrap text-muted">{formatDate(row.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data.length === PAGE_SIZE && (
        <p className="mt-3 text-sm text-muted">Showing the {PAGE_SIZE} most recent cases.</p>
      )}
    </>
  );
}
