import { locateQuote, type ClaimSource, type SourceDocument } from "../find-quote";
import type { ClaimData, ClaimKind } from "../types";
import type { CaseExtraction } from "./schema";

/** A claim as sent to apply_ai_run() in supabase/schema.sql. */
export interface NewClaim {
  kind: ClaimKind;
  text: string;
  date_text: string | null;
  end_date_text: string | null;
  data: ClaimData;
  sources: ClaimSource[];
  grounded: boolean;
}

/** Splits Claude's output into individually checkable claims and looks up every quote. */
export function buildClaims(extraction: CaseExtraction, documents: SourceDocument[]): NewClaim[] {
  const claim = (
    kind: ClaimKind,
    text: string,
    sources: ClaimSource[],
    data: ClaimData = {},
    dates: { date?: string; endDate?: string | null } = {},
  ): NewClaim => ({
    kind,
    text,
    date_text: dates.date ?? null,
    end_date_text: dates.endDate ?? null,
    data,
    sources,
    grounded: sources.every((source) => source.found),
  });

  return [
    ...extraction.timeline.map((item) =>
      claim("event", item.event, [locateQuote(documents, item)], { category: item.category }, {
        date: item.date,
        endDate: item.end_date,
      }),
    ),
    ...extraction.key_findings.map((item) =>
      claim("finding", item.finding, [locateQuote(documents, item)], { stance: item.stance }),
    ),
    ...extraction.contradictions.map((item) =>
      claim("contradiction", item.issue, [
        { ...locateQuote(documents, item.first), says: item.first.says },
        { ...locateQuote(documents, item.second), says: item.second.says },
      ]),
    ),
    ...extraction.missing_records.map((item) =>
      claim("missing_record", item.record, [locateQuote(documents, item)], { why: item.why_it_matters }),
    ),
  ];
}
