import { readBills } from "./bills";
import type { Claim } from "./types";

export interface ProviderSummary {
  name: string;
  events: number;
  first: string | null;
  last: string | null;
  billed: number;
}

/** Everyone who treated or billed, from the case's events and bills. */
export function summarizeProviders(claims: Claim[]): ProviderSummary[] {
  const providers = new Map<string, ProviderSummary>();
  const get = (name: string) => {
    const key = name.trim().toLowerCase();
    const summary = providers.get(key) ?? { name: name.trim(), events: 0, first: null, last: null, billed: 0 };
    providers.set(key, summary);
    return summary;
  };
  for (const claim of claims) {
    if (claim.kind !== "event" || claim.status === "rejected" || !claim.data.provider) continue;
    const summary = get(claim.data.provider);
    summary.events++;
    const [start, end] = [claim.date_text, claim.end_date_text ?? claim.date_text].map((date) => (/^\d{4}/.test(date ?? "") ? date! : null));
    if (start && (!summary.first || start < summary.first)) summary.first = start;
    if (end && (!summary.last || end > summary.last)) summary.last = end;
  }
  for (const line of readBills(claims)) {
    if (line.claim.data.provider && !line.duplicateOf) {
      const summary = get(line.claim.data.provider);
      summary.billed = Math.round((summary.billed + line.billed) * 100) / 100;
    }
  }
  return [...providers.values()].sort((a, b) => (a.first ?? "9999").localeCompare(b.first ?? "9999"));
}
