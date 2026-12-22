import type { Metadata } from "next";
import Link from "next/link";
import { CaseBrowser } from "@/components/case-browser";
import { requireProfile } from "@/lib/auth";
import { CASE_LIST_LIMIT, getCaseOverviews } from "@/lib/cases";

export const metadata: Metadata = { title: "Cases" };

export default async function CasesPage() {
  const profile = await requireProfile();
  const cases = await getCaseOverviews();
  const isStaff = profile.role === "staff";

  return (
    <>
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Cases</h1>
        {isStaff && (
          <Link href="/cases/new" className="btn btn-link-primary">
            New case
          </Link>
        )}
      </div>
      {cases.length === 0 ? (
        <div className="card px-6 py-12">
          <p className="font-semibold">No cases yet</p>
          <p className="mt-1 text-sm text-muted">
            {isStaff ? "Create one from a sample record to see the full workflow." : "Cases appear here once a staff member adds them."}
          </p>
        </div>
      ) : (
        <CaseBrowser cases={cases} profileId={profile.id} today={new Date().toISOString().slice(0, 10)} limit={CASE_LIST_LIMIT} />
      )}
    </>
  );
}
