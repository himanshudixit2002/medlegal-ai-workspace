"use client";

import { useEffect, useRef, useState } from "react";
import { isRecordDate } from "@/lib/dates";
import type { CaseDocument, Claim, ClaimStatus } from "@/lib/types";
import { ClaimStatusLabel, CLAIM_STATUS } from "./badges";
import { claimContext, KIND_LABELS, KINDS, OriginalClaim } from "./claim-content";
import { Icon, type IconName } from "./icons";
import { Notice } from "./notice";
import { DocumentPage, SourceExcerpt, type SourceTarget } from "./source";
import { sourceLabel } from "./source-label";

export interface ClaimCheck {
  status: ClaimStatus;
  note?: string | null;
  text?: string;
  date_text?: string | null;
  end_date_text?: string | null;
  billed?: number;
  paid?: number;
}

export type CheckClaim = (
  claim: Claim,
  check: ClaimCheck,
) => Promise<{ ok: true; data: Claim } | { ok: false; error: string }>;

type Form = "correct" | "verify_with_note" | null;

const SWIPE_DISTANCE = 90;

/**
 * Claim-by-claim review. On desktop, a list beside the source page with keyboard
 * shortcuts; on phones, one card at a time that can be swiped.
 */
export function ReviewWorkspace({
  initialClaims,
  documents,
  lockedReason,
  onCheck,
  renderFooter,
}: {
  initialClaims: Claim[];
  documents: CaseDocument[];
  /** Why claims can't be checked, or null if they can. */
  lockedReason: string | null;
  onCheck: CheckClaim;
  renderFooter?: (claims: Claim[]) => React.ReactNode;
}) {
  const [claims, setClaims] = useState(initialClaims);
  const [index, setIndex] = useState(() => Math.max(0, initialClaims.findIndex((claim) => claim.status === "unreviewed")));
  const [form, setForm] = useState<Form>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set when the user pages through the source by hand; cleared when they move on.
  const [browsed, setBrowsed] = useState<SourceTarget | null>(null);

  const claim = claims[index];
  const checked = claims.filter((item) => item.status !== "unreviewed").length;
  const canCheck = lockedReason === null && !saving;

  const goTo = (next: number) => {
    if (next < 0 || next >= claims.length) return;
    setIndex(next);
    setForm(null);
    setError(null);
    setBrowsed(null);
  };

  async function check(input: ClaimCheck) {
    if (!claim || !canCheck) return;
    if (input.status === "verified" && !claim.grounded && !input.note?.trim()) return setForm("verify_with_note");

    setSaving(true);
    setError(null);
    const result = await onCheck(claim, input);
    setSaving(false);
    if (!result.ok) return setError(result.error);

    const updated = claims.map((item) => (item.id === claim.id ? result.data : item));
    setClaims(updated);
    setForm(null);
    if (input.status === "unreviewed") return;
    const isOpen = (item: Claim) => item.status === "unreviewed";
    const after = updated.findIndex((item, i) => i > index && isOpen(item));
    const next = after >= 0 ? after : updated.findIndex(isOpen);
    if (next >= 0) goTo(next);
  }

  const currentClaim = useRef<HTMLDivElement>(null);
  const previousIndex = useRef(index);
  useEffect(() => {
    if (previousIndex.current === index) return;
    previousIndex.current = index;
    currentClaim.current?.scrollIntoView({ block: "nearest" });
  }, [index]);

  // The listener is attached once and always calls the latest version of these handlers.
  const shortcuts = useRef<Record<string, () => void>>({});
  useEffect(() => {
    shortcuts.current = {
      j: () => goTo(index + 1),
      k: () => goTo(index - 1),
      v: () => void check({ status: "verified" }),
      x: () => void check({ status: "rejected" }),
      c: () => canCheck && setForm("correct"),
      u: () => claim?.status !== "unreviewed" && void check({ status: "unreviewed" }),
    };
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const typing = target.closest("input, textarea, select, dialog, [contenteditable]");
      if (typing || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      const action = shortcuts.current[event.key.toLowerCase()];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (!claim) return <p className="text-sm text-muted">There are no claims to check yet.</p>;

  const actions = lockedReason ? (
    <p className="text-sm text-muted">{lockedReason}</p>
  ) : form ? (
    <ClaimForm key={`${claim.id}-${form}`} form={form} claim={claim} saving={saving} onSubmit={check} onCancel={() => setForm(null)} />
  ) : (
    <ClaimActions claim={claim} disabled={saving} onCheck={(status) => void check({ status })} onCorrect={() => setForm("correct")} />
  );
  const target: SourceTarget = browsed ?? claim.sources[0] ?? { document_id: null, page: 1, quote: "" };

  return (
    <div className="space-y-6">
      <Progress checked={checked} claims={claims} />

      {/* Phones and tablets: one card at a time */}
      <div className="lg:hidden">
        <div className="mb-3 flex items-center justify-between text-sm">
          <button type="button" className="icon-btn" aria-label="Previous claim" disabled={index === 0} onClick={() => goTo(index - 1)}>
            <Icon name="chevronLeft" />
          </button>
          <span className="text-muted tabular-nums">
            {index + 1} of {claims.length}
          </span>
          <button type="button" className="icon-btn" aria-label="Next claim" disabled={index === claims.length - 1} onClick={() => goTo(index + 1)}>
            <Icon name="chevronRight" />
          </button>
        </div>
        <SwipeCard
          key={claim.id}
          enabled={canCheck && form === null && claim.status === "unreviewed"}
          onSwipe={(direction) => void check({ status: direction === "right" ? "verified" : "rejected" })}
        >
          <ClaimCard claim={claim} documents={documents} />
        </SwipeCard>
        {lockedReason === null && checked === 0 && (
          <p className="mt-3 text-center text-sm text-muted">Swipe right to verify, left to reject</p>
        )}
        <div className="sticky bottom-(--tab-bar) z-[5] -mx-4 mt-4 border-t border-line bg-surface px-4 py-3 sm:-mx-6 sm:px-6">
          {error && <ReviewError message={error} />}
          {actions}
        </div>
      </div>

      {/* Desktop: list and source side by side */}
      <div className="hidden gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <ol className="space-y-5" aria-label="Claims">
          {KINDS.map((kind) => {
            const items = claims.map((item, i) => ({ item, i })).filter(({ item }) => item.kind === kind);
            if (items.length === 0) return null;
            return (
              <li key={kind}>
                <h2 className="mb-2 font-bold">{KIND_LABELS[kind].many}</h2>
                <ol className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                  {items.map(({ item, i }) => (
                    <li key={item.id}>
                      {i === index ? (
                        <div ref={currentClaim} className="space-y-3 border-l-4 border-marker px-4 py-4" aria-current="true">
                          <ClaimHeading claim={item} />
                          <SourceTabs claim={item} documents={documents} active={target} onSelect={setBrowsed} />
                          {error && <ReviewError message={error} />}
                          {actions}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => goTo(i)}
                          className="flex w-full items-start gap-3 border-l-4 border-transparent px-4 py-3 text-left text-sm hover:bg-page"
                        >
                          <span title={CLAIM_STATUS[item.status].label}>
                            <Icon name={CLAIM_STATUS[item.status].icon} className={`mt-0.5 size-4 ${CLAIM_STATUS[item.status].className}`} />
                            <span className="sr-only">{CLAIM_STATUS[item.status].label}: </span>
                          </span>
                          <span className={`min-w-0 flex-1 ${item.status === "rejected" ? "text-muted line-through" : ""}`}>{item.text}</span>
                          {!item.grounded && (
                            <span title="Quote not found in the records">
                              <Icon name="flag" className="mt-0.5 size-4 text-amber-700" />
                              <span className="sr-only">Quote not found in the records</span>
                            </span>
                          )}
                        </button>
                      )}
                    </li>
                  ))}
                </ol>
              </li>
            );
          })}
        </ol>
        <div className="sticky top-20 h-[calc(100vh-7rem)] self-start overflow-hidden rounded-lg border border-line bg-surface">
          <DocumentPage documents={documents} target={target} onChange={setBrowsed} className="h-full" />
        </div>
      </div>

      {lockedReason === null && (
        <p className="hidden flex-wrap gap-x-4 gap-y-1 text-sm text-muted lg:flex">
          {[["V", "verify"], ["C", "correct"], ["X", "reject"], ["U", "undo"], ["J", "next"], ["K", "previous"]].map(([key, label]) => (
            <span key={key}>
              <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 text-xs font-semibold text-ink">{key}</kbd> {label}
            </span>
          ))}
        </p>
      )}
      {renderFooter?.(claims)}
    </div>
  );
}

function ReviewError({ message }: { message: string }) {
  return (
    <div className="mb-3">
      <Notice tone="error">{message}</Notice>
    </div>
  );
}

function Progress({ checked, claims }: { checked: number; claims: Claim[] }) {
  const flagged = claims.filter((claim) => !claim.grounded && claim.status === "unreviewed").length;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
        <p role="status">
          <span className="font-bold">
            {checked} of {claims.length} claims checked
          </span>
          {flagged > 0 && <span className="ml-3 text-amber-800">{flagged} with a quote that wasn&apos;t found</span>}
        </p>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" aria-hidden>
        <div className="h-full rounded-full bg-petrol transition-[width] motion-reduce:transition-none" style={{ width: `${(checked / claims.length) * 100}%` }} />
      </div>
    </div>
  );
}

function ClaimHeading({ claim }: { claim: Claim }) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3 text-sm text-muted">
        <span>{claimContext(claim)}</span>
        <ClaimStatusLabel status={claim.status} />
      </div>
      <p className="mt-1 font-semibold">{claim.text}</p>
      {claim.data.why && <p className="mt-1 text-sm text-muted">{claim.data.why}</p>}
      {claim.origin === "reviewer" && <p className="mt-1 text-sm font-semibold text-petrol">Added by a reviewer</p>}
      <OriginalClaim claim={claim} />
      {claim.note && <p className="mt-1 text-sm">Note: {claim.note}</p>}
    </div>
  );
}

