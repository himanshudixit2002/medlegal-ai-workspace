import { describe, expect, it } from "vitest";
import { joinPages, locateCitation } from "@/lib/ai/answers";
import { formatRecordDate, isRecordDate, toDay } from "@/lib/dates";
import { findQuote, locateQuote, type SourceDocument } from "@/lib/find-quote";
import { findGaps, type GapEvent } from "@/lib/gaps";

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

describe("locateCitation", () => {
  const text = joinPages(documents[0]!);

  it("maps a position to its page", () => {
    const quote = "Claimant felt a “pop”";
    expect(locateCitation(documents[0]!, `\n${quote}`, text.indexOf(quote) - 1)).toEqual({ document_id: "a", page: 2, quote });
  });

  it("recovers when the index is off", () => {
    expect(locateCitation(documents[0]!, "low back.", 3).page).toBe(2);
  });

  it("keeps only the first page's part of a citation that crosses pages", () => {
    expect(locateCitation(documents[0]!, "text here.\n\nClaimant felt", text.indexOf("text here"))).toEqual({
      document_id: "a", page: 1, quote: "text here.",
    });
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

describe("findGaps", () => {
  const event = (category: GapEvent["category"], date: string | null, endDate: string | null = null) => ({ category, date, endDate });

  it("counts from the injury, in date order", () => {
    expect(findGaps([event("visit", "2025-03-01"), event("injury", "2025-01-01")])).toEqual([{ from: "2025-01-01", to: "2025-03-01", days: 59 }]);
  });

  it("needs more than 30 days", () => {
    expect(findGaps([event("visit", "2025-01-01"), event("visit", "2025-01-31")])).toEqual([]);
    expect(findGaps([event("visit", "2025-01-01"), event("visit", "2025-02-01")])).toHaveLength(1);
  });

  it("treats a course of therapy as continuous care, even with a visit inside it", () => {
    expect(findGaps([
      event("therapy", "2025-01-01", "2025-04-01"), event("visit", "2025-01-10"), event("visit", "2025-04-20"),
    ])).toEqual([]);
  });

  it("ignores evaluations, partial dates, and undated events", () => {
    expect(findGaps([
      event("visit", "2025-01-01"), event("evaluation", "2025-01-20"), event("visit", "2025-01"), event("visit", null), event("visit", "2025-02-15"),
    ])).toEqual([{ from: "2025-01-01", to: "2025-02-15", days: 45 }]);
    expect(findGaps([])).toEqual([]);
  });
});
