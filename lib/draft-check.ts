import type { Claim, DraftKind } from "./types";

export const DRAFT_KINDS: Record<DraftKind, { label: string; description: string }> = {
  case_memo: { label: "Case memo", description: "A short briefing: facts, evidence each way, open questions" },
  examiner_letter: { label: "Letter to the examiner", description: "Background and specific questions for an IME" },
  deposition_outline: { label: "Deposition outline", description: "Questions by topic, built around contradictions and gaps" },
  demand_letter: { label: "Demand letter", description: "Liability, treatment, and billed amounts. The figure you ask for is left blank" },
};

export const isAccepted = (claim: Claim) => claim.status === "verified" || claim.status === "corrected";

const CITATION = /\[(\d{1,4})\]/g;
const PLACEHOLDER = /\{\{([^{}\n]{1,120})\}\}/g;

export interface DraftCheck {
  /** Cited numbers that aren't accepted claims: invented, rejected, or not checked yet. */
  badCitations: number[];
  placeholders: string[];
  /** Paragraphs with a date, number, or amount but no citation. */
  uncited: string[];
}

/** Checks a draft against the claims a person has accepted. Runs on every edit. */
export function checkDraft(body: string, claims: Claim[]): DraftCheck {
  const accepted = new Set(claims.filter(isAccepted).map((claim) => claim.position));
  const cited = new Set([...body.matchAll(CITATION)].map((match) => Number(match[1])));
  const paragraphs = body.split(/\n\s*\n|\n(?=## )/).map((part) => part.trim());
  return {
    badCitations: [...cited].filter((number) => !accepted.has(number)).sort((a, b) => a - b),
    placeholders: [...new Set([...body.matchAll(PLACEHOLDER)].map((match) => match[1]!.trim()))],
    uncited: paragraphs.filter((part) => {
      const text = part.replace(/^## .*$/m, "").replace(PLACEHOLDER, "");
      return /\d/.test(text) && !/\[\d{1,4}\]/.test(text);
    }),
  };
}

export type DraftToken = { type: "text"; text: string } | { type: "citation"; number: number } | { type: "placeholder"; text: string };

/** Splits a line into text, citations, and placeholders for display and export. */
export function tokenize(line: string): DraftToken[] {
  const tokens: DraftToken[] = [];
  let last = 0;
  for (const match of line.matchAll(/\[(\d{1,4})\]|\{\{([^{}\n]{1,120})\}\}/g)) {
    if (match.index > last) tokens.push({ type: "text", text: line.slice(last, match.index) });
    tokens.push(match[1] ? { type: "citation", number: Number(match[1]) } : { type: "placeholder", text: match[2]!.trim() });
    last = match.index + match[0].length;
  }
  if (last < line.length) tokens.push({ type: "text", text: line.slice(last) });
  return tokens;
}
