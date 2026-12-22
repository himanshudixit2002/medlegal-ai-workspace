"use client";

import { useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { EventCategory } from "@/lib/ai/schema";
import { formatRecordDate, formatRecordRange, fromDay, toDay } from "@/lib/dates";
import { findGaps, GAP_DAYS, type Gap } from "@/lib/gaps";
import type { Claim } from "@/lib/types";
import { ClaimStatusLabel } from "./badges";
import { CATEGORY_LABELS } from "./claim-content";
import { Icon } from "./icons";
import { SourceExcerpt, SourceLink, useSources } from "./source";

const ZOOM_LEVELS = [1, 2, 4, 8];
const LANE_PX = 44;

interface TimelineEvent {
  claim: Claim;
  category: EventCategory;
  start: number | null;
  end: number | null;
}

/** A zoomable chart of dated events with treatment gaps marked, above the full list. */
export function TimelineView({ claims, incidentDate }: { claims: Claim[]; incidentDate: string | null }) {
  const [hidden, setHidden] = useState<ReadonlySet<EventCategory>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [period, setPeriod] = useState<"all" | "before" | "after">("all");
  const [provider, setProvider] = useState("");

  const events = useMemo<TimelineEvent[]>(
    () =>
      claims
        .filter((claim) => claim.kind === "event" && claim.status !== "rejected")
        .map((claim) => {
          const start = toDay(claim.date_text);
          return { claim, category: claim.data.category ?? "other", start, end: start === null ? null : Math.max(start, toDay(claim.end_date_text) ?? start) };
        })
        .sort((a, b) => sortKey(a.claim).localeCompare(sortKey(b.claim))),
    [claims],
  );
  // Gaps come from every event, so hiding a category never creates one.
  const gaps = useMemo(
    () => findGaps(events.map(({ claim, category }) => ({ category, date: claim.date_text, endDate: claim.end_date_text }))),
    [events],
  );
  const categories = [...new Set(events.map((event) => event.category))];
  const providers = [...new Set(events.flatMap((event) => event.claim.data.provider ?? []))].sort();
  const visible = events.filter(
    ({ category, claim }) =>
      !hidden.has(category) &&
      (!provider || claim.data.provider === provider) &&
      (period === "all" ||
        (incidentDate !== null && /^\d{4}/.test(claim.date_text ?? "") && (claim.date_text! < incidentDate) === (period === "before"))),
  );
  const selected = visible.find((event) => event.claim.id === selectedId);

  if (events.length === 0) return <p className="text-sm text-muted">No events have been extracted yet.</p>;

  return (
    <div className="space-y-6">
      <GapSummary gaps={gaps} />
      <div className="flex flex-wrap items-center gap-2">
        {incidentDate && (
          <div role="group" aria-label="Period" className="flex rounded-md border border-line bg-surface p-0.5">
            {(
              [
                ["all", "All"],
                ["before", "Before incident"],
                ["after", "From incident on"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={period === value}
                onClick={() => setPeriod(value)}
                className="rounded px-3 py-1.5 text-sm font-semibold text-muted aria-pressed:bg-page aria-pressed:text-ink"
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {providers.length > 1 && (
          <select aria-label="Provider" value={provider} onChange={(event) => setProvider(event.target.value)} className="field w-auto">
            <option value="">Any provider</option>
            {providers.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        )}
      </div>
      <div role="group" aria-label="Show event types" className="flex flex-wrap gap-2">
        {categories.map((category) => {
          const shown = !hidden.has(category);
          return (
            <button
              key={category}
              type="button"
              aria-pressed={shown}
              onClick={() => {
                const next = new Set(hidden);
                if (shown) next.add(category);
                else next.delete(category);
                setHidden(next);
              }}
              className="chip"
            >
              {CATEGORY_LABELS[category]}
            </button>
          );
        })}
      </div>

      <TimelineChart events={visible} gaps={gaps} incidentDate={incidentDate} selectedId={selected?.claim.id ?? null} onSelect={setSelectedId} />
      {selected && <EventDetail event={selected} onClose={() => setSelectedId(null)} />}

      {visible.length === 0 ? (
        <p className="card px-5 py-8 text-sm text-muted">No events match these filters.</p>
      ) : (
        <EventList events={visible} gaps={gaps} />
      )}
      <p className="max-w-prose text-sm text-muted">
        Gaps are calculated from the dates above, not judged by AI. A gap can also mean that records are missing. Evaluations
        for the claim don&apos;t count as treatment.
      </p>
    </div>
  );
}

const sortKey = (claim: Claim) => (toDay(claim.date_text) === null && !/^\d{4}/.test(claim.date_text ?? "") ? "9999" : claim.date_text!);

function GapSummary({ gaps }: { gaps: Gap[] }) {
  if (gaps.length === 0) {
    return <p className="text-sm">No gaps of more than {GAP_DAYS} days between recorded treatments.</p>;
  }
  const longest = gaps.reduce((a, b) => (b.days > a.days ? b : a));
  return (
    <p>
      <strong>
        {gaps.length === 1 ? "1 treatment gap" : `${gaps.length} treatment gaps`} of more than {GAP_DAYS} days.
      </strong>{" "}
      {gaps.length > 1 && "The longest is "}
      {longest.days} days, from {formatRecordDate(longest.from)} to {formatRecordDate(longest.to)}.
    </p>
  );
}

/** Month starts, spaced so that labels don't collide at this zoom level. */
function getTicks(min: number, max: number, zoom: number): number[] {
  const months = (max - min) / 30.4 / (6 * zoom);
  const step = [1, 2, 3, 6, 12, 24, 60].find((size) => size >= months) ?? 120;
  const first = new Date(`${fromDay(min).slice(0, 7)}-01T00:00:00Z`);
  const ticks: number[] = [];
  for (let month = first.getUTCMonth() - (first.getUTCMonth() % Math.min(step, 12)); ; month += step) {
    const day = Date.UTC(first.getUTCFullYear(), month, 1) / 86_400_000;
    if (day > max) return ticks;
    if (day >= min) ticks.push(day);
  }
}

function TimelineChart({
  events,
  gaps,
  incidentDate,
  selectedId,
  onSelect,
}: {
  events: TimelineEvent[];
  gaps: Gap[];
  incidentDate: string | null;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const dated = events.filter((event): event is TimelineEvent & { start: number; end: number } => event.start !== null);
  if (dated.length < 2) return null;

  const first = Math.min(...dated.map((event) => event.start));
  const last = Math.max(...dated.map((event) => event.end));
  const pad = Math.max(3, Math.round((last - first) * 0.04));
  const [min, max] = [first - pad, last + pad];
  const percent = (day: number) => `${((day - min) / (max - min)) * 100}%`;
  const width = (from: number, to: number) => `${((to - from) / (max - min)) * 100}%`;
  const incidentDay = toDay(incidentDate);
  const lanes = [...new Set(dated.map((event) => event.category))];

  function changeZoom(direction: 1 | -1) {
    const element = scroller.current;
    const next = ZOOM_LEVELS[ZOOM_LEVELS.indexOf(zoom) + direction];
    if (!next || !element) return;
    const center = (element.scrollLeft + element.clientWidth / 2) / element.scrollWidth;
    flushSync(() => setZoom(next));
    element.scrollLeft = center * element.scrollWidth - element.clientWidth / 2;
  }

  return (
    <section aria-label="Timeline chart" className="card">
      <div className="flex items-center justify-end gap-1 border-b border-line px-2 py-1">
        <span className="mr-auto pl-2 text-sm text-muted">Select an event to see its source{incidentDate && ". The dashed line is the incident."}</span>
        <button type="button" className="icon-btn" aria-label="Zoom out" disabled={zoom === ZOOM_LEVELS[0]} onClick={() => changeZoom(-1)}>
          <Icon name="minus" />
        </button>
        <button type="button" className="icon-btn" aria-label="Zoom in" disabled={zoom === ZOOM_LEVELS.at(-1)} onClick={() => changeZoom(1)}>
          <Icon name="plus" />
        </button>
      </div>
      <div className="flex">
        <ul className="w-22 shrink-0 border-r border-line pt-7 text-xs font-semibold sm:w-28 sm:text-sm" aria-hidden>
          {lanes.map((lane) => (
            <li key={lane} className="flex items-center px-3" style={{ height: LANE_PX }}>
              {CATEGORY_LABELS[lane]}
            </li>
          ))}
        </ul>
        <div ref={scroller} className="min-w-0 flex-1 overflow-x-auto">
          <div className="relative pt-7 pb-10" style={{ width: `${zoom * 100}%` }}>
            {gaps.map((gap) => {
              const [from, to] = [toDay(gap.from)!, toDay(gap.to)!];
              return (
                <div key={gap.from} className="absolute inset-y-0 bg-amber-100/70" style={{ left: percent(from), width: width(from, to) }}>
                  <span className="absolute top-1 left-1/2 -translate-x-1/2 text-xs font-semibold whitespace-nowrap text-amber-900">
                    {gap.days} days
                  </span>
                </div>
              );
            })}
            {getTicks(min, max, zoom).map((tick, i) => (
              <div key={tick} className="absolute top-7 bottom-0 border-l border-line/70" style={{ left: percent(tick) }}>
                <TickLabel day={tick} showYear={i === 0 || fromDay(tick).slice(5, 7) === "01"} />
              </div>
            ))}
            {incidentDay !== null && incidentDay >= min && incidentDay <= max && (
              <div
                className="absolute top-7 bottom-0 border-l-[1.5px] border-dashed border-ink"
                style={{ left: percent(incidentDay) }}
                title={`Incident, ${formatRecordDate(incidentDate)}`}
              />
            )}
            {lanes.map((lane) => (
              <div key={lane} className="relative" style={{ height: LANE_PX }}>
                {dated
                  .filter((event) => event.category === lane)
                  .map(({ claim, start, end }) => {
                    const active = claim.id === selectedId;
                    return (
                      <button
                        key={claim.id}
                        type="button"
                        aria-pressed={active}
                        aria-label={`${formatRecordRange(claim.date_text, claim.end_date_text)}: ${claim.text}`}
                        title={`${formatRecordRange(claim.date_text, claim.end_date_text)}\n${claim.text}`}
                        onClick={() => onSelect(active ? null : claim.id)}
                        // The padding makes the target bigger than the mark.
                        className="group absolute top-1/2 -ml-3.5 h-10 min-w-7 -translate-y-1/2 px-2"
                        style={{ left: percent(start), width: end > start ? `calc(${width(start, end)} + 1.75rem)` : undefined }}
                      >
                        <span
                          className={`block h-3 rounded-full ring-2 group-hover:bg-petrol-dark ${active ? "bg-ink ring-marker" : "bg-petrol ring-surface"}`}
                        />
                      </button>
                    );
                  })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Month above year, so that labels stay narrow enough for a phone. */
function TickLabel({ day, showYear }: { day: number; showYear: boolean }) {
  const [month, year] = formatRecordDate(fromDay(day).slice(0, 7)).split(" ");
  return (
    <span className="absolute bottom-1 flex h-8 flex-col pl-1 text-xs leading-4 text-muted">
      {month}
      {showYear && <span>{year}</span>}
    </span>
  );
}

function EventDetail({ event: { claim }, onClose }: { event: TimelineEvent; onClose: () => void }) {
  const { documents } = useSources();
  return (
    <div className="card space-y-3 border-l-4 border-l-marker p-4" role="status">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{formatRecordRange(claim.date_text, claim.end_date_text)}</p>
          <p className="font-semibold">{claim.text}</p>
        </div>
        <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
          <Icon name="cross" />
        </button>
      </div>
      {claim.sources.map((source, i) => (
        <div key={i}>
          <SourceExcerpt source={source} documents={documents} />
          {source.found && (
            <div className="mt-1.5">
              <SourceLink source={source} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function EventList({ events, gaps }: { events: TimelineEvent[]; gaps: Gap[] }) {
  const shownGaps = new Set<Gap>();
  return (
    <ol className="card divide-y divide-line">
      {events.map(({ claim, start }) => {
        const gap = gaps.find((item) => start !== null && start >= toDay(item.to)! && !shownGaps.has(item));
        if (gap) shownGaps.add(gap);
        const source = claim.sources[0];
        return (
          <li key={claim.id}>
            {gap && (
              <p className="border-b border-line bg-amber-50 px-5 py-2 text-sm font-semibold text-amber-900">
                {gap.days} days with no recorded treatment
              </p>
            )}
            <div className="grid gap-x-5 gap-y-1 px-5 py-3 text-sm sm:grid-cols-[11rem_1fr_auto]">
              <div>
                <span className="font-semibold tabular-nums">{formatRecordRange(claim.date_text, claim.end_date_text)}</span>
                {claim.data.category && <span className="ml-2 text-muted sm:ml-0 sm:block">{CATEGORY_LABELS[claim.data.category]}</span>}
                {claim.data.provider && <span className="block text-muted">{claim.data.provider}</span>}
              </div>
              <div>
                <p>{claim.text}</p>
                {source?.found ? <SourceLink source={source} /> : <span className="text-xs font-semibold text-amber-800">Quote not found in the records</span>}
              </div>
              <ClaimStatusLabel status={claim.status} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
