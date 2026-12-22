"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { MAX_SUMMARY_CHARS } from "@/lib/limits";
import { request } from "@/lib/request";
import type { CaseRow, Claim, Role } from "@/lib/types";
import { Notice } from "./notice";
import { ReviewWorkspace, type CheckClaim } from "./review-workspace";
import { useSources } from "./source";
import { TextDiff } from "./text-diff";

const saveCheck: CheckClaim = (claim, check) =>
  request<Claim>(`/api/claims/${claim.id}`, {
    method: "PATCH",
    body: check.status === "corrected"
      ? { status: check.status, note: check.note ?? null, text: check.text, date_text: check.date_text ?? null, end_date_text: check.end_date_text ?? null, billed: check.billed, paid: check.paid }
      : { status: check.status, note: check.note ?? null },
  });

export function CaseReview({ kase, claims, role }: { kase: CaseRow; claims: Claim[]; role: Role }) {
  const { documents } = useSources();
  const lockedReason =
    role !== "reviewer"
      ? "Only reviewers can check claims."
      : kase.status === "approved"
        ? "This case is approved. Reopen it below to change a claim."
        : null;

  return (
    <ReviewWorkspace
      initialClaims={claims}
      documents={documents}
      lockedReason={lockedReason}
      onCheck={saveCheck}
      renderFooter={(current) => <ApprovalPanel kase={kase} claims={current} isReviewer={role === "reviewer"} />}
    />
  );
}

type Action = "save" | "approve" | "reopen";
const DONE: Record<Action, string> = { save: "Draft saved.", approve: "Summary approved.", reopen: "Case reopened." };

function ApprovalPanel({ kase, claims, isReviewer }: { kase: CaseRow; claims: Claim[]; isReviewer: boolean }) {
  const router = useRouter();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [comparing, setComparing] = useState(false);
  const [busy, setBusy] = useState<Action | null>(null);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const approved = kase.status === "approved";
  const remaining = claims.filter((claim) => claim.status === "unreviewed").length;

  async function run(action: Action) {
    setBusy(action);
    setMessage(null);
    const summary = action === "reopen" ? undefined : (textarea.current?.value ?? "");
    const result = await request(`/api/cases/${kase.id}/review`, {
      method: "PATCH",
      body: { action, summary, revision: kase.revision },
    });
    setBusy(null);
    setMessage(result.ok ? { tone: "success", text: DONE[action] } : { tone: "error", text: result.error });
    if (result.ok) router.refresh();
  }

  return (
    <section aria-labelledby="summary-heading" className="border-t border-line pt-6">
      <h2 id="summary-heading" className="mb-2 text-lg font-bold">
        {approved ? "Approved summary" : "Draft summary"}
      </h2>
      <div className="max-w-3xl space-y-3">
        <SummaryWarning claims={claims} approved={approved} />
        {isReviewer && !approved ? (
          <textarea
            // Remounts with the saved text whenever the case changes on the server.
            key={kase.revision}
            ref={textarea}
            defaultValue={kase.summary ?? ""}
            rows={12}
            maxLength={MAX_SUMMARY_CHARS}
            aria-labelledby="summary-heading"
            className="field leading-relaxed"
          />
        ) : (
          <p className="rounded-lg border border-line bg-surface p-5 text-sm leading-relaxed whitespace-pre-line">{kase.summary}</p>
        )}
        {comparing && <TextDiff before={kase.structured_output?.draft_summary ?? ""} after={kase.summary ?? ""} />}
        <button type="button" onClick={() => setComparing(!comparing)} aria-expanded={comparing} className="link text-sm">
          {comparing ? "Hide changes" : "Show what changed from Claude's version"}
        </button>
        {isReviewer && (
          <div className="flex flex-wrap items-center gap-3">
            {approved ? (
              <button type="button" disabled={busy !== null} onClick={() => void run("reopen")} className="btn btn-secondary">
                {busy === "reopen" ? "Reopening…" : "Reopen case"}
              </button>
            ) : (
              <>
                <button type="button" disabled={busy !== null || remaining > 0} onClick={() => void run("approve")} className="btn btn-primary">
                  {busy === "approve" ? "Approving…" : "Approve Summary"}
                </button>
                <button type="button" disabled={busy !== null} onClick={() => void run("save")} className="btn btn-secondary">
                  {busy === "save" ? "Saving…" : "Save draft"}
                </button>
                {remaining > 0 && (
                  <p className="text-sm text-muted">
                    Check {remaining === 1 ? "the last claim" : `${remaining} more claims`} to unlock approval.
                  </p>
                )}
              </>
            )}
          </div>
        )}
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
      </div>
    </section>
  );
}

/** The summary is free text, so rejecting a claim doesn't remove it from the summary. */
export function SummaryWarning({ claims, approved }: { claims: Claim[]; approved: boolean }) {
  const changed = claims.filter((claim) => claim.status === "rejected" || claim.status === "corrected");
  if (approved || changed.length === 0) return null;
  return (
    <Notice tone="warning">
      <p className="font-semibold">Make sure the summary doesn&apos;t still rely on these:</p>
      <ul className="mt-1 list-disc pl-5">
        {changed.map((claim) => (
          <li key={claim.id}>
            {claim.original.text} <span className="text-muted">({claim.status})</span>
          </li>
        ))}
      </ul>
    </Notice>
  );
}
