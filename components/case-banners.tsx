import type { AiRunRow, CaseRow } from "@/lib/types";
import { Notice } from "./notice";

/** Warnings about the state of the AI output, shown wherever people read or review it. */
export function CaseBanners({ kase, runs }: { kase: CaseRow; runs: AiRunRow[] }) {
  const latest = runs[0];
  const current = runs.find((run) => run.id === kase.current_run_id);
  const hasNewDocuments = current && kase.documents_updated_at > current.created_at;

  return (
    <>
      {kase.status === "needs_human_review" && (
        <Notice tone="warning">
          <p className="font-bold">AI output failed validation. This case needs human review.</p>
          <p className="mt-1">
            {!kase.structured_output
              ? "No draft was saved. Run the analysis again, or review the records by hand."
              : latest?.id === kase.current_run_id
                ? "Claude's low-confidence draft is shown below. Check every claim against the records before approving it."
                : "The previous summary was kept and is shown below. The failed output was not applied."}
          </p>
          {latest?.error_message && (
            <details className="mt-2">
              <summary className="font-semibold">Show what failed</summary>
              <pre className="mt-2 font-record text-xs whitespace-pre-wrap">{latest.error_message}</pre>
            </details>
          )}
        </Notice>
      )}
      {hasNewDocuments && (
        <Notice tone="warning">
          <p className="font-bold">Documents were added after the last analysis.</p>
          <p className="mt-1">The timeline, findings, and summary don&apos;t include them until the analysis is run again.</p>
        </Notice>
      )}
    </>
  );
}
