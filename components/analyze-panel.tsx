"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { RunStatus } from "@/lib/ai/validator";
import { request } from "@/lib/request";
import { Notice } from "./notice";

export function AnalyzePanel({ caseId, hasOutput }: { caseId: string; hasOutput: boolean }) {
  const router = useRouter();
  const [simulate, setSimulate] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [running, setRunning] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const busy = running || refreshing;

  async function analyze() {
    setConfirming(false);
    setRunning(true);
    setMessage(null);
    const result = await request<{ status: RunStatus; error: string | null }>(`/api/cases/${caseId}/analyze`, {
      method: "POST",
      body: { simulateBadOutput: simulate, confirmReplace: hasOutput },
    });
    setRunning(false);

    if (!result.ok) {
      setMessage({ tone: "error", text: result.error });
    } else if (result.data.status === "api_error") {
      setMessage({ tone: "error", text: `The analysis didn't finish.\n${result.data.error}` });
    } else if (result.data.status === "repaired") {
      setMessage({ tone: "success", text: "Draft ready. The first response failed validation and the retry fixed it." });
    } else if (result.data.status === "success") {
      setMessage({ tone: "success", text: "Draft ready. Every claim now needs a check." });
    }
    // A failed validation is shown by the page's own warning banner after the refresh.
    startRefresh(() => router.refresh());
  }

  return (
    <div className="w-full max-w-md space-y-3 sm:w-auto">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 sm:justify-end">
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={simulate}
            disabled={busy}
            onChange={(e) => setSimulate(e.target.checked)}
            className="size-4 accent-petrol"
          />
          Demo: Simulate Malformed AI Output
        </label>
        {!confirming && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setMessage(null);
              if (hasOutput) setConfirming(true);
              else void analyze();
            }}
            className="btn btn-primary"
          >
            {busy ? "Analyzing…" : hasOutput ? "Run analysis again" : "Analyze with Claude"}
          </button>
        )}
      </div>

      {confirming && (
        <div className="rounded-md border border-line bg-surface p-4 text-sm">
          <p>
            {simulate
              ? "The simulated output will fail, so the summary will be kept. The case will move to human review."
              : "A successful run replaces the current summary and claims, so the review starts over. The old versions stay in the database."}
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => void analyze()} className="btn btn-primary">
              Run analysis
            </button>
            <button type="button" onClick={() => setConfirming(false)} className="btn btn-secondary">
              Cancel
            </button>
          </div>
        </div>
      )}
      {running && !simulate && (
        <p role="status" className="text-sm text-muted sm:text-right">
          Claude is reading the records. This can take a few minutes.
        </p>
      )}
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
    </div>
  );
}
