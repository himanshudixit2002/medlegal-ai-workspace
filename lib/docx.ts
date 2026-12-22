import "server-only";
import {
  AlignmentType, BorderStyle, Document, Footer, HeadingLevel, Packer, PageNumber, Paragraph, Table, TableCell, TableRow, TextRun, WidthType,
} from "docx";
import { CLAIM_STATUS_LABELS, claimContext } from "@/components/claim-content";
import { sourceLabel } from "@/components/source-label";
import { readBills, totalBills } from "./bills";
import { formatRecordDate, formatRecordRange } from "./dates";
import { tokenize } from "./draft-check";
import { formatDateTime, formatMoney } from "./format";
import type { CaseDocument, CaseRow, Claim } from "./types";

const FONT = "Calibri";
const text = (value: string, options: { bold?: boolean; italics?: boolean; color?: string; highlight?: "yellow"; size?: number } = {}) =>
  new TextRun({ text: value, font: FONT, size: 22, ...options });
const paragraph = (children: TextRun[], after = 120) => new Paragraph({ children, spacing: { after } });
const heading = (value: string, level: (typeof HeadingLevel)[keyof typeof HeadingLevel] = HeadingLevel.HEADING_2) =>
  new Paragraph({ heading: level, spacing: { before: 280, after: 120 }, children: [new TextRun({ text: value, font: FONT, bold: true, color: "14253A" })] });

const HAIRLINE = { style: BorderStyle.SINGLE, size: 4, color: "CFD8E1" };
const NONE = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };

function table(header: string[], rows: string[][], widths: number[], rightAligned: number[] = []): Table {
  const row = (cells: string[], isHeader: boolean) =>
    new TableRow({
      tableHeader: isHeader,
      cantSplit: true,
      children: cells.map(
        (value, i) =>
          new TableCell({
            width: { size: widths[i]!, type: WidthType.PERCENTAGE },
            margins: { top: 60, bottom: 60, left: 80, right: 80 },
            borders: { top: NONE, left: NONE, right: NONE, bottom: HAIRLINE },
            children: [
              new Paragraph({
                alignment: rightAligned.includes(i) ? AlignmentType.RIGHT : AlignmentType.LEFT,
                children: [text(value, { bold: isHeader, size: 19 })],
              }),
            ],
          }),
      ),
    });
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [row(header, true), ...rows.map((cells) => row(cells, false))] });
}

function pack(title: string, children: (Paragraph | Table)[]): Promise<Buffer> {
  const footer = new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          text(`${title}. Synthetic data only. Page `, { size: 16, color: "52637A" }),
          new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: "52637A" }),
        ],
      }),
    ],
  });
  return Packer.toBuffer(new Document({ title, creator: "MedLegal AI Workspace", sections: [{ footers: { default: footer }, children }] }));
}

export const EXPORT_SECTIONS = ["summary", "timeline", "findings", "contradictions", "medical", "bills", "missing", "documents"] as const;
export type ExportSection = (typeof EXPORT_SECTIONS)[number];

export interface ReportExport {
  kase: CaseRow;
  claims: Claim[];
  documents: CaseDocument[];
  approver: string | null;
  sections: ExportSection[];
  sort: "date" | "provider";
  quotes: boolean;
}

