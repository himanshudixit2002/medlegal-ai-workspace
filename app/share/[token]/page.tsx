import type { Metadata } from "next";
import { connection } from "next/server";
import { PublicHeader } from "@/components/public-header";
import { PrintButton } from "@/components/print-button";
import { ReportArticle } from "@/components/report-article";
import { openShare } from "@/lib/shares";

export const metadata: Metadata = { title: "Shared report", robots: { index: false, follow: false } };

export default async function SharedReportPage({ params }: PageProps<"/share/[token]">) {
  await connection();
  const report = await openShare((await params).token);

  return (
    <>
      <div data-no-print>
        <PublicHeader />
      </div>
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 print:p-0">
        {report ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3" data-no-print>
              <p className="max-w-prose text-sm text-muted">Someone shared this report with you. It is read-only, and each visit is recorded.</p>
              <PrintButton />
            </div>
            <ReportArticle {...report} />
          </>
        ) : (
          <div className="py-12">
            <h1 className="text-2xl font-bold">This link doesn&apos;t work</h1>
            <p className="mt-2 max-w-prose text-muted">
              It may have expired, been turned off, or the case may have been reopened. Ask the person who sent it for a new one.
            </p>
          </div>
        )}
      </main>
    </>
  );
}
