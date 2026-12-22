"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { request } from "@/lib/request";
import type { CaseOverview, Role } from "@/lib/types";
import { Icon } from "./icons";

export type PaletteCase = Pick<CaseOverview, "id" | "case_code" | "claimant_alias" | "specialty" | "has_output">;

interface RecordHit {
  case_id: string;
  case_code: string;
  claimant_alias: string;
  document_id: string;
  title: string;
  page: number;
  excerpt: string;
}

interface Item {
  key: string;
  href: string;
  title: string;
  detail?: React.ReactNode;
}

const SEARCH_DELAY_MS = 250;

/** Jumps to any page or case, and searches the text of every record. Opens with Ctrl+K or Cmd+K. */
export function CommandPalette({ cases, role }: { cases: PaletteCase[]; role: Role }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const [found, setFound] = useState<{ query: string; hits: RecordHit[]; error: string | null } | null>(null);
  const trimmed = query.trim();
  const searching = trimmed.length >= 3 && found?.query !== trimmed;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!dialog.current?.open) dialog.current?.showModal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (trimmed.length < 3) return;
    let current = true;
    const timer = setTimeout(async () => {
      const result = await request<RecordHit[]>(`/api/search?q=${encodeURIComponent(trimmed)}`, { method: "GET" });
      if (current) setFound({ query: trimmed, hits: result.ok ? result.data : [], error: result.ok ? null : result.error });
    }, SEARCH_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [trimmed]);

  const words = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (text: string) => words.every((word) => text.toLowerCase().includes(word));
  const pages: Item[] = [
    { key: "home", href: "/home", title: "Home" },
    { key: "cases", href: "/cases", title: "Cases" },
    ...(role === "staff" ? [{ key: "new", href: "/cases/new", title: "New case" }] : []),
    { key: "tasks", href: "/tasks", title: "Tasks and calendar" },
    { key: "insights", href: "/insights", title: "Insights" },
    { key: "runs", href: "/audit-logs", title: "AI runs" },
    { key: "playbooks", href: "/playbooks", title: "Playbooks" },
    { key: "notifications", href: "/notifications", title: "Notifications" },
  ].filter((item) => matches(item.title));
  const caseItems: Item[] = cases
    .filter((kase) => matches(`${kase.case_code} ${kase.claimant_alias} ${kase.has_output ? kase.specialty : ""}`))
    .slice(0, 6)
    .map((kase) => ({ key: kase.id, href: `/cases/${kase.id}`, title: kase.claimant_alias, detail: `${kase.case_code}${kase.has_output ? `, ${kase.specialty}` : ""}` }));
  const recordItems: Item[] = (trimmed.length >= 3 && found?.query === trimmed ? found.hits : []).map((hit) => ({
    key: `${hit.document_id}-${hit.page}`,
    href: `/cases/${hit.case_id}/records?document=${hit.document_id}&page=${hit.page}`,
    title: `${hit.claimant_alias}: ${hit.title}, page ${hit.page}`,
    detail: <Excerpt text={hit.excerpt} />,
  }));
  const groups = [
    { title: "Cases", items: caseItems },
    { title: "In the records", items: recordItems },
    { title: "Pages", items: pages },
  ].filter((group) => group.items.length > 0);
  const items = groups.flatMap((group) => group.items);
  const active = Math.min(selected, Math.max(0, items.length - 1));

  const go = (item: Item | undefined) => {
    if (!item) return;
    dialog.current?.close();
    router.push(item.href);
  };
  const move = (by: number) => {
    const next = (active + by + items.length) % Math.max(1, items.length);
    setSelected(next);
    list.current?.querySelectorAll("[role=option]")[next]?.scrollIntoView({ block: "nearest" });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="flex items-center gap-2 rounded-md border border-line px-2.5 py-1.5 text-sm text-muted hover:border-petrol"
      >
        <Icon name="search" className="size-4" />
        <span className="max-lg:sr-only">
          Search<span className="sr-only"> cases and records</span>
        </span>
        <kbd className="rounded border border-line px-1 text-xs max-lg:hidden">⌘K</kbd>
      </button>
      <dialog
        ref={dialog}
        aria-label="Search"
        onClose={() => {
          setQuery("");
          setSelected(0);
        }}
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
        className="mx-auto mt-[10vh] max-h-[75vh] w-[min(40rem,calc(100vw-1.5rem))] rounded-xl bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/40"
      >
        <div className="flex max-h-[75vh] flex-col">
          <div className="flex items-center gap-3 border-b border-line px-4">
            <Icon name="search" className="size-5 text-muted" />
            <input
              autoFocus
              role="combobox"
              aria-expanded
              aria-controls="palette-results"
              aria-activedescendant={items[active] ? `palette-${active}` : undefined}
              aria-label="Search cases and records"
              placeholder="Search cases, records, and pages"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSelected(0);
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown") move(1);
                else if (event.key === "ArrowUp") move(-1);
                else if (event.key === "Enter") go(items[active]);
                else return;
                event.preventDefault();
              }}
              className="min-w-0 flex-1 bg-transparent py-3.5 outline-none"
            />
          </div>
          <ul ref={list} id="palette-results" role="listbox" aria-label="Results" className="overflow-y-auto p-2">
            {groups.map((group) => (
              <li key={group.title} role="presentation">
                <p className="px-3 pt-2 pb-1 text-xs font-semibold text-muted">{group.title}</p>
                <ul role="group" aria-label={group.title}>
                  {group.items.map((item) => {
                    const index = items.indexOf(item);
                    return (
                      <li
                        key={item.key}
                        id={`palette-${index}`}
                        role="option"
                        aria-selected={index === active}
                        onPointerMove={() => setSelected(index)}
                        onClick={() => go(item)}
                        className="cursor-pointer rounded-md px-3 py-2 text-sm aria-selected:bg-petrol/10"
                      >
                        <span className="block font-semibold">{item.title}</span>
                        {item.detail && <span className="block text-muted">{item.detail}</span>}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
            {items.length === 0 && !searching && <li className="px-3 py-6 text-sm text-muted">Nothing matches &ldquo;{trimmed}&rdquo;.</li>}
          </ul>
          <p role="status" className="border-t border-line px-4 py-2 text-xs text-muted">
            {searching ? "Searching the records…" : (found?.query === trimmed && found.error) || "Type 3 or more letters to search inside records."}
          </p>
        </div>
      </dialog>
    </>
  );
}

/** search_records() marks matches as [[like this]]. */
function Excerpt({ text }: { text: string }) {
  return (
    <span className="line-clamp-2 font-record text-xs">
      {text.split(/(\[\[.*?\]\])/).map((part, i) =>
        part.startsWith("[[") ? (
          <mark key={i} className="bg-marker text-ink-fixed">
            {part.slice(2, -2)}
          </mark>
        ) : (
          part
        ),
      )}
    </span>
  );
}
