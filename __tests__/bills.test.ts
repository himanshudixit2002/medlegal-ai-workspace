import { expect, it } from "vitest";
import { groupBills, readBills, totalBills } from "@/lib/bills";
import { toCsv } from "@/lib/csv";
import { DEMO_CLAIMS } from "@/lib/demo-case";
import { summarizeProviders } from "@/lib/providers";
import type { Claim } from "@/lib/types";

const bill = (over: Partial<Claim>): Claim => ({ ...DEMO_CLAIMS.find((claim) => claim.kind === "bill")!, ...over });

it("finds the MRI that was billed twice, and totals without it", () => {
  const lines = readBills(DEMO_CLAIMS);
  const duplicates = lines.filter((line) => line.duplicateOf);
  expect(duplicates).toHaveLength(1);
  expect(duplicates[0]).toMatchObject({ billed: 1850, paid: 0 });
  expect(totalBills(lines.filter((line) => !line.duplicateOf))).toEqual({ billed: 5788, paid: 3050.5, outstanding: 2737.5 });
});

it("adds money exactly", () => {
  const lines = readBills([0.1, 0.2, 0.7].map((billed, i) => bill({ id: `${i}`, data: { billed, paid: 0 } })));
  expect(totalBills(lines).billed).toBe(1);
});

it("leaves rejected bills out and groups the rest", () => {
  const lines = readBills([bill({ id: "a" }), bill({ id: "b", status: "rejected" }), bill({ id: "c", date_text: "Undated", data: { billed: 5 } })]);
  expect(lines).toHaveLength(2);
  expect(groupBills(lines, "month").map((group) => group.key)).toEqual(["2025-03", "Undated"]);
});

it("summarizes providers from events and bills, ignoring case", () => {
  const summary = summarizeProviders(DEMO_CLAIMS);
  expect(summary.find((item) => item.name === "Larkspur Imaging Center")).toEqual({
    name: "Larkspur Imaging Center", events: 1, first: "2025-04-11", last: "2025-04-11", billed: 1850,
  });
  expect(summary.find((item) => item.name === "Harbor Street Physical Therapy")).toMatchObject({ first: "2025-04-28", last: "2025-06-20" });
});

it("quotes CSV cells and stops spreadsheets running them as formulas", () => {
  expect(toCsv(["A", "B"], [['Say "hi", now', "=HYPERLINK(1)"], [null, -5]])).toBe('\uFEFFA,B\r\n"Say ""hi"", now",\'=HYPERLINK(1)\r\n,-5\r\n');
});
