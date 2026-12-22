import { inflateRawSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { DEMO_CLAIMS, DEMO_DOCUMENTS, DEMO_SUMMARY } from "@/lib/demo-case";
import { checkDraft, tokenize } from "@/lib/draft-check";
import type { CaseRow, Claim } from "@/lib/types";

vi.mock("server-only", () => ({}));
const { reportDocx, draftDocx, EXPORT_SECTIONS } = await import("@/lib/docx");
const { renderClaims } = await import("@/lib/ai/draft");

const accepted: Claim[] = DEMO_CLAIMS.map((claim) => ({ ...claim, status: claim.grounded ? "verified" : "rejected" }));
const rejected = accepted.find((claim) => claim.status === "rejected")!;

describe("checkDraft", () => {
  it("catches invented and rejected citations, blanks, and uncited figures", () => {
    const check = checkDraft(
      `## Facts\nHe fell on 03/04/2025 [1].\n\nHe reached MMI [${rejected.position}] and [999].\n\nBills total $5,788.\n\nWe demand {{amount}} by {{date}}. {{amount}}\n\nThank you.`,
      accepted,
    );
    expect(check.badCitations).toEqual([rejected.position, 999]);
    expect(check.placeholders).toEqual(["amount", "date"]);
    expect(check.uncited).toEqual(["Bills total $5,788."]);
  });

  it("passes a clean draft", () => {
    expect(checkDraft("## 2025 facts\nHe fell on 03/04/2025 [1][2].", accepted)).toEqual({ badCitations: [], placeholders: [], uncited: [] });
  });
});

it("splits text, citations, and placeholders", () => {
  expect(tokenize("Fell [1]. Pay {{amount}}")).toEqual([
    { type: "text", text: "Fell " }, { type: "citation", number: 1 }, { type: "text", text: ". Pay " }, { type: "placeholder", text: "amount" },
  ]);
});

it("only shows Claude claims that a person accepted", () => {
  const prompt = renderClaims(accepted);
  expect(prompt).toContain("[1] event: Fell from an extension ladder");
  expect(prompt).not.toContain(rejected.text);
  expect(renderClaims(DEMO_CLAIMS)).toBe("");
});

/** Reads word/document.xml out of the .docx zip. */
function documentXml(file: Buffer): string {
  const name = "word/document.xml";
  const directory = file.lastIndexOf(name);
  const entry = directory - 46;
  const [compressed, offset] = [file.readUInt32LE(entry + 20), file.readUInt32LE(entry + 42)];
  const start = offset + 30 + file.readUInt16LE(offset + 26) + file.readUInt16LE(offset + 28);
  return inflateRawSync(file.subarray(start, start + compressed)).toString("utf8");
}

describe("Word export", () => {
  const kase = { case_code: "MLC-1", claimant_alias: "Claimant Alder", specialty: "Orthopedics", summary: DEMO_SUMMARY, status: "ai_drafted", incident_date: "2025-03-04" } as CaseRow;

  it("includes chosen sections and leaves rejected claims out", async () => {
    const all = documentXml(await reportDocx({ kase, claims: accepted, documents: DEMO_DOCUMENTS, approver: null, sections: [...EXPORT_SECTIONS], sort: "date", quotes: true }));
    for (const text of ["Draft. Not approved.", "Chronology", "Medical expenses", "possible duplicate", "Total billed $5,788.00", "Missing records"]) expect(all).toContain(text);
    expect(all).not.toContain(rejected.text);
    const some = documentXml(await reportDocx({ kase, claims: accepted, documents: DEMO_DOCUMENTS, approver: null, sections: ["summary"], sort: "date", quotes: false }));
    expect(some).not.toContain("Chronology");
  });

  it("highlights blanks and lists the claims a draft cites", async () => {
    const xml = documentXml(await draftDocx("Memo", "## Facts\nHe fell [1].\nWe demand {{amount}}.", accepted, DEMO_DOCUMENTS));
    expect(xml).toContain("[amount]");
    expect(xml).toContain("yellow");
    expect(xml).toContain("1. Fell from an extension ladder at work");
  });
});
