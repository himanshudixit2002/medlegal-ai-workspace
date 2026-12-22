"use client";

import { useState } from "react";
import type { AnswerCitation, AnswerSegment } from "@/lib/ai/answers";
import { MAX_QUESTION_CHARS } from "@/lib/limits";
import { request } from "@/lib/request";
import { Notice } from "./notice";
import { useSources } from "./source";
import { sourceLabel } from "./source-label";

export interface AnsweredQuestion {
  id: string;
  question: string;
  askedBy?: string;
  answer: AnswerSegment[];
}

const STARTERS = [
  "What are the current work restrictions?",
  "Is there any history from before the injury?",
  "What does each provider say caused the condition?",
];

export function AskPanel({ caseId, initial }: { caseId: string; initial: AnsweredQuestion[] }) {
  const [items, setItems] = useState(initial);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function ask(text: string) {
    const trimmed = text.trim();
    if (!trimmed || asking) return;
    setAsking(trimmed);
    setError(null);
    const result = await request<{ id: string; answer: AnswerSegment[] }>(`/api/cases/${caseId}/ask`, {
      method: "POST",
      body: { question: trimmed },
    });
    setAsking(null);
    if (!result.ok) return setError(result.error);
    setItems((current) => [{ ...result.data, question: trimmed }, ...current]);
    setQuestion("");
  }

  return (
    <div className="max-w-3xl space-y-6">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void ask(question);
        }}
      >
        <label htmlFor="question" className="label">
          Ask about these records
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="question"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={MAX_QUESTION_CHARS}
            disabled={asking !== null}
            className="field min-h-11 flex-1"
          />
          <button type="submit" disabled={asking !== null || !question.trim()} className="btn btn-primary min-h-11">
            {asking ? "Reading…" : "Ask"}
          </button>
        </div>
        <p className="mt-1.5 text-sm text-muted">
          Each question is answered on its own, from this case&apos;s documents only. Check the sources before relying on an answer.
        </p>
      </form>

      {items.length === 0 && !asking && (
        <div className="flex flex-wrap gap-2">
          {STARTERS.map((starter) => (
            <button key={starter} type="button" className="chip" onClick={() => void ask(starter)}>
              {starter}
            </button>
          ))}
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {asking && (
        <div className="card p-5" role="status">
          <p className="font-semibold">{asking}</p>
          <p className="mt-2 text-sm text-muted">Claude is reading the records…</p>
        </div>
      )}
      {items.map((item) => (
        <Answer key={item.id} item={item} />
      ))}
    </div>
  );
}

export function Answer({ item }: { item: AnsweredQuestion }) {
  const { documents, open } = useSources();
  const citations: AnswerCitation[] = [];
  const numberOf = (citation: AnswerCitation) => {
    const same = (other: AnswerCitation) =>
      other.document_id === citation.document_id && other.page === citation.page && other.quote === citation.quote;
    if (!citations.some(same)) citations.push(citation);
    return citations.findIndex(same) + 1;
  };
  const segments = item.answer.map((segment) => ({ text: segment.text, numbers: segment.citations.map(numberOf) }));

  return (
    <article className="card p-5">
      <h2 className="font-semibold">{item.question}</h2>
      {item.askedBy && <p className="text-xs text-muted">Asked by {item.askedBy}</p>}
      <p className="mt-3 text-sm leading-relaxed whitespace-pre-line">
        {segments.map((segment, i) => (
          <span key={i}>
            {segment.text.trimEnd()}
            {segment.numbers.map((number) => (
              <button
                key={number}
                type="button"
                aria-label={`Open source ${number}`}
                onClick={() => open(citations[number - 1]!)}
                className="mx-0.5 inline-flex min-w-5 items-center justify-center rounded bg-marker px-1 align-text-top text-xs font-semibold text-ink-fixed hover:brightness-95"
              >
                {number}
              </button>
            ))}
            {segment.text.slice(segment.text.trimEnd().length)}
          </span>
        ))}
      </p>
      {citations.length === 0 ? (
        <p className="mt-3 text-sm font-semibold text-amber-800">This answer cites no sources. Don&apos;t rely on it without checking.</p>
      ) : (
        <ol className="mt-4 space-y-1 border-t border-line pt-3 text-xs">
          {citations.map((citation, i) => (
            <li key={i}>
              <button type="button" onClick={() => open(citation)} className="text-left text-muted hover:text-ink">
                <span className="font-semibold text-ink">{i + 1}.</span> {sourceLabel(citation, documents)}
              </button>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}
