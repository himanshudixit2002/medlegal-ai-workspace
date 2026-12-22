"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { request } from "@/lib/request";
import { SAMPLE_CASES, type NewDocument } from "@/lib/samples";
import type { Person, Playbook } from "@/lib/types";
import { DocumentPicker, prepareDocument } from "./document-picker";
import { Notice } from "./notice";

export function IntakeForm({ reviewers, playbooks }: { reviewers: Person[]; playbooks: Playbook[] }) {
  const router = useRouter();
  const [alias, setAlias] = useState("");
  const [email, setEmail] = useState("");
  const [documents, setDocuments] = useState<NewDocument[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (documents.length === 0) return setError("Add at least one document.");
    setBusy(true);
    setError(null);
    const result = await request<{ id: string }>("/api/cases", {
      method: "POST",
      body: {
        claimant_alias: alias,
        contact_email: email,
        assigned_reviewer: form.get("assigned_reviewer") || null,
        due_date: form.get("due_date") || null,
        playbook_id: form.get("playbook_id") || null,
        documents,
      },
    });
    if (result.ok) return router.push(`/cases/${result.data.id}`);
    setError(result.error);
    setBusy(false);
  }

  return (
    <form onSubmit={create} className="space-y-6">
      <section aria-labelledby="samples">
        <h2 id="samples" className="label">
          Load a sample case
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {SAMPLE_CASES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => {
                setAlias(sample.claimant_alias);
                setEmail(sample.contact_email);
                setDocuments(sample.documents.map((document) => ({ ...prepareDocument(document.title, document.pages, "sample"), kind: document.kind })));
                setError(null);
              }}
              className="card flex flex-col p-3 text-left text-sm hover:border-petrol"
            >
              <span className="font-semibold">{sample.title}</span>
              <span className="mt-1 text-muted">{sample.description}</span>
              <span className="mt-1 text-muted">{sample.documents.length} documents</span>
            </button>
          ))}
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Claimant alias
          <input required maxLength={120} value={alias} onChange={(event) => setAlias(event.target.value)} className="field mt-1.5 font-normal" />
        </label>
        <label className="block text-sm font-semibold">
          Contact email
          <input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@example.com"
            className="field mt-1.5 font-normal"
          />
        </label>
        <label className="block text-sm font-semibold">
          Reviewer
          <select name="assigned_reviewer" className="field mt-1.5 font-normal">
            <option value="">Unassigned</option>
            {reviewers.map((reviewer) => (
              <option key={reviewer.id} value={reviewer.id}>
                {reviewer.full_name || reviewer.email}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Due date
          <input type="date" name="due_date" className="field mt-1.5 font-normal" />
        </label>
        <label className="block text-sm font-semibold sm:col-span-2">
          Playbook
          <select name="playbook_id" className="field mt-1.5 font-normal">
            <option value="">None</option>
            {playbooks.map((playbook) => (
              <option key={playbook.id} value={playbook.id}>
                {playbook.name}
              </option>
            ))}
          </select>
          <span className="mt-1 block font-normal text-muted">
            Tells Claude what to focus on for this kind of case.{" "}
            <Link href="/playbooks" className="link">
              Edit playbooks
            </Link>
          </span>
        </label>
      </div>

      <section aria-labelledby="documents">
        <h2 id="documents" className="label">
          Documents
        </h2>
        <DocumentPicker documents={documents} onChange={setDocuments} />
        <p className="mt-2 text-sm text-muted">
          Synthetic data only. Never enter real patient information: documents are stored and sent to the Claude API.
        </p>
      </section>

      {error && <Notice tone="error">{error}</Notice>}
      <button type="submit" disabled={busy} className="btn btn-primary">
        {busy ? "Creating case…" : "Create case"}
      </button>
    </form>
  );
}
