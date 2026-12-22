"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { request } from "@/lib/request";
import type { CaseRow, Role } from "@/lib/types";
import { Notice } from "./notice";

type Action = "save" | "approve" | "sync";

export function SummaryPanel({ kase, summary, role }: { kase: CaseRow; summary: string; role: Role }) {
  const router = useRouter();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState<Action | null>(null);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const isReviewer = role === "reviewer";
  const isApproved = kase.status === "approved";

  async function run(action: Action) {
    setBusy(action);
    setMessage(null);
    const result =
      action === "sync"
        ? await request(`/api/cases/${kase.id}/sync-crm`, { method: "POST" })
        : await request(`/api/cases/${kase.id}/review`, {
            method: "PATCH",
            body: { action, draft_summary: textarea.current?.value ?? "", updated_at: kase.updated_at },
          });
    setBusy(null);
    if (!result.ok) return setMessage({ tone: "error", text: result.error });

    const done = { save: "Draft saved.", approve: "Summary approved.", sync: "Sent to the CRM." };
    setMessage({ tone: "success", text: done[action] });
    if (action !== "sync") router.refresh();
  }

  return (
    <section aria-labelledby="summary-heading">
      <h2 id="summary-heading" className="mb-2 font-bold">
        {isApproved ? "Approved summary" : "Draft summary"}
      </h2>
      {isReviewer ? (
        <textarea
          // Remounts with the saved text whenever the case changes on the server.
          key={kase.updated_at}
          ref={textarea}
          defaultValue={summary}
          rows={10}
          maxLength={20_000}
          aria-labelledby="summary-heading"
          className="field leading-relaxed"
        />
      ) : (
        <p className="rounded-lg border border-line bg-white p-5 text-sm leading-relaxed whitespace-pre-line">
          {summary}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3">
        {isReviewer ? (
          <>
            <button type="button" disabled={busy !== null} onClick={() => void run("approve")} className="btn btn-primary">
              {busy === "approve" ? "Approving…" : isApproved ? "Approve Changes" : "Approve Summary"}
            </button>
            {!isApproved && (
              <button type="button" disabled={busy !== null} onClick={() => void run("save")} className="btn btn-secondary">
                {busy === "save" ? "Saving…" : "Save draft"}
              </button>
            )}
            <p className="text-sm text-muted">Only staff can send cases to the CRM.</p>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={busy !== null || !isApproved}
              onClick={() => void run("sync")}
              className="btn btn-primary"
            >
              {busy === "sync" ? "Sending…" : "Send to CRM (n8n)"}
            </button>
            {!isApproved && <p className="text-sm text-muted">A reviewer must approve the summary first.</p>}
          </>
        )}
      </div>
      {message && (
        <div className="mt-3">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}
    </section>
  );
}
