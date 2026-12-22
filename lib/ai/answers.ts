import type { SourceDocument } from "../find-quote";

export interface AnswerCitation {
  document_id: string;
  page: number;
  quote: string;
}

export interface AnswerSegment {
  text: string;
  citations: AnswerCitation[];
}

const PAGE_BREAK = "\n\n";

/** Citations point into one string per document, so pages are joined in a known way. */
export const joinPages = (document: SourceDocument) => document.pages.join(PAGE_BREAK);

/** Turns a character position in joinPages() text back into a page and an exact quote. */
export function locateCitation(document: SourceDocument, citedText: string, startIndex: number): AnswerCitation {
  const text = joinPages(document);
  // The API counts characters and JavaScript counts UTF-16 units, so the index can be
  // slightly off. Searching for the text corrects it.
  const nearby = text.indexOf(citedText, Math.max(0, startIndex - 1000));
  const lead = citedText.length - citedText.trimStart().length;
  const position = (nearby >= 0 ? nearby : startIndex) + lead;

  let pageStart = 0;
  for (const [index, page] of document.pages.entries()) {
    const pageEnd = pageStart + page.length;
    if (position < pageEnd || index === document.pages.length - 1) {
      // A citation can run onto the next page. Keep the part on this one.
      const quote = citedText.trim().slice(0, Math.max(0, pageEnd - position)).trim();
      return { document_id: document.id, page: index + 1, quote: quote || citedText.trim() };
    }
    pageStart = pageEnd + PAGE_BREAK.length;
  }
  return { document_id: document.id, page: 1, quote: citedText.trim() };
}
