"use client";

import { useState } from "react";
import { formatRecordDate } from "@/lib/dates";
import type { CaseRow } from "@/lib/types";
import { DOCUMENT_KINDS } from "@/lib/types";
import { PrintButton } from "./print-button";
import { useSources } from "./source";

/** Builds a numbered packet from chosen documents, for an examiner or another party. */
export function PacketView({ kase }: { kase: Pick<CaseRow, "case_code" | "claimant_alias"> }) {
  const { documents } = useSources();
  const available = [...documents].sort((a, b) => (a.document_date ?? "9999").localeCompare(b.document_date ?? "9999"));
  const [chosen, setChosen] = useState<ReadonlySet<string>>(
    () => new Set(available.filter((document) => document.excluded_pages.length < document.pages.length).map((document) => document.id)),
  );

  let nextPage = 1;
  const packet = available
    .filter((document) => chosen.has(document.id))
    .map((document) => {
      const pages = document.pages
        .map((text, index) => ({ text, original: index + 1 }))
        .filter(({ original }) => !document.excluded_pages.includes(original))
        .map((page) => ({ ...page, number: nextPage++ }));
      return { document, pages };
    })
    .filter(({ pages }) => pages.length > 0);
  const total = nextPage - 1;
  const stamp = (number: number) => `${kase.case_code}-${String(number).padStart(4, "0")}`;

  return (
    <div className="space-y-6">
      <div className="card space-y-3 p-5" data-no-print>
        <h2 className="font-bold">Choose what goes in</h2>
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          {available.map((document) => {
            const usable = document.excluded_pages.length < document.pages.length;
            return (
              <li key={document.id}>
                <label className={`flex items-start gap-2 ${usable ? "" : "text-muted"}`}>
                  <input
                    type="checkbox"
                    disabled={!usable}
                    checked={chosen.has(document.id)}
                    onChange={(event) => {
                      const next = new Set(chosen);
                      if (event.target.checked) next.add(document.id);
                      else next.delete(document.id);
                      setChosen(next);
                    }}
                    className="mt-0.5 size-4 accent-petrol"
                  />
                  <span>
                    {document.title}
                    {!usable && " (left out of the case)"}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        <div className="flex flex-wrap items-center gap-3">
          <PrintButton disabled={total === 0} />
          <p className="text-sm text-muted">
            {packet.length} {packet.length === 1 ? "document" : "documents"}, {total} {total === 1 ? "page" : "pages"}. Pages left out of the case
            are never included.
          </p>
        </div>
      </div>

      <article className="space-y-6 print:space-y-0">
        <section className="card p-6 sm:p-10 print:break-after-page print:border-0 print:p-0">
          <h2 className="text-2xl font-bold">Record packet for {kase.case_code}</h2>
          <p className="mt-1">{kase.claimant_alias}. Synthetic data only.</p>
          <table className="mt-6 w-full text-left text-sm">
            <thead className="border-b border-ink">
              <tr className="*:py-2 *:pr-4">
                <th scope="col">Document</th>
                <th scope="col">Type</th>
                <th scope="col">Date</th>
                <th scope="col">Pages</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {packet.map(({ document, pages }) => (
                <tr key={document.id} className="*:py-2 *:pr-4">
                  <td>
                    <a href={`#${stamp(pages[0]!.number)}`} className="link">
                      {document.title}
                    </a>
                  </td>
                  <td>{DOCUMENT_KINDS[document.kind]}</td>
                  <td className="whitespace-nowrap">{formatRecordDate(document.document_date)}</td>
                  <td className="tabular-nums">
                    {pages[0]!.number === pages.at(-1)!.number ? pages[0]!.number : `${pages[0]!.number} to ${pages.at(-1)!.number}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        {packet.flatMap(({ document, pages }) =>
          pages.map(({ text, original, number }) => (
            <section
              key={`${document.id}-${original}`}
              id={stamp(number)}
              className="card scroll-mt-20 p-6 text-sm sm:p-10 print:break-after-page print:border-0 print:p-0"
            >
              <div className="mb-4 flex justify-between gap-4 border-b border-line pb-2 text-xs text-muted">
                <span>
                  {document.title}, page {original}
                </span>
                <span className="tabular-nums">{stamp(number)}</span>
              </div>
              <p className="font-record leading-relaxed wrap-break-word whitespace-pre-wrap">{text}</p>
            </section>
          )),
        )}
      </article>
    </div>
  );
}
