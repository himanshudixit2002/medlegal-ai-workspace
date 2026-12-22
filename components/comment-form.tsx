"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { findMentions } from "@/lib/mentions";
import { request } from "@/lib/request";
import type { Person } from "@/lib/types";
import { Notice } from "./notice";

export function CommentForm({ caseId, people }: { caseId: string; people: Person[] }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Suggests names while the last word starts with @.
  const typed = /(?:^|\s)@([^\s@]*)$/.exec(body)?.[1];
  const options = typed === undefined ? [] : people.filter((person) => person.full_name.toLowerCase().startsWith(typed.toLowerCase())).slice(0, 5);
  const mentioned = findMentions(body, people);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await request(`/api/cases/${caseId}/comments`, { method: "POST", body: { body, mentions: mentioned.map((person) => person.id) } });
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
      <textarea
        id="comment"
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder="Type @ to mention someone"
        rows={3}
        maxLength={4000}
        className="field"
      />
      {options.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Mention">
          {options.map((person) => (
            <button key={person.id} type="button" onClick={() => setBody(body.replace(/@([^\s@]*)$/, `@${person.full_name} `))} className="chip">
              {person.full_name}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || !body.trim()} className="btn btn-primary">
          {busy ? "Posting…" : "Post comment"}
        </button>
        {mentioned.length > 0 && <p className="text-sm text-muted">Will notify {mentioned.map((person) => person.full_name).join(", ")}</p>}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  );
}
