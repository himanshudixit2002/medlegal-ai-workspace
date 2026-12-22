"use client";

import { createContext, use, useMemo, useRef, useState } from "react";
import { findQuote, type ClaimSource } from "@/lib/find-quote";
import type { CaseDocument } from "@/lib/types";
import { Icon } from "./icons";
import { sourceLabel } from "./source-label";

export type SourceTarget = Pick<ClaimSource, "document_id" | "page" | "quote">;

// Less before than after, so the quote itself is near the top on a phone.
const CONTEXT_BEFORE = 60;
const CONTEXT_AFTER = 120;

/** The quote with a little of the text around it. */
export function SourceExcerpt({ source, documents }: { source: ClaimSource; documents: CaseDocument[] }) {
  const document = documents.find((item) => item.id === source.document_id);
  const text = document?.pages[source.page - 1];
  const range = source.found && text ? findQuote(text, source.quote) : null;

  if (!range || !text) {
    return (
      <blockquote className="border-l-4 border-amber-400 bg-amber-50 px-3 py-2 text-sm">
        <span className="flex items-center gap-1.5 font-semibold text-amber-900">
          <Icon name="flag" className="size-4" />
          Not found in the records
        </span>
        <span className="mt-1 block font-record text-ink">{source.quote || "No quote was given."}</span>
      </blockquote>
    );
  }

  // Cut the context at spaces so that no word is split.
  const from = range.start > CONTEXT_BEFORE ? text.indexOf(" ", range.start - CONTEXT_BEFORE) + 1 : 0;
  const to = text.length > range.end + CONTEXT_AFTER ? text.lastIndexOf(" ", range.end + CONTEXT_AFTER) : text.length;
  const withoutBlankLines = (value: string) => value.replace(/\n\s*\n/g, "\n");
  return (
    <blockquote className="border-l-4 border-line pl-3 font-record text-sm leading-relaxed wrap-break-word whitespace-pre-line text-muted">
      {from > 0 && "… "}
      {withoutBlankLines(text.slice(Math.min(from, range.start), range.start))}
      <mark className="bg-marker text-ink-fixed">{text.slice(range.start, range.end)}</mark>
      {withoutBlankLines(text.slice(range.end, Math.max(to, range.end)))}
      {to < text.length && " …"}
    </blockquote>
  );
}

