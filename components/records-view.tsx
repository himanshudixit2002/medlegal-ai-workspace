"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { request } from "@/lib/request";
import type { NewDocument } from "@/lib/samples";
import { DOCUMENT_KINDS } from "@/lib/types";
import { DocumentPicker } from "./document-picker";
import { Notice } from "./notice";
import { DocumentPage, useSources, type SourceTarget } from "./source";

export function RecordsView({ caseId, canAdd, approved }: { caseId: string; canAdd: boolean; approved: boolean }) {
  const { documents } = useSources();
  const [target, setTarget] = useState<SourceTarget>({ document_id: documents[0]?.id ?? null, page: 1, quote: "" });
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const matches =
    query.length < 2
      ? null
      : documents.flatMap((document) =>
          document.pages.flatMap((page, index) => {
            const at = page.toLowerCase().indexOf(query);
            return at < 0 ? [] : [{ document, page: index + 1, preview: page.slice(Math.max(0, at - 40), at + query.length + 60) }];
          }),
        );

  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="space-y-3">
          <input
            type="search"
            aria-label="Search the records"
            placeholder="Search the records"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="field"
          />
          <ul className="card divide-y divide-line overflow-hidden text-sm">
            {matches === null
              ? documents.map((document) => (
                  <li key={document.id}>
                    <button
                      type="button"
                      aria-pressed={document.id === target.document_id}
                      onClick={() => setTarget({ document_id: document.id, page: 1, quote: "" })}
                      className="w-full px-4 py-3 text-left hover:bg-page aria-pressed:bg-petrol/5"
                    >
                      <span className="block font-semibold">{document.title}</span>
                      <span className="text-muted">
                        {DOCUMENT_KINDS[document.kind]}, {document.pages.length} {document.pages.length === 1 ? "page" : "pages"}
                      </span>
                    </button>
                  </li>
                ))
              : matches.map(({ document, page, preview }) => (
                  <li key={`${document.id}-${page}`}>
                    <button
                      type="button"
                      onClick={() => setTarget({ document_id: document.id, page, quote: search.trim() })}
                      className="w-full px-4 py-3 text-left hover:bg-page"
                    >
                      <span className="block font-semibold">
                        {document.title}, page {page}
                      </span>
                      <span className="block truncate font-record text-xs text-muted">{preview}</span>
                    </button>
                  </li>
                ))}
            {matches?.length === 0 && <li className="px-4 py-3 text-muted">No page contains &ldquo;{search.trim()}&rdquo;.</li>}
          </ul>
        </div>
        <div className="card h-[70dvh] overflow-hidden lg:h-[calc(100vh-14rem)]">
          <DocumentPage documents={documents} target={target} onChange={setTarget} className="h-full" />
        </div>
      </div>
      {canAdd && <AddDocuments caseId={caseId} approved={approved} />}
    </div>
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
