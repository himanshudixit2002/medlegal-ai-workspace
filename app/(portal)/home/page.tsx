import type { Metadata } from "next";
import Link from "next/link";
import { CaseCard } from "@/components/case-items";
import { requireProfile } from "@/lib/auth";
import { getCaseOverviews } from "@/lib/cases";
import { buildQueue } from "@/lib/work-queue";

export const metadata: Metadata = { title: "Home" };

export default async function HomePage() {
  const profile = await requireProfile();
  const cases = await getCaseOverviews();
  const sections = buildQueue(cases, profile);
  const total = sections.reduce((sum, section) => sum + section.cases.length, 0);
  const today = new Date().toISOString().slice(0, 10);
  const firstName = profile.full_name.split(" ")[0];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{firstName ? `Hello, ${firstName}` : "Home"}</h1>
          <p className="mt-1 text-muted">
            {total === 0 ? "Nothing is waiting for you." : total === 1 ? "1 case is open." : `${total} cases are open.`}
          </p>
        </div>
        {profile.role === "staff" && (
          <Link href="/cases/new" className="btn btn-link-primary">
            New case
          </Link>
        )}
      </div>

      {cases.length === 0 && profile.role === "staff" && (
        <div className="card px-6 py-12">
          <p className="font-semibold">Start with a sample case</p>
          <p className="mt-1 max-w-prose text-sm text-muted">
            Create a case from one of the fictional samples to see the whole workflow, from analysis to a signed-off report.
          </p>
        </div>
      )}

      {sections.map(
        ({ title, hint, cases: items }) =>
          items.length > 0 && (
            <section key={title}>
              <h2 className="text-lg font-bold">
                {title} <span className="font-normal text-muted tabular-nums">{items.length}</span>
              </h2>
              <p className="mb-3 text-sm text-muted">{hint}</p>
              <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {items.slice(0, 9).map((kase) => (
                  <li key={kase.id}>
                    <CaseCard kase={kase} today={today} />
                  </li>
                ))}
              </ul>
              {items.length > 9 && (
                <Link href="/cases" className="link mt-3 inline-block text-sm">
                  See all cases
                </Link>
              )}
            </section>
          ),
      )}
    </div>
  );
}
