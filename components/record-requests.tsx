"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatRecordDate } from "@/lib/dates";
import { request } from "@/lib/request";
import type { Claim, RecordRequest } from "@/lib/types";
import { Notice } from "./notice";

const STATUS_LABELS: Record<RecordRequest["status"], string> = {
  draft: "Not sent",
  sent: "Sent",
  received: "Received",
  unavailable: "Doesn't exist",
};

export function RecordRequests({
  caseId,
  claims,
  requests,
  canEdit,
  today,
}: {
  caseId: string;
  claims: Claim[];
  requests: RecordRequest[];
  canEdit: boolean;
  today: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const requested = new Set(requests.map((item) => item.record_name));
  const missing = claims.filter((claim) => claim.kind === "missing_record" && claim.status !== "rejected" && !requested.has(claim.text));

  async function send(url: string, init: { method: string; body: unknown }) {
    setBusy(true);
    setError(null);
    const result = await request(url, init);
    setBusy(false);
    if (!result.ok) setError(result.error);
    else router.refresh();
    return result.ok;
  }

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-bold">Record requests</h2>
        <p className="text-sm text-muted">Track each missing record from the letter to its arrival. The app writes the letter, and you send it.</p>
      </div>
      {error && <Notice tone="error">{error}</Notice>}

      {canEdit && missing.length > 0 && (
        <ul className="card divide-y divide-line text-sm">
          {missing.map((claim) => (
            <li key={claim.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div>
                <p className="font-semibold">{claim.text}</p>
                {claim.data.why && <p className="text-muted">{claim.data.why}</p>}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void send(`/api/cases/${caseId}/requests`, { method: "POST", body: { record_name: claim.text.slice(0, 300) } })}
                className="btn btn-primary px-3 py-1.5"
              >
                Prepare request
              </button>
            </li>
          ))}
        </ul>
      )}

      {requests.length > 0 && (
        <ul className="card divide-y divide-line text-sm">
          {requests.map((item) => {
            const late = item.status === "sent" && item.follow_up_on !== null && item.follow_up_on < today;
            return (
              <li key={item.id} className="space-y-3 px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">{item.record_name}</p>
                    <p className={late ? "font-semibold text-red-700" : "text-muted"}>
                      {STATUS_LABELS[item.status]}
                      {item.sent_on && item.status === "sent" && ` ${formatRecordDate(item.sent_on)}`}
                      {item.status === "sent" && item.follow_up_on && `. ${late ? "Follow-up was due" : "Follow up"} ${formatRecordDate(item.follow_up_on)}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" aria-expanded={openId === item.id} onClick={() => setOpenId(openId === item.id ? null : item.id)} className="btn btn-secondary px-3 py-1.5">
                      {openId === item.id ? "Close letter" : "Open letter"}
                    </button>
                    {canEdit && (
                      <select
                        aria-label={`Status of ${item.record_name}`}
                        value={item.status}
                        disabled={busy}
                        onChange={(event) => void send(`/api/requests/${item.id}`, { method: "PATCH", body: { status: event.target.value } })}
                        className="field w-auto py-1.5"
                      >
                        {Object.entries(STATUS_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
                {openId === item.id && (
                  <LetterEditor item={item} canEdit={canEdit} busy={busy} onSave={(body) => send(`/api/requests/${item.id}`, { method: "PATCH", body })} />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {missing.length === 0 && requests.length === 0 && <p className="text-sm text-muted">No missing records have been found.</p>}
    </section>
  );
}

function LetterEditor({
  item,
  canEdit,
  busy,
  onSave,
}: {
  item: RecordRequest;
  canEdit: boolean;
  busy: boolean;
  onSave: (body: { recipient: string; letter: string; follow_up_on: string | null }) => Promise<boolean>;
}) {
  const [letter, setLetter] = useState(item.letter);
  const [note, setNote] = useState<string | null>(null);
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const saved = await onSave({ recipient: String(form.get("recipient")), letter, follow_up_on: String(form.get("follow_up_on")) || null });
        setNote(saved ? "Saved" : null);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="font-semibold">
          Provider or facility
          <input name="recipient" defaultValue={item.recipient} readOnly={!canEdit} maxLength={300} className="field mt-1 font-normal" />
        </label>
        <label className="font-semibold">
          Follow up on
          <input type="date" name="follow_up_on" defaultValue={item.follow_up_on ?? ""} readOnly={!canEdit} className="field mt-1 font-normal" />
        </label>
      </div>
      <textarea
        aria-label="Letter"
        value={letter}
        onChange={(event) => setLetter(event.target.value)}
        readOnly={!canEdit}
        rows={18}
        maxLength={10_000}
        className="field font-record leading-relaxed"
      />
      <div className="flex flex-wrap items-center gap-2">
        {canEdit && (
          <button type="submit" disabled={busy} className="btn btn-primary">
            Save letter
          </button>
        )}
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(letter);
            setNote("Copied");
          }}
          className="btn btn-secondary"
        >
          Copy
        </button>
        <span role="status" className="text-muted">
          {note}
        </span>
      </div>
    </form>
  );
}
