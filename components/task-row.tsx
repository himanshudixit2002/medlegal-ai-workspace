"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatRecordDate } from "@/lib/dates";
import { request } from "@/lib/request";
import type { TaskRow as Task } from "@/lib/types";

/** One task with a checkbox. The tick shows at once and is undone if saving fails. */
export function TaskRow({ task, assignee, today, caseLabel }: { task: Task; assignee: string | null; today: string; caseLabel?: string }) {
  const router = useRouter();
  const [done, setDone] = useState(task.status === "done");
  const [error, setError] = useState<string | null>(null);
  const late = !done && task.due_date !== null && task.due_date < today;

  async function toggle(next: boolean) {
    setDone(next);
    setError(null);
    const result = await request(`/api/tasks/${task.id}`, { method: "PATCH", body: { status: next ? "done" : "open" } });
    if (result.ok) return router.refresh();
    setDone(!next);
    setError(result.error);
  }

  return (
    <li className="flex items-start gap-3 px-5 py-3 text-sm">
      <input type="checkbox" aria-label={`Finished: ${task.title}`} checked={done} onChange={(event) => void toggle(event.target.checked)} className="mt-0.5 size-5 accent-petrol" />
      <div className="min-w-0 flex-1">
        <p className={done ? "text-muted line-through" : "font-semibold"}>{task.title}</p>
        <p className="flex flex-wrap gap-x-3 text-muted">
          {task.kind === "deadline" && <span className="font-semibold text-ink">Deadline</span>}
          {task.due_date && (
            <span className={late ? "font-semibold text-red-700" : ""}>
              {late ? "Overdue, " : "Due "}
              {formatRecordDate(task.due_date)}
            </span>
          )}
          {assignee && <span>{assignee}</span>}
          {caseLabel && (
            <Link href={`/cases/${task.case_id}/follow-up`} className="link">
              {caseLabel}
            </Link>
          )}
        </p>
        {error && <p className="font-semibold text-red-700">{error}</p>}
      </div>
    </li>
  );
}
