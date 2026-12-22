import { z } from "zod";

export const CONFIDENCE_THRESHOLD = 0.75;

// `date` comes last in each timeline item on purpose. Claude models after 5.5 can
// end an array early when an item's last property is long free text.
export const CaseExtractionSchema = z.strictObject({
  specialty: z.string().min(1),
  urgency: z.enum(["low", "medium", "high"]),
  timeline: z.array(
    z.strictObject({
      event: z.string().min(1),
      source_note: z.string(),
      date: z.string().min(1),
    }),
  ),
  key_findings: z.array(z.string().min(1)),
  missing_records: z.array(z.string().min(1)),
  draft_summary: z.string().min(1),
  confidence_score: z.number().min(0).max(1),
});

export type CaseExtraction = z.infer<typeof CaseExtractionSchema>;
