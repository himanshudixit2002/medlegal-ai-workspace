import { expect, it } from "vitest";
import { DEMO_CLAIMS, DEMO_DOCUMENTS, DEMO_QUESTIONS } from "@/lib/demo-case";
import { findQuote } from "@/lib/find-quote";
import { findGaps } from "@/lib/gaps";
import { MAX_CASE_CHARS } from "@/lib/limits";
import { SAMPLE_CASES } from "@/lib/samples";

it("has exactly one planted quote that isn't in the records", () => {
  expect(DEMO_CLAIMS.filter((claim) => !claim.grounded).map((claim) => claim.text)).toEqual([
    "The claimant has reached maximum medical improvement",
  ]);
});

it("cites the right page for every other quote", () => {
  for (const claim of DEMO_CLAIMS.filter((item) => item.grounded)) {
    for (const { document_id, page, quote } of claim.sources) {
      const document = DEMO_DOCUMENTS.find((item) => item.id === document_id)!;
      expect(findQuote(document.pages[page - 1]!, quote), quote).not.toBeNull();
    }
  }
});

it("answers demo questions with real quotes", () => {
  for (const { answer } of DEMO_QUESTIONS) {
    for (const { document_id, page, quote } of answer.flatMap((segment) => segment.citations)) {
      const document = DEMO_DOCUMENTS.find((item) => item.id === document_id)!;
      expect(findQuote(document.pages[page - 1]!, quote), quote).not.toBeNull();
    }
  }
});

it("contains one treatment gap", () => {
  const events = DEMO_CLAIMS.filter((claim) => claim.kind === "event").map((claim) => ({
    category: claim.data.category!, date: claim.date_text, endDate: claim.end_date_text,
  }));
  expect(findGaps(events)).toEqual([{ from: "2025-03-05", to: "2025-04-11", days: 37 }]);
});

it("keeps every sample within the case limits and marked as synthetic", () => {
  for (const sample of SAMPLE_CASES) {
    expect(sample.documents.flatMap((document) => document.pages).join("").length).toBeLessThan(MAX_CASE_CHARS);
    for (const document of sample.documents) expect(document.pages[0]).toContain("SYNTHETIC RECORD");
  }
});
