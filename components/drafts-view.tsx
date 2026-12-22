"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { checkDraft, DRAFT_KINDS, isAccepted, tokenize } from "@/lib/draft-check";
import { formatDateTime } from "@/lib/format";
import { request } from "@/lib/request";
import type { Claim, Draft, DraftKind } from "@/lib/types";
import { Notice } from "./notice";
import { useSources } from "./source";

export function DraftsView({
  caseId,
  currentRunId,
  drafts,
  claimsByRun,
}: {
  caseId: string;
  currentRunId: string | null;
  drafts: Draft[];
  claimsByRun: Record<string, Claim[]>;
}) {
  const [openId, setOpenId] = useState<string | null>(drafts[0]?.id ?? null);
  const open = drafts.find((draft) => draft.id === openId) ?? drafts[0];
  const accepted = (claimsByRun[currentRunId ?? ""] ?? []).filter(isAccepted).length;

  return (
    <div className="space-y-8">
      <NewDraft caseId={caseId} accepted={accepted} onCreated={setOpenId} />
      {drafts.length > 0 && open && (
        <div className="grid items-start gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <ul className="card divide-y divide-line overflow-hidden text-sm">
            {drafts.map((draft) => (
              <li key={draft.id}>
                <button
                  type="button"
                  aria-pressed={draft.id === open.id}
                  onClick={() => setOpenId(draft.id)}
                  className="w-full px-4 py-3 text-left hover:bg-page aria-pressed:bg-petrol/10"
                >
                  <span className="block font-semibold">{DRAFT_KINDS[draft.kind].label}</span>
                  <span className="text-muted">
                    Version {draft.version}, {formatDateTime(draft.updated_at)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <DraftEditor key={`${open.id}-${open.version}`} draft={open} claims={claimsByRun[open.run_id ?? ""] ?? []} outdated={open.run_id !== currentRunId} />
        </div>
      )}
    </div>
  );
}

function NewDraft({ caseId, accepted, onCreated }: { caseId: string; accepted: number; onCreated: (id: string) => void }) {
  const router = useRouter();
  const [kind, setKind] = useState<DraftKind>("case_memo");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="card space-y-4 p-5"
      onSubmit={async (event) => {
        event.preventDefault();
        const instructions = String(new FormData(event.currentTarget).get("instructions")).trim() || null;
        setBusy(true);
        setError(null);
        const result = await request<{ id: string }>(`/api/cases/${caseId}/drafts`, { method: "POST", body: { kind, instructions } });
        setBusy(false);
        if (!result.ok) return setError(result.error);
        onCreated(result.data.id);
        router.refresh();
      }}
    >
      <fieldset disabled={busy || accepted === 0}>
        <legend className="font-bold">Write a draft</legend>
        <p className="mt-1 text-sm text-muted">
          {accepted === 0
            ? "Drafts only use claims a reviewer has verified or corrected, and there are none yet."
            : `Claude can only use the ${accepted} ${accepted === 1 ? "claim" : "claims"} a reviewer has accepted, and must cite each one.`}
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {(Object.keys(DRAFT_KINDS) as DraftKind[]).map((value) => (
            <label key={value} className="cursor-pointer rounded-md border border-line p-3 text-sm has-checked:border-petrol has-checked:bg-petrol/10">
              <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="sr-only" />
              <span className="block font-semibold">{DRAFT_KINDS[value].label}</span>
              <span className="mt-0.5 block text-muted">{DRAFT_KINDS[value].description}</span>
            </label>
          ))}
        </div>
        <label className="mt-3 block text-sm font-semibold">
          Anything to stress? (optional)
          <input name="instructions" maxLength={1000} className="field mt-1 font-normal" />
        </label>
        <button type="submit" className="btn btn-primary mt-4">
          {busy ? "Writing…" : "Write draft"}
        </button>
      </fieldset>
      {busy && (
        <p role="status" className="text-sm text-muted">
          Claude is writing. This can take a minute or two.
        </p>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  );
}

interface Version {
  version: number;
  body: string;
  created_at: string;
}

function DraftEditor({ draft, claims, outdated }: { draft: Draft; claims: Claim[]; outdated: boolean }) {
  const router = useRouter();
  const [body, setBody] = useState(draft.body);
  const [mode, setMode] = useState<"read" | "edit">("read");
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const check = useMemo(() => checkDraft(body, claims), [body, claims]);
  const changed = body !== draft.body;

  async function save() {
    setBusy(true);
    setMessage(null);
    const result = await request(`/api/drafts/${draft.id}`, { method: "PATCH", body: { title: draft.title, body, version: draft.version } });
    setBusy(false);
    if (!result.ok) return setMessage({ tone: "error", text: result.error });
    router.refresh();
  }

  async function loadVersions() {
    if (versions) return setVersions(null);
    const result = await request<Version[]>(`/api/drafts/${draft.id}`, { method: "GET" });
    if (result.ok) setVersions(result.data);
    else setMessage({ tone: "error", text: result.error });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Mode" className="flex rounded-md border border-line bg-surface p-0.5">
          {(["read", "edit"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
              className="rounded px-3 py-1.5 text-sm font-semibold text-muted capitalize aria-pressed:bg-page aria-pressed:text-ink"
            >
              {value}
            </button>
          ))}
        </div>
        {changed && (
          <button type="button" disabled={busy || !body.trim()} onClick={() => void save()} className="btn btn-primary">
            {busy ? "Saving…" : `Save as version ${draft.version + 1}`}
          </button>
        )}
        {draft.version > 1 && (
          <button type="button" onClick={() => void loadVersions()} aria-expanded={versions !== null} className="btn btn-secondary">
            Earlier versions
          </button>
        )}
        {!changed && (
          <a href={`/api/drafts/${draft.id}/export`} className="btn btn-secondary">
            Download Word document
          </a>
        )}
      </div>
      {outdated && <Notice tone="warning">The case was analyzed again after this was written. Its citations point to the earlier claims.</Notice>}
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      {versions && (
        <ul className="card divide-y divide-line text-sm">
          {versions.map((version) => (
            <li key={version.version} className="flex items-center justify-between gap-3 px-4 py-2.5">
              <span>
                Version {version.version}, {formatDateTime(version.created_at)}
              </span>
              <button
                type="button"
                onClick={() => {
                  setBody(version.body);
                  setMode("read");
                }}
                className="link"
              >
                Bring back
              </button>
            </li>
          ))}
        </ul>
      )}
      <Checks check={check} />
      {mode === "edit" ? (
        <textarea aria-label="Draft text" value={body} onChange={(event) => setBody(event.target.value)} rows={28} maxLength={60_000} className="field leading-relaxed" />
      ) : (
        <DraftBody body={body} claims={claims} />
      )}
    </div>
  );
}

function Checks({ check }: { check: ReturnType<typeof checkDraft> }) {
  const { badCitations, placeholders, uncited } = check;
  if (badCitations.length + placeholders.length + uncited.length === 0) {
    return <Notice tone="success">Every fact cites an accepted claim, and there are no blanks left to fill.</Notice>;
  }
  return (
    <Notice tone="warning">
      <ul className="list-disc space-y-1 pl-5">
        {badCitations.length > 0 && (
          <li>
            <strong>Citations to fix:</strong> {badCitations.join(", ")}. {badCitations.length === 1 ? "It isn't" : "They aren't"} an accepted claim.
          </li>
        )}
        {uncited.length > 0 && (
          <li>
            <strong>{uncited.length === 1 ? "1 paragraph has" : `${uncited.length} paragraphs have`} figures or dates but no citation.</strong> The first
            starts &ldquo;{uncited[0]!.replace(/^## .*\n/, "").slice(0, 70)}…&rdquo;
          </li>
        )}
        {placeholders.length > 0 && (
          <li>
            <strong>To fill in:</strong> {placeholders.join(", ")}
          </li>
        )}
      </ul>
    </Notice>
  );
}

function DraftBody({ body, claims }: { body: string; claims: Claim[] }) {
  const { open } = useSources();
  const byNumber = new Map(claims.map((claim) => [claim.position, claim]));
  return (
    <article className="card space-y-3 p-6 leading-relaxed sm:p-10">
      {body.split("\n").map((line, i) =>
        line.startsWith("## ") ? (
          <h3 key={i} className="pt-3 text-lg font-bold first:pt-0">
            {line.slice(3)}
          </h3>
        ) : line.trim() ? (
          <p key={i}>
            {tokenize(line).map((token, j) => {
              if (token.type === "text") return token.text;
              if (token.type === "placeholder") {
                return (
                  <mark key={j} className="rounded bg-marker px-1 font-semibold text-ink-fixed">
                    {token.text}
                  </mark>
                );
              }
              const claim = byNumber.get(token.number);
              const ok = claim !== undefined && isAccepted(claim);
              const source = claim?.sources[0];
              return (
                <button
                  key={j}
                  type="button"
                  disabled={!source}
                  title={claim?.text ?? "No such claim"}
                  aria-label={`Source for claim ${token.number}`}
                  onClick={() => source && open(source)}
                  className={`mx-0.5 inline-flex min-w-5 justify-center rounded px-1 align-text-top text-xs font-semibold ${ok ? "bg-petrol/15 text-petrol" : "bg-red-100 text-red-900"}`}
                >
                  {token.number}
                </button>
              );
            })}
          </p>
        ) : null,
      )}
    </article>
  );
}
