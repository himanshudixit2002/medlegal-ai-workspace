export interface TextRange {
  start: number;
  end: number;
}

export interface SourceDocument {
  id: string;
  title: string;
  pages: string[];
  /** Pages left out of the analysis, counted from 1. */
  excluded_pages?: number[];
}

export interface ClaimSource {
  document_id: string | null;
  page: number;
  quote: string;
  found: boolean;
  /** For contradictions: what this source says. */
  says?: string;
}

/** Blanks the pages that were left out. Page numbers stay the same. */
export function withoutExcludedPages<T extends SourceDocument>(documents: T[]): T[] {
  return documents.map((document) => ({
    ...document,
    pages: document.pages.map((page, index) => (document.excluded_pages?.includes(index + 1) ? "" : page)),
  }));
}

const LOOKALIKES: [RegExp, string][] = [
  [/["“”]/g, '["“”]'],
  [/['‘’]/g, "['‘’]"],
  [/\\?[-–—]/g, "[-–—]"],
];

/** Finds a quoted passage, ignoring case, whitespace, and typographic quotes and dashes. */
export function findQuote(text: string, quote: string): TextRange | null {
  const words = quote.trim().replace(/^["“”]+|["“”]+$/g, "").split(/\s+/).filter(Boolean);
  // A word or two would match almost anywhere and prove nothing.
  if (words.length < 3 && words.join(" ").length < 12) return null;

  const pattern = words
    .map((word) => {
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return LOOKALIKES.reduce((result, [from, to]) => result.replace(from, to), escaped);
    })
    .join("\\s+");
  const match = new RegExp(pattern, "i").exec(text);
  return match && { start: match.index, end: match.index + match[0].length };
}

/**
 * Finds a quote in the records, trying the cited page first, then the rest of that
 * document, then the other documents. `document` and `page` count from 1.
 */
export function locateQuote(
  documents: SourceDocument[],
  cited: { document: number; page: number; quote: string },
): ClaimSource {
  const { quote } = cited;
  const citedDocument = documents[cited.document - 1];
  const inOrder = citedDocument
    ? [citedDocument, ...documents.filter((document) => document !== citedDocument)]
    : documents;

  if (citedDocument?.pages[cited.page - 1] && findQuote(citedDocument.pages[cited.page - 1]!, quote)) {
    return { document_id: citedDocument.id, page: cited.page, quote, found: true };
  }
  for (const document of inOrder) {
    const index = document.pages.findIndex((page) => findQuote(page, quote));
    if (index >= 0) return { document_id: document.id, page: index + 1, quote, found: true };
  }
  const pageExists = citedDocument?.pages[cited.page - 1] !== undefined;
  return { document_id: citedDocument?.id ?? null, page: pageExists ? cited.page : 1, quote, found: false };
}
