import { describe, expect, it } from "vitest";
import { renderRecords } from "@/lib/ai/prompts";
import { describeDocument, findDuplicatePages, findMisfiledPages } from "@/lib/record-checks";
import { SAMPLE_CASES } from "@/lib/samples";

const documents = SAMPLE_CASES[0]!.documents.map((document, i) => ({ ...document, id: `d${i + 1}`, excluded_pages: [] as number[] }));

describe("describeDocument", () => {
  it("sorts every sample document into the right type", () => {
    const wrong = SAMPLE_CASES.flatMap((sample) => sample.documents)
      .map((document) => ({ title: document.title, expected: document.kind, actual: describeDocument(document.title, document.pages).kind }))
      .filter(({ expected, actual }) => expected !== actual);
    expect(wrong).toEqual([]);
  });

  it("reads the date and letterhead", () => {
    expect(describeDocument(documents[0]!.title, documents[0]!.pages)).toEqual({ kind: "visit", date: "2025-03-05", provider: "Northgate Urgent Care" });
    expect(describeDocument("Notes", ["No useful details here."])).toEqual({ kind: "other", date: null, provider: null });
    expect(describeDocument("Seen 02/31/2025", [""]).date).toBeNull();
  });
});

describe("findDuplicatePages", () => {
  it("finds the fax copy and says it isn't identical", () => {
    const [duplicate, ...rest] = findDuplicatePages(documents);
    expect(rest).toEqual([]);
    expect(duplicate).toMatchObject({ documentId: "d6", page: 1, originalId: "d2", originalPage: 1 });
    expect(duplicate!.similarity).toBeGreaterThan(0.85);
    expect(duplicate!.similarity).toBeLessThan(1);
  });

  it("doesn't match short pages or pages on the same subject", () => {
    const page = (text: string, i: number) => ({ id: `p${i}`, title: "", pages: [text], excluded_pages: [] });
    expect(findDuplicatePages(["Signature page", "Signature page"].map(page))).toEqual([]);
  });
});

describe("findMisfiledPages", () => {
  it("finds the page that names someone else", () => {
    expect(findMisfiledPages(documents, "Claimant Alder")).toEqual([{ documentId: "d3", page: 2, name: "Dogwood" }]);
  });

  it("says nothing when the records never use the alias", () => {
    expect(findMisfiledPages(documents, "J. Smith")).toEqual([]);
  });
});

it("leaves excluded pages out of the prompt without renumbering the rest", () => {
  const prompt = renderRecords([{ id: "a", title: "A", pages: ["one", "two", "three"], excluded_pages: [1, 2] }, { id: "b", title: "B", pages: ["gone"], excluded_pages: [1] }]);
  expect(prompt).toContain('<page number="3">\nthree');
  expect(prompt).not.toMatch(/one|two|gone/);
});
