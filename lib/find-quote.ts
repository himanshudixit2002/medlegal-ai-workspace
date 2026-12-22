export interface TextRange {
  start: number;
  end: number;
}

/** Finds a quoted passage in the notes, ignoring case and differences in whitespace. */
export function findQuote(notes: string, quote: string): TextRange | null {
  const words = quote
    .trim()
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (words.length === 0) return null;

  const match = new RegExp(words.join("\\s+"), "i").exec(notes);
  return match && { start: match.index, end: match.index + match[0].length };
}
