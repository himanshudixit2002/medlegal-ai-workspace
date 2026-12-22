"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { MAX_NOTES_CHARS, MAX_UPLOAD_BYTES } from "@/lib/limits";
import { request } from "@/lib/request";
import { SAMPLE_CASES } from "@/lib/samples";
import type { Profile } from "@/lib/types";
import { Notice } from "./notice";

export function IntakeForm({ reviewers }: { reviewers: Pick<Profile, "id" | "email" | "full_name">[] }) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [alias, setAlias] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<"upload" | "create" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    if (file.size > MAX_UPLOAD_BYTES) return setError("Files must be 4 MB or smaller.");
    setBusy("upload");
    setError(null);
    const body = new FormData();
    body.set("file", file);
    const result = await request<{ text: string }>("/api/extract-text", { method: "POST", body });
    if (result.ok) setNotes(result.data.text);
    else setError(result.error);
    setBusy(null);
  }

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reviewer = new FormData(event.currentTarget).get("assigned_reviewer");
    setBusy("create");
    setError(null);
    const result = await request<{ id: string }>("/api/cases", {
      method: "POST",
      body: { claimant_alias: alias, contact_email: email, raw_notes: notes, assigned_reviewer: reviewer || null },
    });
    if (result.ok) return router.push(`/cases/${result.data.id}`);
    setError(result.error);
    setBusy(null);
  }

  return (
    <form onSubmit={create} className="space-y-6">
      <section aria-labelledby="samples">
        <h2 id="samples" className="label">
          Load a sample record
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {SAMPLE_CASES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => {
                setAlias(sample.claimant_alias);
                setEmail(sample.contact_email);
                setNotes(sample.raw_notes);
                setError(null);
              }}
              className="flex flex-col rounded-md border border-line bg-white p-3 text-left text-sm hover:border-petrol"
            >
              <span className="font-semibold">{sample.title}</span>
              <span className="mt-1 block text-muted">{sample.description}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="alias" className="label">
            Claimant alias
          </label>
          <input
            id="alias"
            required
            maxLength={120}
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            className="field"
          />
        </div>
        <div>
          <label htmlFor="email" className="label">
            Contact email
          </label>
          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            className="field"
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="assigned_reviewer" className="label">
            Reviewer
          </label>
          <select id="assigned_reviewer" name="assigned_reviewer" className="field">
            <option value="">Unassigned</option>
            {reviewers.map((reviewer) => (
              <option key={reviewer.id} value={reviewer.id}>
                {reviewer.full_name || reviewer.email}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="notes" className="text-sm font-semibold">
            Case notes
          </label>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => fileInput.current?.click()}
            className="btn btn-secondary px-3 py-1.5"
          >
            {busy === "upload" ? "Reading file…" : "Upload .txt or .pdf"}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".txt,.pdf"
            hidden
            aria-label="Upload case notes"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // Lets the same file be picked again.
              if (file) void upload(file);
            }}
          />
        </div>
        <textarea
          id="notes"
          required
          rows={16}
          maxLength={MAX_NOTES_CHARS}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          aria-describedby="notes-help"
          className="field font-record leading-relaxed"
        />
        <p id="notes-help" className="mt-1.5 text-sm text-muted">
          Synthetic data only. Never enter real patient information: notes are stored and sent to the Claude API.
        </p>
      </div>

      {error && <Notice tone="error">{error}</Notice>}
      <button type="submit" disabled={busy !== null} className="btn btn-primary">
        {busy === "create" ? "Creating case…" : "Create case"}
      </button>
    </form>
  );
}
