import { describe, expect, it } from "vitest";
import { estimateCost } from "@/lib/ai-cost";
import { monthGrid, shiftMonth, toIcs } from "@/lib/calendar";
import { DEMO_CLAIMS } from "@/lib/demo-case";
import { diffWords } from "@/lib/diff";
import { findMentions } from "@/lib/mentions";
import { assessReadiness } from "@/lib/readiness";
import { suggestTasks } from "@/lib/suggestions";
import type { CaseRow, Claim } from "@/lib/types";

describe("suggestTasks", () => {
  it("covers contradictions, missing records, gaps, and double charges", () => {
    const kinds = suggestTasks(DEMO_CLAIMS, []).map((item) => item.source_key.split(":")[0]);
    expect(kinds).toEqual(["contradiction", "contradiction", "missing", "missing", "gap", "bill"]);
  });

  it("doesn't repeat what was accepted, dismissed, or rejected", () => {
    const [first] = suggestTasks(DEMO_CLAIMS, []);
    expect(suggestTasks(DEMO_CLAIMS, [first!]).map((item) => item.source_key)).not.toContain(first!.source_key);
    expect(suggestTasks(DEMO_CLAIMS.map((claim): Claim => ({ ...claim, status: "rejected" })), [])).toEqual([]);
  });
});

describe("calendar", () => {
  it("covers whole weeks, including leap years and months that need six", () => {
    const february = monthGrid(2028, 2);
    expect([february[0]![0], february.at(-1)!.at(-1)]).toEqual(["2028-01-30", "2028-03-04"]);
    expect(monthGrid(2027, 1)).toHaveLength(6);
    expect(february.flat()).toContain("2028-02-29");
    expect([shiftMonth("2026-12", 1), shiftMonth("2026-01", -1)]).toEqual(["2027-01", "2025-12"]);
  });

  it("writes calendar files with escaped text, all-day dates, and folded lines", () => {
    const ics = toIcs([{ id: "1", date: "2026-12-31", title: `File; reply, ${"é".repeat(60)}`, kind: "deadline", caseId: "c", caseCode: "MLC-1", done: false }], "https://example.com", new Date("2026-12-22T10:00:00Z"));
    expect(ics).toContain("SUMMARY:File\\; reply\\, ");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101");
    expect(ics.split("\r\n").every((line) => Buffer.byteLength(line) <= 75)).toBe(true);
  });
});

describe("assessReadiness", () => {
  const kase = { structured_output: {}, status: "approved" } as unknown as CaseRow;
  it("is only finished when nothing is left", () => {
    const steps = (claims: Claim[], names: string[] = []) =>
      assessReadiness(kase, claims, false, names.map((record_name) => ({ record_name, status: "received" as const })), []).filter((step) => !step.done).map((step) => step.label);
    expect(steps(DEMO_CLAIMS)).toEqual(["Claims checked", "Missing records settled", "Bills free of duplicates"]);
    const checked = DEMO_CLAIMS.filter((claim) => claim.data.paid !== 0).map((claim): Claim => ({ ...claim, status: "verified" }));
    expect(steps(checked, checked.filter((claim) => claim.kind === "missing_record").map((claim) => claim.text))).toEqual([]);
  });
});

describe("diffWords", () => {
  it("rebuilds both versions exactly", () => {
    const [before, after] = ["The claimant fell four feet.\n\nHe was treated.", "The claimant fell six feet.\n\nHe was then treated."];
    const parts = diffWords(before, after);
    const rebuild = (skip: string) => parts.filter((part) => part.type !== skip).map((part) => part.text).join("");
    expect([rebuild("added"), rebuild("removed")]).toEqual([before, after]);
    expect(parts.filter((part) => part.type === "removed").map((part) => part.text)).toEqual(["four"]);
  });

  it("handles empty and identical text", () => {
    expect(diffWords("", "")).toEqual([]);
    expect(diffWords("Same", "Same")).toEqual([{ type: "same", text: "Same" }]);
  });
});

it("estimates cost only for models with a known price", () => {
  expect(estimateCost("claude-sonnet-5-6", 1_000_000, 100_000)).toBe(3);
  expect(estimateCost("something-else", 1, 1)).toBeNull();
});

describe("findMentions", () => {
  const person = (id: string, full_name: string) => ({ id, full_name, email: "" });
  it("prefers the longest name and ignores people without one", () => {
    const people = [person("1", "Ann"), person("2", "Ann Lee"), person("3", "")];
    const ids = (body: string) => findMentions(body, people).map((item) => item.id);
    expect(ids("Hi @ann lee")).toEqual(["2"]);
    expect(ids("@Ann Lee and @Ann")).toEqual(["2", "1"]);
    expect(ids("ann@example.com")).toEqual([]);
  });
});