/** One page of a document with paging and the quote highlighted. */
export function DocumentPage({
  documents,
  target,
  onChange,
  onSelectText,
  className = "",
}: {
  documents: CaseDocument[];
  target: SourceTarget;
  onChange: (target: SourceTarget) => void;
  /** Called with the exact text someone selects on the page, or null when they clear it. */
  onSelectText?: (selection: SourceTarget | null) => void;
  className?: string;
}) {
  const document = documents.find((item) => item.id === target.document_id) ?? documents[0];
  if (!document) return <p className="p-5 text-sm text-muted">This case has no documents.</p>;

  const page = Math.min(Math.max(target.page, 1), document.pages.length);
  const text = document.pages[page - 1] ?? "";
  const range = target.quote ? findQuote(text, target.quote) : null;
  const goTo = (document_id: string, nextPage: number) => onChange({ document_id, page: nextPage, quote: target.quote });

  return (
    <div className={`flex min-h-0 flex-col ${className}`}>
      <div className="flex items-center gap-2 border-b border-line p-2">
        <select
          aria-label="Document"
          value={document.id}
          onChange={(event) => goTo(event.target.value, 1)}
          className="min-w-0 flex-1 truncate rounded-md bg-transparent px-2 py-1.5 text-sm font-semibold hover:bg-page"
        >
          {documents.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </select>
        {document.pages.length > 1 && (
          <div className="flex items-center gap-1 text-sm whitespace-nowrap text-muted">
            <button type="button" className="icon-btn" aria-label="Previous page" disabled={page === 1} onClick={() => goTo(document.id, page - 1)}>
              <Icon name="chevronLeft" />
            </button>
            <span className="tabular-nums">
              {page} of {document.pages.length}
            </span>
            <button type="button" className="icon-btn" aria-label="Next page" disabled={page === document.pages.length} onClick={() => goTo(document.id, page + 1)}>
              <Icon name="chevronRight" />
            </button>
          </div>
        )}
      </div>
      <div
        key={`${document.id}-${page}`}
        tabIndex={0}
        role="region"
        aria-label={`${document.title}, page ${page}`}
        onPointerUp={(event) => {
          if (!onSelectText) return;
          const panel = event.currentTarget;
          // Waits for the browser to update the selection.
          setTimeout(() => {
            const selection = window.getSelection();
            const inside = selection && !selection.isCollapsed && panel.contains(selection.anchorNode) && panel.contains(selection.focusNode);
            const match = inside ? findQuote(text, selection.toString()) : null;
            onSelectText(match && { document_id: document.id, page, quote: text.slice(match.start, match.end) });
          });
        }}
        className="min-h-0 flex-1 overflow-y-auto p-5 font-record text-sm leading-relaxed wrap-break-word whitespace-pre-wrap"
      >
        {document.excluded_pages.includes(page) && (
          <p className="mb-4 rounded-md bg-amber-50 px-3 py-2 font-sans text-sm font-semibold text-amber-900">This page is left out of the analysis.</p>
        )}
        {!text && <span className="text-muted">This page has no readable text.</span>}
        {range ? (
          <>
            {text.slice(0, range.start)}
            <mark
              key={`${range.start}-${range.end}`}
              ref={(node) => {
                // Scrolls only this panel; scrollIntoView would also move the page.
                const panel = node?.closest<HTMLElement>("[role=region]");
                if (node && panel) panel.scrollTop = node.offsetTop - panel.offsetTop - panel.clientHeight / 3;
              }}
              className="bg-marker text-ink-fixed"
            >
              {text.slice(range.start, range.end)}
            </mark>
            {text.slice(range.end)}
          </>
        ) : (
          text
        )}
      </div>
    </div>
  );
}

interface SourceContextValue {
  documents: CaseDocument[];
  open: (target: SourceTarget) => void;
}

const SourceContext = createContext<SourceContextValue | null>(null);

export function useSources(): SourceContextValue {
  const value = use(SourceContext);
  if (!value) throw new Error("useSources must be used inside SourceProvider");
  return value;
}

/** Lets anything on a case page open a source: a side drawer on desktop, a sheet on phones. */
export function SourceProvider({ documents, children }: { documents: CaseDocument[]; children: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState<SourceTarget | null>(null);
  const value = useMemo(
    () => ({
      documents,
      open: (next: SourceTarget) => {
        setTarget(next);
        dialog.current?.showModal();
      },
    }),
    [documents],
  );

  return (
    <SourceContext value={value}>
      {children}
      <dialog
        ref={dialog}
        aria-label="Source document"
        onClose={() => setTarget(null)}
        // A click on the dialog itself, not its content, is a click on the backdrop.
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
        className="source-dialog"
      >
        {target && (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between px-4 pt-3">
              <h2 className="font-bold">Source</h2>
              <button type="button" className="icon-btn" aria-label="Close source" onClick={() => dialog.current?.close()}>
                <Icon name="cross" />
              </button>
            </div>
            <DocumentPage documents={documents} target={target} onChange={setTarget} className="flex-1" />
          </div>
        )}
      </dialog>
    </SourceContext>
  );
}

/** A small button that opens the source it names. */
export function SourceLink({ source, children }: { source: SourceTarget; children?: React.ReactNode }) {
  const { documents, open } = useSources();
  return (
    <button
      type="button"
      onClick={() => open(source)}
      className="text-left text-xs text-muted underline decoration-marker decoration-2 underline-offset-4 hover:text-ink"
    >
      {children ?? sourceLabel(source, documents)}
    </button>
  );
}