/** The chronology and findings as an editable Word file. Rejected claims are left out. */
export function reportDocx({ kase, claims, documents, approver, sections, sort, quotes }: ReportExport): Promise<Buffer> {
  const accepted = claims.filter((claim) => claim.status !== "rejected");
  const of = (kind: Claim["kind"]) => accepted.filter((claim) => claim.kind === kind);
  const source = (claim: Claim) =>
    claim.sources
      .map((item) => (item.found ? `${sourceLabel(item, documents)}${quotes ? `: “${item.quote}”` : ""}` : "Quote not found in the records"))
      .join("\n");
  const list = (items: Claim[]) =>
    items.flatMap((claim) => [
      paragraph([text(claim.text, { bold: true }), text(` (${claimContext(claim)}, ${CLAIM_STATUS_LABELS[claim.status].toLowerCase()})`, { color: "52637A" })], 40),
      paragraph([text(source(claim), { italics: true, size: 19, color: "52637A" })], 140),
    ]);
  const section = (name: ExportSection, title: string, items: (Paragraph | Table)[]) =>
    sections.includes(name) && items.length > 0 ? [heading(title), ...items] : [];

  const events = of("event").sort((a, b) => {
    const byDate = (a.date_text ?? "9999").localeCompare(b.date_text ?? "9999");
    return sort === "provider" ? (a.data.provider ?? "\uffff").localeCompare(b.data.provider ?? "\uffff") || byDate : byDate;
  });
  const bills = readBills(accepted);
  const totals = totalBills(bills.filter((line) => !line.duplicateOf));

  return pack(`Case report ${kase.case_code}`, [
    heading(`Case report ${kase.case_code}`, HeadingLevel.HEADING_1),
    paragraph([text(`${kase.claimant_alias}, ${kase.specialty}${kase.incident_date ? `. Incident ${formatRecordDate(kase.incident_date)}` : ""}`)]),
    paragraph([
      text(
        kase.status === "approved" ? `Approved by ${approver ?? "a reviewer"} on ${formatDateTime(kase.approved_at!)}` : "Draft. Not approved.",
        { bold: true },
      ),
    ]),
    ...section("summary", "Summary", (kase.summary ?? "").split(/\n\s*\n/).filter(Boolean).map((part) => paragraph([text(part)]))),
    ...section(
      "timeline",
      "Chronology",
      events.length === 0
        ? []
        : [
            table(
              ["Date", "Event", "Provider", "Source"],
              events.map((claim) => [formatRecordRange(claim.date_text, claim.end_date_text), claim.text, claim.data.provider ?? "", source(claim)]),
              [16, 38, 18, 28],
            ),
          ],
    ),
    ...section("findings", "Key findings", list(of("finding"))),
    ...section(
      "contradictions",
      "Contradictions",
      of("contradiction").flatMap((claim) => [
        paragraph([text(claim.text, { bold: true })], 40),
        ...claim.sources.map((item) => paragraph([text(`${item.says ?? ""} `), text(`(${sourceLabel(item, documents)}: “${item.quote}”)`, { italics: true, size: 19, color: "52637A" })], 80)),
      ]),
    ),
    ...section("medical", "Diagnoses, medications, and work capacity", list([...of("diagnosis"), ...of("medication"), ...of("work_status")])),
    ...section(
      "bills",
      "Medical expenses",
      bills.length === 0
        ? []
        : [
            table(
              ["Date", "Provider", "Service", "Billed", "Paid"],
              bills.map((line) => [
                formatRecordDate(line.claim.date_text), line.provider,
                `${line.claim.text}${line.duplicateOf ? " (possible duplicate, not in the totals)" : ""}`, formatMoney(line.billed), formatMoney(line.paid),
              ]),
              [15, 27, 32, 13, 13],
              [3, 4],
            ),
            paragraph([text(`Total billed ${formatMoney(totals.billed)}, paid ${formatMoney(totals.paid)}, outstanding ${formatMoney(totals.outstanding)}`, { bold: true })]),
          ],
    ),
    ...section("missing", "Missing records", list(of("missing_record"))),
    ...section(
      "documents",
      "Documents reviewed",
      documents.filter((document) => document.excluded_pages.length < document.pages.length)
        .map((document, i) => paragraph([text(`${i + 1}. ${document.title}`), text(`  SHA-256 ${document.fingerprint}`, { size: 14, color: "52637A" })], 60)),
    ),
  ]);
}

/** A draft as a Word file. Placeholders are highlighted and cited claims are listed at the end. */
export function draftDocx(title: string, body: string, claims: Claim[], documents: CaseDocument[]): Promise<Buffer> {
  const byNumber = new Map(claims.map((claim) => [claim.position, claim]));
  const cited = new Set<number>();
  const lines = body.split("\n").map((line) => {
    if (line.startsWith("## ")) return heading(line.slice(3));
    return paragraph(
      tokenize(line).map((token) => {
        if (token.type === "text") return text(token.text);
        if (token.type === "placeholder") return text(`[${token.text}]`, { bold: true, highlight: "yellow" });
        cited.add(token.number);
        return new TextRun({ text: String(token.number), font: FONT, size: 22, superScript: true });
      }),
      line.trim() ? 80 : 40,
    );
  });
  const sources = [...cited].sort((a, b) => a - b).flatMap((number) => {
    const claim = byNumber.get(number);
    return claim ? [paragraph([text(`${number}. ${claim.text}. ${claim.sources.map((item) => sourceLabel(item, documents)).join("; ")}`, { size: 18 })], 40)] : [];
  });
  return pack(title, [heading(title, HeadingLevel.HEADING_1), ...lines, ...(sources.length > 0 ? [heading("Sources"), ...sources] : [])]);
}

export function docxResponse(name: string, file: Buffer): Response {
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${name.replace(/[^\w.-]+/g, "-")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
