"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { request } from "@/lib/request";
import type { Playbook } from "@/lib/types";
import { Notice } from "./notice";

export function PlaybookEditor({ playbooks, canEdit }: { playbooks: Playbook[]; canEdit: boolean }) {
  const [openId, setOpenId] = useState<string | "new" | null>(null);
  return (
    <div className="space-y-4">
      <ul className="card divide-y divide-line">
        {playbooks.map((playbook) => (
          <li key={playbook.id} className="p-5">
            {openId === playbook.id ? (
              <PlaybookForm playbook={playbook} onDone={() => setOpenId(null)} />
            ) : (
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-bold">{playbook.name}</h2>
                  <p className="mt-1 text-sm whitespace-pre-line text-muted">{playbook.instructions}</p>
                </div>
                {canEdit && (
                  <button type="button" onClick={() => setOpenId(playbook.id)} className="btn btn-secondary px-3 py-1.5">
                    Edit
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {canEdit &&
        (openId === "new" ? (
          <div className="card p-5">
            <PlaybookForm playbook={null} onDone={() => setOpenId(null)} />
          </div>
        ) : (
          <button type="button" onClick={() => setOpenId("new")} className="btn btn-primary">
            New playbook
          </button>
        ))}
    </div>
  );
}

function PlaybookForm({ playbook, onDone }: { playbook: Playbook | null; onDone: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setBusy(true);
        setError(null);
        const result = await request("/api/playbooks", {
          method: "PUT",
          body: { id: playbook?.id ?? null, name: form.get("name"), instructions: form.get("instructions") },
        });
        setBusy(false);
        if (!result.ok) return setError(result.error);
        onDone();
        router.refresh();
      }}
    >
      <label className="block text-sm font-semibold">
        Name
        <input name="name" required maxLength={80} defaultValue={playbook?.name} className="field mt-1 font-normal" />
      </label>
      <label className="block text-sm font-semibold">
        What Claude should focus on
        <textarea name="instructions" required maxLength={2000} rows={5} defaultValue={playbook?.instructions} className="field mt-1 font-normal" />
      </label>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn btn-primary">
          {busy ? "Saving…" : "Save playbook"}
        </button>
        <button type="button" onClick={onDone} className="btn btn-secondary">
          Cancel
        </button>
      </div>
    </form>
  );
}
