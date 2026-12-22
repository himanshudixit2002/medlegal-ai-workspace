"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { request } from "@/lib/request";
import { Notice } from "./notice";

export function CrmButton({ caseId, approved, sentAt }: { caseId: string; approved: boolean; sentAt: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function send() {
    setBusy(true);
    setMessage(null);
    const result = await request(`/api/cases/${caseId}/sync-crm`, { method: "POST" });
    setBusy(false);
    setMessage(result.ok ? { tone: "success", text: "Sent to the CRM." } : { tone: "error", text: result.error });
    if (result.ok) router.refresh();
  }

  return (
    <div className="space-y-2">
      <button type="button" disabled={busy || !approved} onClick={() => void send()} className="btn btn-secondary w-full">
        {busy ? "Sending…" : "Send to CRM (n8n)"}
      </button>
      <p className="text-sm text-muted">
        {!approved ? "A reviewer must approve the summary first." : sentAt ? `Last sent ${sentAt}` : "Not sent yet"}
      </p>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
    </div>
  );
}
