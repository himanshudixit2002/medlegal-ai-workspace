import type { CaseDocument, DocumentKind } from "./types";

// Plain text rules, not AI: instant, free, and the same every time. They only suggest.

const KIND_RULES: [DocumentKind, RegExp][] = [
  ["billing", /\b(billing (statement|summary|ledger)|itemized (bill|statement)|amount billed|balance due|invoice)\b/i],
  ["evaluation", /\b(independent medical exam\w*|IME|orthopedic evaluation|record review|qualified medical eval\w*)\b/i],
  ["imaging", /\b(MRI|x-?ray|CT|ultrasound|radiology)\b.*\n[\s\S]*\b(findings|impression)\b/i],
  ["procedure", /\b(procedure note|operative report|epidural steroid injection|arthroscopy performed)\b/i],
  ["therapy", /\b(physical therapy|occupational therapy|chiropractic)\b/i],
  ["incident", /\b(incident report|run sheet|police report|accident report)\b/i],
  ["correspondence", /\b(telephone note|phone note|dear (dr|mr|ms|sir|counsel)|email from)\b/i],
  ["visit", /\b(chief complaint|date of visit|history of present illness|discharge|office visit|assessment and plan)\b/i],
];

const OPENING_CHARS = 250;
const DATE_LABEL = /\bdate(?: and time)? of (?:visit|exam(?:ination)?|evaluation|service|incident|report)\s*:?\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i;
const ANY_DATE = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/;

function toIsoDate(match: RegExpExecArray | null): string | null {
  if (!match) return null;
  const iso = `${match[3]}-${match[1]!.padStart(2, "0")}-${match[2]!.padStart(2, "0")}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
}

/** The first line in capitals is nearly always the facility's letterhead. */
function findProvider(text: string): string | null {
  const line = text
    .split("\n")
    .slice(0, 6)
    .map((value) => value.replace(/\(.*?\)/g, "").split(/\s+-\s+/)[0]!.trim())
    .find((value) => /^[A-Z][A-Z0-9 .,&'-]{5,80}$/.test(value) && !/SYNTHETIC|REPORT|RECORD|WITHOUT|PATIENT|SUMMARY/.test(value));
  return line ? line.toLowerCase().replace(/(^|[\s.-])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase()) : null;
}

/** Suggests a type, date, and provider from a document's title and text. */
export function describeDocument(title: string, pages: string[]): { kind: DocumentKind; date: string | null; provider: string | null } {
  const text = pages.join("\n");
  // The opening says what a document is. Later pages often mention other kinds of record.
  const opening = `${title}\n${text.slice(0, OPENING_CHARS)}`;
  const kind = [opening, text].flatMap((part) => KIND_RULES.find(([, rule]) => rule.test(part))?.[0] ?? [])[0] ?? "other";
  return {
    kind,
    date: toIsoDate(DATE_LABEL.exec(text)) ?? toIsoDate(ANY_DATE.exec(title)) ?? toIsoDate(ANY_DATE.exec(text)),
    provider: findProvider(text),
  };
}

type CheckedDocument = Pick<CaseDocument, "id" | "title" | "pages" | "excluded_pages">;

export interface DuplicatePage {
  documentId: string;
  page: number;
  originalId: string;
  originalPage: number;
  /** 0 to 1. Below 1 the pages differ somewhere, which could be a real amendment. */
  similarity: number;
}

const MIN_WORDS = 20;
const DUPLICATE_SIMILARITY = 0.85;

function phrases(page: string): Set<string> {
  const words = page.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  if (words.length < MIN_WORDS) return new Set();
  return new Set(words.slice(2).map((_, i) => `${words[i]} ${words[i + 1]} ${words[i + 2]}`));
}

/** Finds pages that repeat an earlier page, by the share of three-word phrases in common. */
export function findDuplicatePages(documents: CheckedDocument[]): DuplicatePage[] {
  const seen: { documentId: string; page: number; phrases: Set<string> }[] = [];
  const duplicates: DuplicatePage[] = [];

  for (const document of documents) {
    for (const [index, text] of document.pages.entries()) {
      const current = phrases(text);
      if (current.size === 0) continue;
      let best: { entry: (typeof seen)[number]; similarity: number } | null = null;
      for (const entry of seen) {
        const [small, large] = current.size < entry.phrases.size ? [current, entry.phrases] : [entry.phrases, current];
        if (small.size / large.size < DUPLICATE_SIMILARITY) continue;
        let shared = 0;
        for (const phrase of small) if (large.has(phrase)) shared++;
        const similarity = shared / (small.size + large.size - shared);
        if (similarity >= DUPLICATE_SIMILARITY && similarity > (best?.similarity ?? 0)) best = { entry, similarity };
      }
      if (best) {
        duplicates.push({ documentId: document.id, page: index + 1, originalId: best.entry.documentId, originalPage: best.entry.page, similarity: best.similarity });
      } else {
        seen.push({ documentId: document.id, page: index + 1, phrases: current });
      }
    }
  }
  return duplicates;
}

export interface MisfiledPage {
  documentId: string;
  page: number;
  name: string;
}

const NAMED_PERSON = /\b(?:[Pp]atient|[Cc]laimant|[Ee]xaminee|[Ee]mployee|[Nn]ame)(?: [Nn]ame)?\s*:\s*["“]?([A-Z][A-Za-z'-]+(?:,? [A-Z][A-Za-z'-]+){0,2})/g;

/** Finds pages that name someone other than the claimant. */
export function findMisfiledPages(documents: CheckedDocument[], claimantAlias: string): MisfiledPage[] {
  const tokens = (name: string) => name.toLowerCase().split(/[^a-z'-]+/).filter((word) => word.length > 1);
  const claimant = new Set(tokens(claimantAlias).filter((word) => word !== "claimant" && word !== "patient"));

  const named = documents.flatMap((document) =>
    document.pages.map((text, index) => ({
      documentId: document.id,
      page: index + 1,
      names: [...text.matchAll(NAMED_PERSON)].map((match) => match[1]!),
    })),
  );
  const isClaimant = (name: string) => tokens(name).some((word) => claimant.has(word));
  // If no page uses this alias, the records use another name for the claimant and
  // nothing can be said about any page.
  if (!named.some((page) => page.names.some(isClaimant))) return [];
  return named
    .filter((page) => page.names.length > 0 && !page.names.some(isClaimant))
    .map(({ documentId, page, names }) => ({ documentId, page, name: names[0]! }));
}