/** Desktop: the claim's sources. Selecting one shows it in the panel beside the list. */
function SourceTabs({
  claim,
  documents,
  active,
  onSelect,
}: {
  claim: Claim;
  documents: CaseDocument[];
  active: SourceTarget;
  onSelect: (target: SourceTarget) => void;
}) {
  return (
    <ul className="space-y-2">
      {claim.sources.map((source, i) =>
        source.found ? (
          <li key={i}>
            <button
              type="button"
              aria-pressed={source.quote === active.quote}
              onClick={() => onSelect(source)}
              className="w-full rounded-md border border-line px-3 py-2 text-left text-sm hover:border-petrol aria-pressed:border-petrol aria-pressed:bg-petrol/5"
            >
              {source.says && <span className="block font-semibold">{source.says}</span>}
              <span className="text-muted">{sourceLabel(source, documents)}</span>
            </button>
          </li>
        ) : (
          <li key={i}>
            <SourceExcerpt source={source} documents={documents} />
          </li>
        ),
      )}
    </ul>
  );
}

/** Phones: the claim with its sources quoted inline. */
export function ClaimCard({ claim, documents }: { claim: Claim; documents: CaseDocument[] }) {
  return (
    <div className="space-y-4 p-5">
      <ClaimHeading claim={claim} />
      {claim.sources.map((source, i) => (
        <div key={i}>
          {source.says && <p className="mb-1 text-sm font-semibold">{source.says}</p>}
          <SourceExcerpt source={source} documents={documents} />
          {source.found && <p className="mt-1.5 text-xs text-muted">{sourceLabel(source, documents)}</p>}
        </div>
      ))}
    </div>
  );
}

