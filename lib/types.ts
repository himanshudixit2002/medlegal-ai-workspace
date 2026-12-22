import type { AnswerSegment } from "./ai/answers";
import type { CaseExtraction, EventCategory, Stance } from "./ai/schema";
import type { RunStatus } from "./ai/validator";
import type { ClaimSource, SourceDocument } from "./find-quote";

export type Role = "staff" | "reviewer";
export type Urgency = CaseExtraction["urgency"];
export type CaseStatus = "pending" | "ai_drafted" | "needs_human_review" | "approved";
export type ClaimKind = "event" | "finding" | "contradiction" | "missing_record";
export type ClaimStatus = "unreviewed" | "verified" | "corrected" | "rejected";

export const DOCUMENT_KINDS = {
  evaluation: "Evaluation",
  visit: "Visit note",
  imaging: "Imaging",
  procedure: "Procedure",
  therapy: "Therapy",
  incident: "Incident report",
  correspondence: "Correspondence",
  other: "Other",
} as const;
export type DocumentKind = keyof typeof DOCUMENT_KINDS;

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: Role;
}
export type Person = Pick<Profile, "id" | "full_name" | "email">;

export interface CaseRow {
  id: string;
  case_code: string;
  claimant_alias: string;
  contact_email: string;
  specialty: string;
  urgency: Urgency;
  structured_output: CaseExtraction | null;
  summary: string | null;
  status: CaseStatus;
  assigned_reviewer: string | null;
  current_run_id: string | null;
  due_date: string | null;
  revision: number;
  documents_updated_at: string;
  approved_at: string | null;
  approved_by: string | null;
  crm_sent_at: string | null;
  created_at: string;
}

/** A row of the case_overview view. */
export interface CaseOverview {
  id: string;
  case_code: string;
  claimant_alias: string;
  specialty: string;
  urgency: Urgency;
  status: CaseStatus;
  due_date: string | null;
  assigned_reviewer: string | null;
  reviewer_name: string | null;
  created_at: string;
  updated_at: string;
  approved_at: string | null;
  crm_sent_at: string | null;
  has_output: boolean;
  document_count: number;
  claims_total: number;
  claims_reviewed: number;
  has_new_documents: boolean;
}

export interface CaseDocument extends SourceDocument {
  kind: DocumentKind;
  fingerprint: string;
  created_at: string;
}

export interface ClaimData {
  category?: EventCategory;
  stance?: Stance;
  why?: string;
}

export interface Claim {
  id: string;
  kind: ClaimKind;
  position: number;
  text: string;
  date_text: string | null;
  end_date_text: string | null;
  data: ClaimData;
  sources: ClaimSource[];
  /** True when every quote was found word for word in the records. */
  grounded: boolean;
  original: { text: string; date_text: string | null; end_date_text: string | null };
  status: ClaimStatus;
  note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
}

export interface AiRunRow {
  id: string;
  case_id: string;
  prompt_version: string;
  model: string;
  status: RunStatus;
  confidence_score: number | null;
  latency_ms: number;
  retry_count: number;
  error_message: string | null;
  created_at: string;
}

export interface QuestionRow {
  id: string;
  question: string;
  status: "pending" | "answered" | "failed";
  answer: AnswerSegment[] | null;
  error: string | null;
  asked_by: string | null;
  created_at: string;
}
