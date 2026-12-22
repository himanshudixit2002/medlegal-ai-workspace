import type { Claim } from "./types";

export interface BillLine {
  claim: Claim;
  provider: string;
  billed: number;
  paid: number;
  /** An earlier line has the same date, service, and amount. */
  duplicateOf: Claim | null;
}

/** Money is added in cents, so that totals are exact. */
const cents = (amount: number) => Math.round(amount * 100);
const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + cents(amount), 0) / 100;

export function readBills(claims: Claim[]): BillLine[] {
  const seen = new Map<string, Claim>();
  return claims
    .filter((claim) => claim.kind === "bill" && claim.status !== "rejected")
    .sort((a, b) => (a.date_text ?? "").localeCompare(b.date_text ?? "") || a.position - b.position)
    .map((claim) => {
      const { provider = "", code, billed = 0, paid = 0 } = claim.data;
      const key = [claim.date_text, provider.toLowerCase(), (code ?? claim.text).toLowerCase(), cents(billed)].join("|");
      const duplicateOf = seen.get(key) ?? null;
      if (!duplicateOf) seen.set(key, claim);
      return { claim, provider: provider || "Provider not stated", billed, paid, duplicateOf };
    });
}

export interface BillTotals {
  billed: number;
  paid: number;
  outstanding: number;
}

export function totalBills(lines: BillLine[]): BillTotals {
  const billed = sum(lines.map((line) => line.billed));
  const paid = sum(lines.map((line) => line.paid));
  return { billed, paid, outstanding: sum([billed, -paid]) };
}

export type BillGrouping = "provider" | "month";

export function groupBills(lines: BillLine[], by: BillGrouping): { key: string; lines: BillLine[] }[] {
  const groups = new Map<string, BillLine[]>();
  for (const line of lines) {
    const key = by === "provider" ? line.provider : /^\d{4}-\d{2}/.exec(line.claim.date_text ?? "")?.[0] ?? "Undated";
    groups.set(key, [...(groups.get(key) ?? []), line]);
  }
  return [...groups].map(([key, items]) => ({ key, lines: items })).sort((a, b) => a.key.localeCompare(b.key));
}
