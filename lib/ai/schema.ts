import { z } from "zod";
import { isRecordDate } from "../dates";

export const CONFIDENCE_THRESHOLD = 0.75;

export const EVENT_CATEGORIES = [
  "injury", "visit", "imaging", "procedure", "therapy", "medication", "evaluation", "work_status", "other",
] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export const STANCES = ["supports", "challenges", "neutral"] as const;
export type Stance = (typeof STANCES)[number];

export const BODY_REGIONS = [
  "head", "neck", "shoulder", "arm", "hand", "chest", "abdomen", "back", "hip", "leg", "knee", "foot", "other",
] as const;
export type BodyRegion = (typeof BODY_REGIONS)[number];

export const WORK_CAPACITIES = ["full", "restricted", "off"] as const;
export type WorkCapacity = (typeof WORK_CAPACITIES)[number];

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
  incident_date: recordDate,
  timeline: z.array(
    z.strictObject({
      event: text,
      category: z.enum(EVENT_CATEGORIES),
      date: recordDate,
      end_date: recordDate.nullable(),
      provider: z.string(),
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
  diagnoses: z.array(
    z.strictObject({ diagnosis: text, code: z.string(), body_region: z.enum(BODY_REGIONS), pre_existing: z.boolean(), ...source }),
  ),
  medications: z.array(z.strictObject({ medication: text, dose: z.string(), reason: z.string(), ...source })),
  work_status: z.array(
    z.strictObject({
      capacity: z.enum(WORK_CAPACITIES),
      restrictions: z.string(),
      date: recordDate,
      end_date: recordDate.nullable(),
      ...source,
    }),
  ),
  bills: z.array(
    z.strictObject({
      service: text,
      code: z.string(),
      provider: z.string(),
      date: recordDate,
      billed: z.number().min(0),
      paid: z.number().min(0),
      ...source,
    }),
  ),
  draft_summary: text,
  confidence_score: z.number().min(0).max(1),
});

export type CaseExtraction = z.infer<typeof CaseExtractionSchema>;
