"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { downloadText, toCsv } from "@/lib/csv";
import { formatDateTime } from "@/lib/format";
import { request } from "@/lib/request";
import type { CaseDocument, Claim, Share } from "@/lib/types";
import { CATEGORY_LABELS } from "./claim-content";
import { Notice } from "./notice";
import { sourceLabel } from "./source-label";

const SECTIONS = [
  ["summary", "Summary"],
  ["timeline", "Chronology"],
  ["findings", "Key findings"],
  ["contradictions", "Contradictions"],
  ["medical", "Medical details"],
  ["bills", "Medical expenses"],
  ["missing", "Missing records"],
  ["documents", "Document list"],
] as const;

export function ReportTools({
  caseId,
  caseCode,
  approved,
  claims,
  documents,
  shares,
  names,
}: {
  caseId: string;
  caseCode: string;
  approved: boolean;
  claims: Claim[];
  documents: CaseDocument[];
  shares: Share[];
  names: Record<string, string>;
}) {
  const [open, setOpen] = useState<"word" | "share" | null>(null);

  const exportTimeline = () =>
    downloadText(
      `${caseCode}-timeline.csv`,
      toCsv(
        ["Date", "End date", "Event", "Type", "Provider", "Review status", "Source", "Quote"],
        claims
          .filter((claim) => claim.kind === "event" && claim.status !== "rejected")
          .map((claim) => [
            claim.date_text, claim.end_date_text, claim.text, CATEGORY_LABELS[claim.data.category ?? "other"], claim.data.provider ?? "",
            claim.status, claim.sources[0] ? sourceLabel(claim.sources[0], documents) : "", claim.sources[0]?.quote ?? "",
          ]),
      ),
    );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-expanded={open === "word"} onClick={() => setOpen(open === "word" ? null : "word")} className="btn btn-secondary">
          Word document
        </button>
        <button type="button" onClick={exportTimeline} className="btn btn-secondary">
          Timeline CSV
        </button>
        <button type="button" aria-expanded={open === "share"} onClick={() => setOpen(open === "share" ? null : "share")} className="btn btn-secondary">
          Share link
        </button>
      </div>
      {open === "word" && <WordOptions caseId={caseId} />}
      {open === "share" && <ShareLinks caseId={caseId} approved={approved} shares={shares} names={names} />}
    </div>
  );
}

function WordOptions({ caseId }: { caseId: string }) {
  return (
    <form
      className="card space-y-4 p-5 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const sections = form.getAll("sections");
        if (sections.length === 0) return;
        const query = new URLSearchParams({ sections: sections.join(","), sort: String(form.get("sort")), quotes: form.get("quotes") ? "true" : "false" });
        Object.assign(document.createElement("a"), { href: `/api/cases/${caseId}/export?${query}` }).click();
      }}
    >
      <fieldset>
        <legend className="font-semibold">Include</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-4">
          {SECTIONS.map(([value, label]) => (
            <label key={value} className="flex items-center gap-2">
              <input type="checkbox" name="sections" value={value} defaultChecked className="size-4 accent-petrol" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <label className="flex items-center gap-2">
          Sort chronology by
          <select name="sort" className="field w-auto py-1.5">
            <option value="date">Date</option>
            <option value="provider">Provider</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="quotes" defaultChecked className="size-4 accent-petrol" />
          Include quotes
        </label>
      </div>
      <button type="submit" className="btn btn-primary">
        Download Word document
      </button>
    </form>
  );
}

function ShareLinks({ caseId, approved, shares, names }: { caseId: string; approved: boolean; shares: Share[]; names: Record<string, string> }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  async function run<T>(url: string, init: { method: string; body?: unknown }, after: (data: T) => void) {
    setBusy(true);
    setError(null);
    const result = await request<T>(url, init);
    setBusy(false);
    if (!result.ok) return setError(result.error);
    after(result.data);
    router.refresh();
  }

  return (
    <div className="card space-y-4 p-5 text-sm">
      {approved ? (
        <form
          className="flex flex-wrap items-center gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const days = Number(new FormData(event.currentTarget).get("days"));
            void run<{ path: string }>(`/api/cases/${caseId}/shares`, { method: "POST", body: { days } }, ({ path }) => {
              setLink(`${window.location.origin}${path}`);
              setCopied(false);
            });
          }}
        >
          <label className="flex items-center gap-2">
            Works for
            <select name="days" defaultValue="7" className="field w-auto py-1.5">
              <option value="1">1 day</option>
              <option value="7">7 days</option>
              <option value="30">30 days</option>
            </select>
          </label>
          <button type="submit" disabled={busy} className="btn btn-primary">
            Create link
          </button>
          <p className="text-muted">Anyone with the link can read the report without logging in.</p>
        </form>
      ) : (
        <p className="text-muted">Only approved cases can be shared.</p>
      )}
      {link && (
        <div className="space-y-2 rounded-md bg-page p-3">
          <p className="font-semibold">Copy this now. For security, it isn&apos;t shown again.</p>
          <div className="flex gap-2">
            <input readOnly value={link} aria-label="Share link" onFocus={(event) => event.target.select()} className="field" />
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(link);
                setCopied(true);
              }}
              className="btn btn-secondary"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {shares.length > 0 && (
        <ul className="divide-y divide-line border-t border-line">
          {shares.map((share) => {
            const expired = Date.parse(share.expires_at) <= now;
            const active = approved && !share.revoked_at && !expired;
            return (
              <li key={share.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold">
                    {share.revoked_at ? "Turned off" : expired ? "Expired" : active ? `Works until ${formatDateTime(share.expires_at)}` : "Paused while the case is open"}
                  </p>
                  <p className="text-muted">
                    Created by {(share.created_by && names[share.created_by]) || "someone"}. Opened {share.view_count}{" "}
                    {share.view_count === 1 ? "time" : "times"}
                    {share.last_viewed_at && `, last on ${formatDateTime(share.last_viewed_at)}`}
                  </p>
                </div>
                {!share.revoked_at && !expired && (
                  <button type="button" disabled={busy} onClick={() => void run(`/api/shares/${share.id}`, { method: "DELETE" }, () => {})} className="btn btn-secondary px-3 py-1.5">
                    Turn off
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
