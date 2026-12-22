"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { formatRecordDate } from "@/lib/dates";
import { findDuplicatePages, findMisfiledPages } from "@/lib/record-checks";
import { request } from "@/lib/request";
import type { NewDocument } from "@/lib/samples";
import { DOCUMENT_KINDS, type CaseDocument, type CaseRow, type DocumentKind, type Role } from "@/lib/types";
import { AddClaimForm } from "./add-claim-form";
import { DocumentPicker } from "./document-picker";
import { Notice } from "./notice";
import { DocumentPage, useSources, type SourceTarget } from "./source";

const SORTS = {
  added: { label: "Order added", key: () => "" },
  date: { label: "Date", key: (document: CaseDocument) => document.document_date ?? "9999" },
  kind: { label: "Type", key: (document: CaseDocument) => DOCUMENT_KINDS[document.kind] },
  provider: { label: "Provider", key: (document: CaseDocument) => document.provider?.toLowerCase() ?? "\uffff" },
};
type Sort = keyof typeof SORTS;

export function RecordsView({
  kase,
  role,
  initial,
}: {
  kase: CaseRow;
  role: Role;
  initial: { document_id: string; page: number } | null;
}) {
  const router = useRouter();
  const { documents } = useSources();
  const [target, setTarget] = useState<SourceTarget>({
    document_id: documents[0]?.id ?? null,
    page: 1,
    quote: "",
    ...(documents.some((document) => document.id === initial?.document_id) ? initial : null),
  });
  const [sort, setSort] = useState<Sort>("added");
  const [search, setSearch] = useState("");
  const [selection, setSelection] = useState<SourceTarget | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const approved = kase.status === "approved";
  const canEdit = role === "staff";
  const canAddClaims = role === "reviewer" && !approved && kase.current_run_id !== null;
  const current = documents.find((document) => document.id === target.document_id);
  const sorted = useMemo(
    () => [...documents].sort((a, b) => SORTS[sort].key(a).localeCompare(SORTS[sort].key(b))),
    [documents, sort],
  );

  const show = (next: SourceTarget) => {
    setTarget(next);
    setSelection(null);
    setEditing(false);
  };

  async function saveDocument(document: CaseDocument, change: Partial<CaseDocument>) {
    setError(null);
    const next = { ...document, ...change };
    const result = await request(`/api/documents/${document.id}`, {
      method: "PATCH",
      body: { title: next.title, kind: next.kind, date: next.document_date, provider: next.provider, excluded_pages: next.excluded_pages },
    });
    if (!result.ok) setError(result.error);
    else {
      setEditing(false);
      router.refresh();
    }
  }

  return (
    <div className="space-y-6">
      <RecordChecks
        documents={documents}
        alias={kase.claimant_alias}
        canEdit={canEdit && !approved}
        onShow={(document_id, page) => show({ document_id, page, quote: "" })}
        onToggle={(document, page, exclude) =>
          saveDocument(document, {
            excluded_pages: exclude ? [...document.excluded_pages, page] : document.excluded_pages.filter((item) => item !== page),
          })
        }
      />
      {error && <Notice tone="error">{error}</Notice>}

      <div className="grid items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="space-y-3">
          <input
            type="search"
            aria-label="Search the records"
            placeholder="Search the records"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="field"
          />
          <div className="flex items-center justify-between gap-3 text-sm">
            <label className="flex items-center gap-2 text-muted">
              Sort by
              <select value={sort} onChange={(event) => setSort(event.target.value as Sort)} className="field w-auto py-1.5">
                {Object.entries(SORTS).map(([value, { label }]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <Link href={`/cases/${kase.id}/packet`} className="link">
              Make a packet
            </Link>
          </div>
          {search.trim().length >= 2 ? (
            <SearchResults documents={sorted} query={search.trim()} onShow={show} />
          ) : (
            <ul className="card divide-y divide-line overflow-hidden text-sm">
              {sorted.map((document) => (
                <li key={document.id}>
                  <button
                    type="button"
                    aria-pressed={document.id === target.document_id}
                    onClick={() => show({ document_id: document.id, page: 1, quote: "" })}
                    className="w-full px-4 py-3 text-left hover:bg-page aria-pressed:bg-petrol/10"
                  >
                    <span className="block font-semibold">{document.title}</span>
                    <DocumentFacts document={document} incidentDate={kase.incident_date} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-3">
          {current && canEdit && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <button type="button" onClick={() => setEditing(!editing)} aria-expanded={editing} className="btn btn-secondary px-3 py-1.5">
                Edit details
              </button>
              {!approved && (
                <button
                  type="button"
                  onClick={() => {
                    const excluded = current.excluded_pages.includes(target.page);
                    void saveDocument(current, {
                      excluded_pages: excluded
                        ? current.excluded_pages.filter((page) => page !== target.page)
                        : [...current.excluded_pages, target.page],
                    });
                  }}
                  className="btn btn-secondary px-3 py-1.5"
                >
                  {current.excluded_pages.includes(target.page) ? "Put this page back" : "Leave this page out"}
                </button>
              )}
            </div>
          )}
          {current && editing && <DocumentDetails key={current.id} document={current} onSave={(change) => saveDocument(current, change)} />}
          {canAddClaims &&
            (selection ? (
              <AddClaimForm key={selection.quote} caseId={kase.id} source={selection} onDone={() => setSelection(null)} />
            ) : (
              <p className="text-sm text-muted">Did Claude miss something? Select the text on the page to add it as a claim.</p>
            ))}
          <div className="card h-[70dvh] overflow-hidden lg:h-[calc(100vh-14rem)]">
            <DocumentPage
              documents={documents}
              target={target}
              onChange={show}
              onSelectText={canAddClaims ? (next) => next && setSelection(next) : undefined}
              className="h-full"
            />
          </div>
        </div>
      </div>
      {canEdit && <AddDocuments caseId={kase.id} approved={approved} />}
    </div>
  );
}

function DocumentFacts({ document, incidentDate }: { document: CaseDocument; incidentDate: string | null }) {
  const before = incidentDate && document.document_date && document.document_date < incidentDate;
  const facts = [
    DOCUMENT_KINDS[document.kind],
    document.document_date && formatRecordDate(document.document_date),
    `${document.pages.length} ${document.pages.length === 1 ? "page" : "pages"}`,
  ].filter(Boolean);
  return (
    <span className="mt-0.5 block text-muted">
      {document.provider && <span className="block">{document.provider}</span>}
      {facts.join(", ")}
      {before && <span className="block font-semibold text-ink">Before the incident</span>}
      {document.origin === "transcription" && <span className="block font-semibold text-amber-800">Read from a scan by Claude</span>}
      {document.excluded_pages.length > 0 && (
        <span className="block font-semibold text-amber-800">
          {document.excluded_pages.length === document.pages.length
            ? "Left out of the analysis"
            : `${document.excluded_pages.length} of ${document.pages.length} pages left out`}
        </span>
      )}
    </span>
  );
}

function SearchResults({ documents, query, onShow }: { documents: CaseDocument[]; query: string; onShow: (target: SourceTarget) => void }) {
  const matches = documents.flatMap((document) =>
    document.pages.flatMap((page, index) => {
      const at = page.toLowerCase().indexOf(query.toLowerCase());
      return at < 0 ? [] : [{ document, page: index + 1, preview: page.slice(Math.max(0, at - 40), at + query.length + 60) }];
    }),
  );
  return (
    <ul className="card divide-y divide-line overflow-hidden text-sm">
      {matches.map(({ document, page, preview }) => (
        <li key={`${document.id}-${page}`}>
          <button type="button" onClick={() => onShow({ document_id: document.id, page, quote: query })} className="w-full px-4 py-3 text-left hover:bg-page">
            <span className="block font-semibold">
              {document.title}, page {page}
            </span>
            <span className="block truncate font-record text-xs text-muted">{preview}</span>
          </button>
        </li>
      ))}
      {matches.length === 0 && <li className="px-4 py-3 text-muted">No page contains &ldquo;{query}&rdquo;.</li>}
    </ul>
  );
}

/** Pages that look repeated or misfiled. The app suggests and staff decide. */
function RecordChecks({
  documents,
  alias,
  canEdit,
  onShow,
  onToggle,
}: {
  documents: CaseDocument[];
  alias: string;
  canEdit: boolean;
  onShow: (documentId: string, page: number) => void;
  onToggle: (document: CaseDocument, page: number, exclude: boolean) => Promise<void>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const issues = useMemo(() => {
    const titleOf = (id: string) => documents.find((document) => document.id === id)!.title;
    return [
      ...findDuplicatePages(documents).map((item) => ({
        ...item,
        text:
          item.similarity === 1
            ? `Repeats ${titleOf(item.originalId)}, page ${item.originalPage}`
            : `${Math.floor(item.similarity * 100)}% the same as ${titleOf(item.originalId)}, page ${item.originalPage}. Check whether it was amended.`,
      })),
      ...findMisfiledPages(documents, alias).map((item) => ({ ...item, text: `Names ${item.name}, not ${alias}` })),
    ];
  }, [documents, alias]);
  if (issues.length === 0) return null;

  const open = issues.filter((issue) => !documents.find((item) => item.id === issue.documentId)!.excluded_pages.includes(issue.page));
  return (
    <section className="card">
      <h2 className="border-b border-line px-5 py-3 font-bold">
        {open.length === 0
          ? "Duplicate and misfiled pages are left out"
          : `${open.length} ${open.length === 1 ? "page needs" : "pages need"} a decision`}
      </h2>
      <ul className="divide-y divide-line text-sm">
        {issues.map((issue) => {
          const document = documents.find((item) => item.id === issue.documentId)!;
          const excluded = document.excluded_pages.includes(issue.page);
          const key = `${issue.documentId}-${issue.page}`;
          return (
            <li key={key} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div>
                <p className="font-semibold">
                  {document.title}, page {issue.page}
                </p>
                <p className="text-muted">{issue.text}</p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => onShow(issue.documentId, issue.page)} className="btn btn-secondary px-3 py-1.5">
                  Show page
                </button>
                {canEdit && (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={async () => {
                      setBusy(key);
                      await onToggle(document, issue.page, !excluded);
                      setBusy(null);
                    }}
                    className={`btn px-3 py-1.5 ${excluded ? "btn-secondary" : "btn-primary"}`}
                  >
                    {busy === key ? "Saving…" : excluded ? "Put back" : "Leave out"}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function DocumentDetails({ document, onSave }: { document: CaseDocument; onSave: (change: Partial<CaseDocument>) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="card grid gap-3 p-4 text-sm sm:grid-cols-2"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setBusy(true);
        await onSave({
          title: String(form.get("title")),
          kind: form.get("kind") as DocumentKind,
          document_date: String(form.get("date")) || null,
          provider: String(form.get("provider")) || null,
        });
        setBusy(false);
      }}
    >
      <label className="font-semibold">
        Title
        <input name="title" required maxLength={200} defaultValue={document.title} className="field mt-1 font-normal" />
      </label>
      <label className="font-semibold">
        Provider or facility
        <input name="provider" maxLength={200} defaultValue={document.provider ?? ""} className="field mt-1 font-normal" />
      </label>
      <label className="font-semibold">
        Type
        <select name="kind" defaultValue={document.kind} className="field mt-1 font-normal">
          {Object.entries(DOCUMENT_KINDS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="font-semibold">
        Date
        <input type="date" name="date" defaultValue={document.document_date ?? ""} className="field mt-1 font-normal" />
      </label>
      <button type="submit" disabled={busy} className="btn btn-primary w-fit">
        {busy ? "Saving…" : "Save details"}
      </button>
    </form>
  );
}

function AddDocuments({ caseId, approved }: { caseId: string; approved: boolean }) {
  const router = useRouter();
  const [documents, setDocuments] = useState<NewDocument[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function save() {
    setBusy(true);
    setMessage(null);
    const result = await request(`/api/cases/${caseId}/documents`, { method: "POST", body: { documents } });
    setBusy(false);
    if (!result.ok) return setMessage({ tone: "error", text: result.error });
    setDocuments([]);
    setMessage({ tone: "success", text: "Documents added. Run the analysis again to include them." });
    router.refresh();
  }

  return (
    <section>
      <h2 className="mb-2 text-lg font-bold">Add documents</h2>
      {approved ? (
        <p className="text-sm text-muted">This case is approved. A reviewer must reopen it before you can add documents.</p>
      ) : (
        <div className="space-y-3">
          <DocumentPicker documents={documents} onChange={setDocuments} />
          {documents.length > 0 && (
            <button type="button" disabled={busy} onClick={() => void save()} className="btn btn-primary">
              {busy ? "Adding…" : documents.length === 1 ? "Add 1 document" : `Add ${documents.length} documents`}
            </button>
          )}
          {message && <Notice tone={message.tone}>{message.text}</Notice>}
        </div>
      )}
    </section>
  );
}
