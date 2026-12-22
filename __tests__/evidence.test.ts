import { describe, expect, it } from "vitest";
import { formatRecordDate, isRecordDate, toDay } from "@/lib/dates";
import { findQuote, locateQuote, type SourceDocument } from "@/lib/find-quote";

const documents: SourceDocument[] = [
  { id: "a", title: "Clinic note", pages: ["First page text here.", "Claimant felt a “pop” in the\n low back."] },
  { id: "b", title: "MRI", pages: ["MRI on 04/11/2025 showed a high–grade tear."] },
];

describe("findQuote", () => {
  it("ignores case, line breaks, and typographic quotes and dashes", () => {
    const page = documents[0]!.pages[1]!;
    const range = findQuote(page, 'claimant felt a "pop" in the low back');
    expect(range && page.slice(range.start, range.end)).toBe("Claimant felt a “pop” in the\n low back");
    expect(findQuote(documents[1]!.pages[0]!, "a high-grade tear")).not.toBeNull();
  });

  it("treats regex characters as plain text", () => {
    expect(findQuote("Strength 4-/5 (right).", "Strength 4-/5 (right)")).not.toBeNull();
    expect(findQuote("Strength 4 5", "Strength .* 5")).toBeNull();
  });

  it("rejects quotes too short to prove anything", () => {
    expect(findQuote("First page text here.", "page")).toBeNull();
    expect(findQuote("First page text here.", "")).toBeNull();
  });
});

describe("locateQuote", () => {
  it("corrects a wrong page or document", () => {
    expect(locateQuote(documents, { document: 1, page: 1, quote: "in the low back" })).toMatchObject({ document_id: "a", page: 2, found: true });
    expect(locateQuote(documents, { document: 9, page: 4, quote: "MRI on 04/11/2025" })).toMatchObject({ document_id: "b", page: 1, found: true });
  });

  it("flags a quote that isn't in the records", () => {
    expect(locateQuote(documents, { document: 1, page: 99, quote: "an invented quotation" })).toMatchObject({ document_id: "a", page: 1, found: false });
    expect(locateQuote(documents, { document: 9, page: 1, quote: "an invented quotation" })).toMatchObject({ document_id: null, found: false });
  });
});

describe("dates", () => {
  it("accepts partial dates and rejects impossible ones", () => {
    expect(["2025", "2025-03", "2025-03-04", "2024-02-29"].every(isRecordDate)).toBe(true);
    expect(["2025-02-29", "2025-13", "03/04/2025", "Undated"].some(isRecordDate)).toBe(false);
  });

  it("only gives a day number to full dates", () => {
    expect(toDay("2025-03")).toBeNull();
    expect(toDay("2025-03-05")! - toDay("2025-03-04")!).toBe(1);
  });

  it("formats at the precision given", () => {
    expect(["2025", "2025-03", "2025-03-04", null].map(formatRecordDate)).toEqual(["2025", "Mar 2025", "Mar 4, 2025", "Undated"]);
  });
});
