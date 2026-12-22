"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatRecordDate } from "@/lib/dates";
import { request } from "@/lib/request";
import type { CaseRow, Person, Playbook } from "@/lib/types";

export function Assignment({
  kase,
  reviewers,
  playbooks,
  canEdit,
}: {
  kase: CaseRow;
  reviewers: Person[];
  playbooks: Playbook[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState({
    assigned_reviewer: kase.assigned_reviewer,
    due_date: kase.due_date,
    incident_date: kase.incident_date,
    playbook_id: kase.playbook_id,
  });
  const [status, setStatus] = useState<string | null>(null);

  if (!canEdit) {
    const reviewer = reviewers.find((person) => person.id === kase.assigned_reviewer);
    return (
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-muted">Reviewer</dt>
          <dd className="font-semibold">{reviewer ? reviewer.full_name || reviewer.email : "Unassigned"}</dd>
        </div>
        <div>
          <dt className="text-muted">Due</dt>
          <dd className="font-semibold">{kase.due_date ? formatRecordDate(kase.due_date) : "No due date"}</dd>
        </div>
        <div>
          <dt className="text-muted">Incident</dt>
          <dd className="font-semibold">{kase.incident_date ? formatRecordDate(kase.incident_date) : "Not set"}</dd>
        </div>
        <div>
          <dt className="text-muted">Playbook</dt>
          <dd className="font-semibold">{playbooks.find((item) => item.id === kase.playbook_id)?.name ?? "None"}</dd>
        </div>
      </dl>
    );
  }

  async function save(next: typeof value) {
    const previous = value;
    setValue(next);
    setStatus("Saving…");
    const result = await request(`/api/cases/${kase.id}`, { method: "PATCH", body: next });
    if (!result.ok) setValue(previous);
    setStatus(result.ok ? "Saved" : result.error);
    if (result.ok) router.refresh();
  }

  return (
    <div className="space-y-3">
      <label className="block text-sm font-semibold">
        Reviewer
        <select
          value={value.assigned_reviewer ?? ""}
          onChange={(event) => void save({ ...value, assigned_reviewer: event.target.value || null })}
          className="field mt-1 font-normal"
        >
          <option value="">Unassigned</option>
          {reviewers.map((person) => (
            <option key={person.id} value={person.id}>
              {person.full_name || person.email}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-semibold">
        Due date
        <input
          type="date"
          value={value.due_date ?? ""}
          onChange={(event) => void save({ ...value, due_date: event.target.value || null })}
          className="field mt-1 font-normal"
        />
      </label>
      <label className="block text-sm font-semibold">
        Incident date
        <input
          type="date"
          value={value.incident_date ?? ""}
          onChange={(event) => void save({ ...value, incident_date: event.target.value || null })}
          className="field mt-1 font-normal"
        />
      </label>
      <label className="block text-sm font-semibold">
        Playbook
        <select
          value={value.playbook_id ?? ""}
          onChange={(event) => void save({ ...value, playbook_id: event.target.value || null })}
          className="field mt-1 font-normal"
        >
          <option value="">None</option>
          {playbooks.map((playbook) => (
            <option key={playbook.id} value={playbook.id}>
              {playbook.name}
            </option>
          ))}
        </select>
      </label>
      <p role="status" className="min-h-5 text-sm text-muted">
        {status}
      </p>
    </div>
  );
}
