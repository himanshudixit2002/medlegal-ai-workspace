"use client";

import { useMemo, useState } from "react";
import type { CaseExtraction } from "@/lib/ai/schema";
import { findQuote, type TextRange } from "@/lib/find-quote";
import { formatConfidence } from "@/lib/format";
import type { CaseRow, Role } from "@/lib/types";
import { SummaryPanel } from "./summary-panel";

/** Split view: source notes on the left, structured output on the right. */
export function CaseReview({ kase, role }: { kase: CaseRow; role: Role }) {
  const [highlight, setHighlight] = useState<TextRange | null>(null);
  const output = kase.structured_output;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <section aria-labelledby="notes-heading" className="lg:sticky lg:top-20">
        <h2 id="notes-heading" className="mb-2 font-bold">
          Raw notes
        </h2>
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="notes-heading"
          className="max-h-[60vh] overflow-y-auto rounded-lg border border-line bg-white p-5 font-record text-sm leading-relaxed wrap-break-word whitespace-pre-wrap lg:max-h-[calc(100vh-9rem)]"
        >
          <HighlightedNotes notes={kase.raw_notes} range={highlight} />
        </div>
      </section>

      <div className="space-y-6">
        {output ? (
          <>
            <Timeline items={output.timeline} notes={kase.raw_notes} highlight={highlight} onSelect={setHighlight} />
            <ListSection title="Key findings" items={output.key_findings} empty="No key findings were extracted." />
            <ListSection
              title="Missing records"
              items={output.missing_records}
              empty="The notes don't refer to any missing records."
            />
            <SummaryPanel kase={kase} summary={output.draft_summary} role={role} />
            <p className="text-sm text-muted">AI confidence: {formatConfidence(output.confidence_score)}</p>
          </>
        ) : (
          <section>
            <h2 className="mb-2 font-bold">Structured output</h2>
            <div className="rounded-lg border border-dashed border-line px-5 py-10 text-sm text-muted">
              {role === "staff"
                ? "Nothing here yet. Run the analysis to extract a timeline, key findings, missing records, and a draft summary."
                : "Nothing to review yet. A staff member needs to run the analysis first."}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function HighlightedNotes({ notes, range }: { notes: string; range: TextRange | null }) {
  if (!range) return notes;
  return (
    <>
      {notes.slice(0, range.start)}
      <mark
        key={range.start}
        ref={(node) => node?.scrollIntoView({ block: "nearest" })}
        className="bg-marker text-ink"
      >
        {notes.slice(range.start, range.end)}
      </mark>
      {notes.slice(range.end)}
    </>
  );
}

function Timeline({
  items,
  notes,
  highlight,
  onSelect,
}: {
  items: CaseExtraction["timeline"];
  notes: string;
  highlight: TextRange | null;
  onSelect: (range: TextRange | null) => void;
}) {
  const entries = useMemo(
    () => items.map((item) => ({ ...item, range: findQuote(notes, item.source_note) })),
    [items, notes],
  );

  return (
    <section>
      <h2 className="mb-2 font-bold">Timeline</h2>
      {entries.length === 0 ? (
        <p className="text-sm text-muted">No dated events were extracted.</p>
      ) : (
        <ol className="divide-y divide-line rounded-lg border border-line bg-white">
          {entries.map(({ date, event, source_note, range }, index) => {
            const active = range !== null && range.start === highlight?.start && range.end === highlight.end;
            return (
              <li key={index} className="grid gap-x-4 gap-y-1 px-5 py-3 text-sm sm:grid-cols-[6.5rem_1fr]">
                <span className="font-semibold tabular-nums">{date}</span>
                <div>
                  <p>{event}</p>
                  {range ? (
                    <button
                      type="button"
                      aria-pressed={active}
                      title="Show this passage in the notes"
                      onClick={() => onSelect(active ? null : range)}
                      className="mt-1 text-left font-record text-xs text-muted underline decoration-marker decoration-2 underline-offset-4 hover:text-ink aria-pressed:bg-marker aria-pressed:text-ink"
                    >
                      {source_note}
                    </button>
                  ) : (
                    <p className="mt-1 text-xs text-muted">
                      {source_note && <span className="font-record">{source_note} </span>}
                      <span className="font-semibold text-amber-800">Not found word for word in the notes</span>
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function ListSection({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <section>
      <h2 className="mb-2 font-bold">{title}</h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <ul className="list-disc space-y-1.5 pl-5 text-sm marker:text-petrol">
          {items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
