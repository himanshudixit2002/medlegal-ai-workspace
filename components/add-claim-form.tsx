"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BODY_REGIONS, EVENT_CATEGORIES, STANCES, WORK_CAPACITIES } from "@/lib/ai/schema";
import { request } from "@/lib/request";
import type { ClaimKind } from "@/lib/types";
import { CAPACITY_LABELS, CATEGORY_LABELS, KIND_LABELS, REGION_LABELS, STANCE_LABELS } from "./claim-content";
import { Notice } from "./notice";
import type { SourceTarget } from "./source";

type AddableKind = Exclude<ClaimKind, "contradiction">;

const DETAILS: Partial<Record<AddableKind, { name: string; label: string; options: [value: string, label: string][] }>> = {
  event: { name: "category", label: "Event type", options: EVENT_CATEGORIES.map((value) => [value, CATEGORY_LABELS[value]]) },
  finding: { name: "stance", label: "Effect on the claim", options: STANCES.map((value) => [value, STANCE_LABELS[value]]) },
  diagnosis: { name: "body_region", label: "Body region", options: BODY_REGIONS.map((value) => [value, REGION_LABELS[value]]) },
  work_status: { name: "capacity", label: "Capacity", options: WORK_CAPACITIES.map((value) => [value, CAPACITY_LABELS[value]]) },
};
const DATED: ReadonlySet<AddableKind> = new Set(["event", "work_status", "bill"]);

/** Lets a reviewer add a fact that Claude missed, tied to the text they selected. */
export function AddClaimForm({ caseId, source, onDone }: { caseId: string; source: SourceTarget; onDone: () => void }) {
  const router = useRouter();
  const [kind, setKind] = useState<AddableKind>("event");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const details = DETAILS[kind];

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    const result = await request(`/api/cases/${caseId}/claims`, {
      method: "POST",
      body: {
        kind,
        text: form.get("text"),
        date_text: String(form.get("date_text") ?? "").trim() || null,
        data: {
          ...(details ? { [details.name]: form.get(details.name) } : null),
          ...(kind === "bill" ? { billed: Number(form.get("billed")), paid: Number(form.get("paid")) } : null),
        },
        ...source,
      },
    });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    onDone();
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="card space-y-3 border-l-4 border-l-marker p-4 text-sm">
      <p className="font-bold">Add a missed claim</p>
      <blockquote className="line-clamp-3 font-record">
        <mark className="bg-marker text-ink-fixed">{source.quote}</mark>
      </blockquote>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="font-semibold">
          Type
          <select value={kind} onChange={(event) => setKind(event.target.value as AddableKind)} className="field mt-1 font-normal">
            {(Object.keys(KIND_LABELS) as ClaimKind[])
              .filter((value) => value !== "contradiction")
              .map((value) => (
                <option key={value} value={value}>
                  {KIND_LABELS[value].one}
                </option>
              ))}
          </select>
        </label>
        {details && (
          <label className="font-semibold">
            {details.label}
            <select key={kind} name={details.name} className="field mt-1 font-normal">
              {details.options.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
        {DATED.has(kind) && (
          <label className="font-semibold">
            Date
            <input name="date_text" required placeholder="YYYY-MM-DD" className="field mt-1 font-normal" />
          </label>
        )}
        {kind === "bill" && (
          <>
            <label className="font-semibold">
              Billed
              <input name="billed" type="number" min={0} step="0.01" required className="field mt-1 font-normal" />
            </label>
            <label className="font-semibold">
              Paid and adjusted
              <input name="paid" type="number" min={0} step="0.01" defaultValue={0} required className="field mt-1 font-normal" />
            </label>
          </>
        )}
      </div>
      <label className="block font-semibold">
        What it says
        <textarea name="text" rows={2} required maxLength={4000} defaultValue={source.quote} className="field mt-1 font-normal" />
      </label>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="btn btn-primary">
          {busy ? "Adding…" : "Add claim"}
        </button>
        <button type="button" onClick={onDone} className="btn btn-secondary">
          Cancel
        </button>
      </div>
    </form>
  );
}
