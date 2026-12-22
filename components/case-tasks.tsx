"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { request } from "@/lib/request";
import { suggestTasks, type Suggestion } from "@/lib/suggestions";
import type { Claim, Person, TaskRow as Task } from "@/lib/types";
import { Notice } from "./notice";
import { TaskRow } from "./task-row";

export function CaseTasks({ caseId, claims, tasks, people, today }: { caseId: string; claims: Claim[]; tasks: Task[]; people: Person[]; today: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const suggestions = suggestTasks(claims, tasks);
  const shown = tasks
    .filter((task) => task.status !== "dismissed")
    .sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
  const nameOf = (id: string | null) => {
    const person = people.find((item) => item.id === id);
    return person ? person.full_name || person.email : null;
  };

  async function add(body: unknown): Promise<boolean> {
    setBusy(true);
    setError(null);
    const result = await request(`/api/cases/${caseId}/tasks`, { method: "POST", body });
    setBusy(false);
    if (result.ok) router.refresh();
    else setError(result.error);
    return result.ok;
  }
  const accept = (item: Suggestion, dismissed: boolean) =>
    add({ kind: "task", title: item.title.slice(0, 300), due_date: null, assignee_id: null, source_key: item.source_key, dismissed });

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Tasks</h2>
        <button type="button" aria-expanded={adding} onClick={() => setAdding(!adding)} className="btn btn-primary">
          Add task
        </button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}

      {adding && (
        <form
          className="card grid gap-3 p-4 text-sm sm:grid-cols-[1fr_9rem_10rem_11rem_auto] sm:items-end"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const added = await add({
              kind: form.get("kind"),
              title: form.get("title"),
              due_date: form.get("due_date") || null,
              assignee_id: form.get("assignee_id") || null,
            });
            if (added) setAdding(false);
          }}
        >
          <label className="font-semibold">
            Task
            <input name="title" required maxLength={300} autoFocus className="field mt-1 font-normal" />
          </label>
          <label className="font-semibold">
            Type
            <select name="kind" className="field mt-1 font-normal">
              <option value="task">Task</option>
              <option value="deadline">Deadline</option>
            </select>
          </label>
          <label className="font-semibold">
            Due
            <input type="date" name="due_date" className="field mt-1 font-normal" />
          </label>
          <label className="font-semibold">
            For
            <select name="assignee_id" className="field mt-1 font-normal">
              <option value="">Anyone</option>
              {people.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.full_name || person.email}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={busy} className="btn btn-primary">
            Add
          </button>
        </form>
      )}

      {shown.length > 0 ? (
        <ul className="card divide-y divide-line">
          {shown.map((task) => (
            <TaskRow key={`${task.id}-${task.status}`} task={task} today={today} assignee={nameOf(task.assignee_id)} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">No tasks yet.</p>
      )}

      {suggestions.length > 0 && (
        <div className="card">
          <h3 className="border-b border-line px-5 py-3 font-bold">Suggested from the records</h3>
          <ul className="divide-y divide-line text-sm">
            {suggestions.map((item) => (
              <li key={item.source_key} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0 flex-[1_1_18rem]">
                  <p className="font-semibold">{item.title}</p>
                  <p className="text-muted">{item.reason}</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" disabled={busy} onClick={() => void accept(item, true)} className="btn btn-secondary px-3 py-1.5">
                    Dismiss
                  </button>
                  <button type="button" disabled={busy} onClick={() => void accept(item, false)} className="btn btn-primary px-3 py-1.5">
                    Add task
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
