"use client";

import { useRef, useState } from "react";
import { MAX_CASE_CHARS, MAX_DOCUMENTS, MAX_UPLOAD_BYTES } from "@/lib/limits";
import { request } from "@/lib/request";
import type { NewDocument } from "@/lib/samples";
import { describeDocument } from "@/lib/record-checks";
import { DOCUMENT_KINDS, type DocumentKind, type DocumentOrigin } from "@/lib/types";
import { Icon } from "./icons";
import { Notice } from "./notice";

/** Fills in the type, date, and provider so that staff only have to check them. */
export function prepareDocument(title: string, pages: string[], origin: DocumentOrigin): NewDocument {
  return { title, pages, origin, ...describeDocument(title, pages) };
}

/** Upload files, read scans, or paste text. Used for new cases and for adding to one. */
export function DocumentPicker({ documents, onChange }: { documents: NewDocument[]; onChange: (documents: NewDocument[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [pasting, setPasting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scans, setScans] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const characters = documents.flatMap((document) => document.pages).reduce((total, page) => total + page.length, 0);

  async function addFiles(files: File[]) {
    if (reading) return;
    setError(null);
    const added: NewDocument[] = [];
    const problems: string[] = [];
    const needClaude: File[] = [];
    for (const file of files) {
      if (file.size > MAX_UPLOAD_BYTES) {
        problems.push(`${file.name}: files must be 4 MB or smaller.`);
        continue;
      }
      setReading(file.name);
      const body = new FormData();
      body.set("file", file);
      const result = await request<{ pages: string[] }>("/api/extract-text", { method: "POST", body });
      if (result.ok) {
        added.push(prepareDocument(titleOf(file), result.data.pages, "upload"));
      } else if (result.code === "needs_transcription") {
        needClaude.push(file);
      } else {
        problems.push(`${file.name}: ${result.error}`);
      }
    }
    setReading(null);
    if (problems.length > 0) setError(problems.join("\n"));
    if (needClaude.length > 0) setScans((current) => [...current, ...needClaude]);
    if (added.length > 0) onChange([...documents, ...added]);
  }

  /** Costs Claude credits, so it only runs when someone asks for it. */
  async function readScans() {
    setError(null);
    const added: NewDocument[] = [];
    const failed: File[] = [];
    const problems: string[] = [];
    for (const file of scans) {
      setReading(`Claude is reading ${file.name}`);
      const body = new FormData();
      body.set("file", file);
      const result = await request<{ pages: string[] }>("/api/transcribe", { method: "POST", body });
      if (result.ok) {
        added.push(prepareDocument(titleOf(file), result.data.pages, "transcription"));
      } else {
        failed.push(file);
        problems.push(`${file.name}: ${result.error}`);
      }
    }
    setReading(null);
    setScans(failed);
    if (problems.length > 0) setError(problems.join("\n"));
    if (added.length > 0) onChange([...documents, ...added]);
  }

  const update = (index: number, change: Partial<NewDocument>) =>
    onChange(documents.map((document, i) => (i === index ? { ...document, ...change } : document)));

  return (
    <div className="space-y-3">
      {documents.length > 0 && (
        <ul className="card divide-y divide-line">
          {documents.map((document, index) => (
            <li key={index} className="grid grid-cols-[1fr_auto] items-center gap-2 p-3 sm:grid-cols-[1fr_9rem_9.5rem_5rem_auto]">
              <input
                aria-label={`Title of document ${index + 1}`}
                value={document.title}
                maxLength={200}
                required
                onChange={(event) => update(index, { title: event.target.value })}
                className="field"
              />
              <select
                aria-label={`Type of document ${index + 1}`}
                value={document.kind}
                onChange={(event) => update(index, { kind: event.target.value as DocumentKind })}
                className="field max-sm:order-1"
              >
                {Object.entries(DOCUMENT_KINDS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <input
                type="date"
                aria-label={`Date of document ${index + 1}`}
                value={document.date ?? ""}
                onChange={(event) => update(index, { date: event.target.value || null })}
                className="field max-sm:order-2"
              />
              <span className="text-sm text-muted max-sm:order-3">
                {document.pages.length} {document.pages.length === 1 ? "page" : "pages"}
              </span>
              <button type="button" className="icon-btn" aria-label={`Remove ${document.title}`} onClick={() => onChange(documents.filter((_, i) => i !== index))}>
                <Icon name="cross" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void addFiles([...event.dataTransfer.files]);
        }}
        className={`flex flex-wrap items-center gap-3 rounded-lg border-2 border-dashed p-4 ${dragging ? "border-petrol bg-petrol/5" : "border-line"}`}
      >
        <button type="button" disabled={reading !== null} onClick={() => input.current?.click()} className="btn btn-secondary">
          {reading ? "Reading…" : "Upload files"}
        </button>
        <button type="button" onClick={() => setPasting(!pasting)} aria-expanded={pasting} className="btn btn-secondary">
          Paste text
        </button>
        <p className="text-sm text-muted">{reading ?? "PDF, text, or photos of records, up to 4 MB each. You can also drop files here."}</p>
        <input
          ref={input}
          type="file"
          accept=".txt,.pdf,.png,.jpg,.jpeg,.webp"
          multiple
          hidden
          aria-label="Upload documents"
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = ""; // Lets the same file be picked again.
            void addFiles(files);
          }}
        />
      </div>
      {scans.length > 0 && (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
          <div>
            <p className="font-semibold">
              {scans.length === 1 ? `${scans[0]!.name} is a scan or photo` : `${scans.length} files are scans or photos`}
            </p>
            <p className="mt-0.5 text-muted">Claude can read them, including handwriting. This uses Claude credits. Compare the result with the original.</p>
          </div>
          <div className="flex gap-2">
            <button type="button" disabled={reading !== null} onClick={() => void readScans()} className="btn btn-primary">
              {reading ? "Reading…" : "Read with Claude"}
            </button>
            <button type="button" disabled={reading !== null} onClick={() => setScans([])} className="btn btn-secondary">
              Skip
            </button>
          </div>
        </div>
      )}
      {pasting && (
        <PasteForm
          onAdd={(document) => {
            onChange([...documents, document]);
            setPasting(false);
          }}
        />
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {documents.length > MAX_DOCUMENTS && <Notice tone="error">A case can have up to {MAX_DOCUMENTS} documents.</Notice>}
      {characters > MAX_CASE_CHARS && (
        <Notice tone="error">
          These documents have {characters.toLocaleString("en-US")} characters. The limit is {MAX_CASE_CHARS.toLocaleString("en-US")}.
        </Notice>
      )}
    </div>
  );
}

const titleOf = (file: File) => file.name.replace(/\.[a-z]{3,4}$/i, "").slice(0, 200) || "Untitled";

// Not a <form>, because this sits inside the new case form.
function PasteForm({ onAdd }: { onAdd: (document: NewDocument) => void }) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  return (
    <div className="card space-y-3 p-4">
      <label className="block text-sm font-semibold">
        Title
        <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} className="field mt-1 font-normal" />
      </label>
      <label className="block text-sm font-semibold">
        Text
        <textarea value={text} onChange={(event) => setText(event.target.value)} rows={8} className="field mt-1 font-record font-normal" />
      </label>
      <button
        type="button"
        disabled={!text.trim()}
        onClick={() => onAdd(prepareDocument(title.trim() || "Pasted notes", [text.trim()], "paste"))}
        className="btn btn-primary"
      >
        Add document
      </button>
    </div>
  );
}
