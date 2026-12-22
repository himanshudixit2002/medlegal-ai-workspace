import { locateQuote, withoutExcludedPages, type ClaimSource, type SourceDocument } from "../find-quote";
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
  // A quote on a page that was left out doesn't count as support.
  const searchable = withoutExcludedPages(documents);
  const find = (item: { document: number; page: number; quote: string }) => locateQuote(searchable, item);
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
      claim("event", item.event, [find(item)], { category: item.category, provider: item.provider || undefined }, {
        date: item.date,
        endDate: item.end_date,
      }),
    ),
    ...extraction.key_findings.map((item) =>
      claim("finding", item.finding, [find(item)], { stance: item.stance }),
    ),
    ...extraction.contradictions.map((item) =>
      claim("contradiction", item.issue, [
        { ...find(item.first), says: item.first.says },
        { ...find(item.second), says: item.second.says },
      ]),
    ),
    ...extraction.missing_records.map((item) =>
      claim("missing_record", item.record, [find(item)], { why: item.why_it_matters }),
    ),
    ...extraction.diagnoses.map((item) =>
      claim("diagnosis", item.diagnosis, [find(item)], {
        code: item.code || undefined,
        body_region: item.body_region,
        pre_existing: item.pre_existing,
      }),
    ),
    ...extraction.medications.map((item) =>
      claim("medication", item.medication, [find(item)], { dose: item.dose || undefined, why: item.reason || undefined }),
    ),
    ...extraction.work_status.map((item) =>
      claim(
        "work_status",
        item.restrictions || { full: "Full duty", restricted: "Restricted duty", off: "Off work" }[item.capacity],
        [find(item)],
        { capacity: item.capacity },
        { date: item.date, endDate: item.end_date },
      ),
    ),
    ...extraction.bills.map((item) =>
      claim(
        "bill",
        item.service,
        [find(item)],
        { code: item.code || undefined, provider: item.provider || undefined, billed: item.billed, paid: item.paid },
        { date: item.date },
      ),
    ),
  ];
}
