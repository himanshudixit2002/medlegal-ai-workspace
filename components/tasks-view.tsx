"use client";

import Link from "next/link";
import { useState } from "react";
import type { AgendaTask } from "@/lib/agenda";
import { monthGrid, shiftMonth, type CalendarItem } from "@/lib/calendar";
import { formatRecordDate } from "@/lib/dates";
import { Icon } from "./icons";
import { TaskRow } from "./task-row";

export function TasksView({
  tasks,
  agenda,
  names,
  profileId,
  today,
}: {
  tasks: AgendaTask[];
  agenda: CalendarItem[];
  names: Record<string, string>;
  profileId: string;
  today: string;
}) {
  const [view, setView] = useState<"list" | "calendar">("list");
  const [mine, setMine] = useState(false);
  const shown = mine ? tasks.filter((task) => task.assignee_id === profileId) : tasks;
  const groups = [
    { title: "Overdue", tasks: shown.filter((task) => task.due_date !== null && task.due_date < today) },
    { title: "Coming up", tasks: shown.filter((task) => task.due_date !== null && task.due_date >= today) },
    { title: "No date", tasks: shown.filter((task) => task.due_date === null) },
  ].filter((group) => group.tasks.length > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Tasks</h1>
        <div className="flex flex-wrap items-center gap-2">
          {view === "list" && (
            <button type="button" aria-pressed={mine} onClick={() => setMine(!mine)} className="chip">
              Assigned to me
            </button>
          )}
          <a href="/api/calendar" className="btn btn-secondary">
            Add to my calendar
          </a>
          <div role="group" aria-label="View" className="flex rounded-md border border-line bg-surface p-0.5">
            {(["list", "calendar"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                onClick={() => setView(value)}
                className="rounded px-3 py-1.5 text-sm font-semibold text-muted capitalize aria-pressed:bg-page aria-pressed:text-ink"
              >
                {value}
              </button>
            ))}
          </div>
        </div>
      </div>

      {view === "calendar" ? (
        <Calendar agenda={agenda} today={today} />
      ) : groups.length === 0 ? (
        <div className="card px-6 py-12">
          <p className="font-semibold">Nothing to do</p>
          <p className="mt-1 text-sm text-muted">Add tasks from the Follow-up tab of a case. The app suggests some for you.</p>
        </div>
      ) : (
        groups.map((group) => (
          <section key={group.title}>
            <h2 className="mb-2 font-bold">
              {group.title} <span className="font-normal text-muted tabular-nums">{group.tasks.length}</span>
            </h2>
            <ul className="card divide-y divide-line">
              {group.tasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  today={today}
                  assignee={task.assignee_id ? (names[task.assignee_id] ?? null) : null}
                  caseLabel={task.case ? `${task.case.claimant_alias}, ${task.case.case_code}` : "Open case"}
                />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

const KIND_STYLES: Record<CalendarItem["kind"], { label: string; className: string }> = {
  deadline: { label: "Deadline", className: "bg-red-100 text-red-900" },
  case: { label: "Case due", className: "bg-sky-100 text-sky-900" },
  task: { label: "Task", className: "bg-petrol/15 text-petrol" },
  request: { label: "Record follow-up", className: "bg-amber-100 text-amber-950" },
};

const monthName = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

function Calendar({ agenda, today }: { agenda: CalendarItem[]; today: string }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [year, monthNumber] = month.split("-").map(Number) as [number, number];
  const inMonth = agenda.filter((item) => item.date.startsWith(month));

  return (
    <section className="card">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>
          <Icon name="chevronLeft" />
        </button>
        <h2 className="font-bold" aria-live="polite">
          {monthName.format(new Date(`${month}-01T00:00:00Z`))}
        </h2>
        <button type="button" className="icon-btn" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}>
          <Icon name="chevronRight" />
        </button>
      </div>

      {/* Phones: a plain agenda, because a month grid is too small to read */}
      <ul className="divide-y divide-line md:hidden">
        {inMonth.map((item) => (
          <li key={item.id}>
            <Link href={`/cases/${item.caseId}`} className="block px-4 py-3 text-sm">
              <span className="text-muted">{formatRecordDate(item.date)}</span>
              <span className={`block font-semibold ${item.done ? "text-muted line-through" : ""}`}>{item.title}</span>
              <span className={`mt-1 inline-block rounded px-1.5 py-0.5 text-xs font-semibold ${KIND_STYLES[item.kind].className}`}>{KIND_STYLES[item.kind].label}</span>
            </Link>
          </li>
        ))}
        {inMonth.length === 0 && <li className="px-4 py-8 text-sm text-muted">Nothing is due this month.</li>}
      </ul>

      <table className="w-full table-fixed text-sm max-md:hidden">
        <thead>
          <tr className="border-b border-line text-muted">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <th key={day} scope="col" className="py-2 font-semibold">
                {day}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(year, monthNumber).map((week) => (
            <tr key={week[0]} className="divide-x divide-line border-b border-line last:border-b-0">
              {week.map((date) => (
                <td key={date} className={`h-28 p-1.5 align-top ${date.startsWith(month) ? "" : "bg-page/60 text-muted"}`}>
                  <span className={`inline-flex size-6 items-center justify-center rounded-full tabular-nums ${date === today ? "bg-petrol font-bold text-on-petrol" : ""}`}>
                    {Number(date.slice(8))}
                  </span>
                  <ul className="mt-1 space-y-1">
                    {agenda
                      .filter((item) => item.date === date)
                      .map((item) => (
                        <li key={item.id}>
                          <Link
                            href={`/cases/${item.caseId}`}
                            title={`${KIND_STYLES[item.kind].label}: ${item.title} (${item.caseCode})`}
                            className={`block truncate rounded px-1.5 py-0.5 text-xs font-semibold hover:brightness-95 ${KIND_STYLES[item.kind].className} ${item.done ? "line-through opacity-60" : ""}`}
                          >
                            {item.title}
                          </Link>
                        </li>
                      ))}
                  </ul>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="flex flex-wrap gap-2 border-t border-line px-4 py-3 text-xs max-md:hidden">
        {Object.values(KIND_STYLES).map(({ label, className }) => (
          <li key={label} className={`rounded px-1.5 py-0.5 font-semibold ${className}`}>
            {label}
          </li>
        ))}
      </ul>
    </section>
  );
}
