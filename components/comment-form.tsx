"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { request } from "@/lib/request";
import { Notice } from "./notice";

export function CommentForm({ caseId }: { caseId: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await request(`/api/cases/${caseId}/comments`, { method: "POST", body: { body } });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setBody("");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <label htmlFor="comment" className="label">
        Add a comment
      </label>
      <textarea id="comment" value={body} onChange={(event) => setBody(event.target.value)} rows={3} maxLength={4000} className="field" />
      <button type="submit" disabled={busy || !body.trim()} className="btn btn-primary">
        {busy ? "Posting…" : "Post comment"}
      </button>
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  );
}
