"use client";

import { useMemo } from "react";
import { diffWords } from "@/lib/diff";

/** Shows what a person changed in Claude's text. Marked by more than color. */
export function TextDiff({ before, after }: { before: string; after: string }) {
  const parts = useMemo(() => diffWords(before, after), [before, after]);
  if (before === after) return <p className="text-sm text-muted">The summary is exactly as Claude wrote it.</p>;
  return (
    <p className="card p-5 text-sm leading-relaxed whitespace-pre-line">
      {parts.map((part, i) =>
        part.type === "same" ? (
          part.text
        ) : part.type === "added" ? (
          <ins key={i} className="rounded bg-emerald-100 text-emerald-900 decoration-2 underline-offset-2">
            {part.text}
          </ins>
        ) : (
          <del key={i} className="rounded bg-red-100 text-red-900">
            {part.text}
          </del>
        ),
      )}
    </p>
  );
}
