import { z } from "zod";
import { isRecordDate } from "../dates";

export const CONFIDENCE_THRESHOLD = 0.75;

export const EVENT_CATEGORIES = [
  "injury", "visit", "imaging", "procedure", "therapy", "medication", "evaluation", "work_status", "other",
] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export const STANCES = ["supports", "challenges", "neutral"] as const;
export type Stance = (typeof STANCES)[number];

const text = z.string().min(1);
const recordDate = z.string().refine((value) => value === "Undated" || isRecordDate(value), {
  error: 'Use YYYY-MM-DD, YYYY-MM, YYYY, or "Undated", and only real dates',
});

// Every item ends with a short number on purpose. Claude models after 5.5 can end an
// array early when an item's last property is long free text.
const source = { quote: text, document: z.number(), page: z.number() };

export const CaseExtractionSchema = z.strictObject({
  specialty: text,
  urgency: z.enum(["low", "medium", "high"]),
  timeline: z.array(
    z.strictObject({
      event: text,
      category: z.enum(EVENT_CATEGORIES),
      date: recordDate,
      end_date: recordDate.nullable(),
      ...source,
    }),
  ),
  key_findings: z.array(z.strictObject({ finding: text, stance: z.enum(STANCES), ...source })),
  contradictions: z.array(
    z.strictObject({
      issue: text,
      first: z.strictObject({ says: text, ...source }),
      second: z.strictObject({ says: text, ...source }),
    }),
  ),
  missing_records: z.array(z.strictObject({ record: text, why_it_matters: text, ...source })),
  draft_summary: text,
  confidence_score: z.number().min(0).max(1),
});

export type CaseExtraction = z.infer<typeof CaseExtractionSchema>;