function SwipeCard({
  enabled,
  onSwipe,
  children,
}: {
  enabled: boolean;
  onSwipe: (direction: "left" | "right") => void;
  children: React.ReactNode;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const past = Math.abs(offset) >= SWIPE_DISTANCE;

  const end = (commit: boolean) => {
    if (start.current && commit && past) onSwipe(offset > 0 ? "right" : "left");
    start.current = null;
    setOffset(0);
  };

  return (
    // Clipped to the screen edges, so a dragged card doesn't widen the page.
    <div className="relative -mx-4 overflow-x-clip px-4 sm:-mx-6 sm:px-6">
      {offset !== 0 && (
        <div className={`absolute inset-x-4 inset-y-0 flex items-center rounded-lg px-6 font-bold ${offset > 0 ? "justify-start bg-emerald-100 text-emerald-900" : "justify-end bg-red-100 text-red-900"}`} aria-hidden>
          {offset > 0 ? "Verify" : "Reject"}
        </div>
      )}
      <div
        className={`relative touch-pan-y rounded-lg border bg-surface select-none ${past ? "border-petrol" : "border-line"} ${offset === 0 ? "transition-transform motion-reduce:transition-none" : ""}`}
        style={{ transform: offset ? `translateX(${offset}px)` : undefined }}
        onPointerDown={(event) => {
          if (!enabled || event.pointerType === "mouse") return;
          start.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerMove={(event) => {
          if (!start.current) return;
          const dx = event.clientX - start.current.x;
          if (offset === 0) {
            if (Math.abs(dx) < 10) return;
            event.currentTarget.setPointerCapture(event.pointerId);
          }
          setOffset(dx);
        }}
        onPointerUp={() => end(true)}
        onPointerCancel={() => end(false)}
      >
        {children}
      </div>
    </div>
  );
}

const ACTIONS: { status: "rejected" | "corrected" | "verified"; label: string; icon: IconName; className: string }[] = [
  { status: "rejected", label: "Reject", icon: "cross", className: "btn-secondary" },
  { status: "corrected", label: "Correct", icon: "pencil", className: "btn-secondary" },
  { status: "verified", label: "Verify", icon: "check", className: "btn-primary" },
];

function ClaimActions({
  claim,
  disabled,
  onCheck,
  onCorrect,
}: {
  claim: Claim;
  disabled: boolean;
  onCheck: (status: ClaimStatus) => void;
  onCorrect: () => void;
}) {
  if (claim.status !== "unreviewed") {
    return (
      <div className="flex items-center gap-3">
        <ClaimStatusLabel status={claim.status} />
        <button type="button" disabled={disabled} onClick={() => onCheck("unreviewed")} className="btn btn-secondary">
          Undo
        </button>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-3 gap-2 lg:flex">
      {ACTIONS.map(({ status, label, icon, className }) => (
        <button
          key={status}
          type="button"
          disabled={disabled}
          onClick={() => (status === "corrected" ? onCorrect() : onCheck(status))}
          className={`btn min-h-11 gap-1.5 px-3 lg:min-h-0 ${className}`}
        >
          <Icon name={icon} className="size-4" />
          {label}
        </button>
      ))}
    </div>
  );
}

function ClaimForm({
  form,
  claim,
  saving,
  onSubmit,
  onCancel,
}: {
  form: Exclude<Form, null>;
  claim: Claim;
  saving: boolean;
  onSubmit: (check: ClaimCheck) => void;
  onCancel: () => void;
}) {
  const [error, setError] = useState<string | null>(null);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? "").trim() || null;
    const note = read("note");
    if (form === "verify_with_note") {
      return note ? onSubmit({ status: "verified", note }) : setError("Say how you verified this claim.");
    }

    const isEvent = claim.kind === "event" || claim.kind === "work_status";
    const isBill = claim.kind === "bill";
    const change = {
      text: read("text") ?? "",
      date_text: isEvent || isBill ? read("date_text") : claim.date_text,
      end_date_text: isEvent ? read("end_date_text") : claim.end_date_text,
      ...(isBill ? { billed: Number(read("billed")), paid: Number(read("paid")) } : null),
    };
    if (!change.text) return setError("The claim can't be empty.");
    for (const date of [change.date_text, change.end_date_text]) {
      if (date && date !== "Undated" && !isRecordDate(date)) {
        return setError(`"${date}" isn't a real date. Use YYYY-MM-DD, YYYY-MM, or YYYY.`);
      }
    }
    const { original } = claim;
    const sameAmounts =
      !isBill || (change.billed === (original.data?.billed ?? 0) && change.paid === (original.data?.paid ?? 0));
    if (change.text === original.text && change.date_text === original.date_text && change.end_date_text === original.end_date_text && sameAmounts) {
      return setError("Change something first, or verify the claim as it is.");
    }
    onSubmit({ status: "corrected", note, ...change });
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {form === "correct" && (
        <>
          <label className="block text-sm font-semibold">
            Corrected claim
            <textarea name="text" rows={3} defaultValue={claim.text} autoFocus className="field mt-1 font-normal" />
          </label>
          {claim.kind === "bill" && (
            <div className="grid grid-cols-3 gap-3">
              <label className="block text-sm font-semibold">
                Date
                <input name="date_text" defaultValue={claim.date_text ?? ""} placeholder="YYYY-MM-DD" className="field mt-1 font-normal" />
              </label>
              <label className="block text-sm font-semibold">
                Billed
                <input name="billed" type="number" min={0} step="0.01" required defaultValue={claim.data.billed ?? 0} className="field mt-1 font-normal" />
              </label>
              <label className="block text-sm font-semibold">
                Paid
                <input name="paid" type="number" min={0} step="0.01" required defaultValue={claim.data.paid ?? 0} className="field mt-1 font-normal" />
              </label>
            </div>
          )}
          {(claim.kind === "event" || claim.kind === "work_status") && (
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-semibold">
                Date
                <input name="date_text" defaultValue={claim.date_text ?? ""} placeholder="YYYY-MM-DD" className="field mt-1 font-normal" />
              </label>
              <label className="block text-sm font-semibold">
                End date
                <input name="end_date_text" defaultValue={claim.end_date_text ?? ""} placeholder="Optional" className="field mt-1 font-normal" />
              </label>
            </div>
          )}
        </>
      )}
      <label className="block text-sm font-semibold">
        {form === "correct" ? "Note (optional)" : "The quote wasn't found. How did you verify this claim?"}
        <input name="note" maxLength={2000} autoFocus={form === "verify_with_note"} className="field mt-1 font-normal" />
      </label>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="btn btn-primary">
          {form === "correct" ? "Save correction" : "Verify with note"}
        </button>
        <button type="button" onClick={onCancel} className="btn btn-secondary">
          Cancel
        </button>
      </div>
    </form>
  );
}
