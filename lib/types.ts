import type { AnswerSegment } from "./ai/answers";
import type { BodyRegion, CaseExtraction, EventCategory, Stance, WorkCapacity } from "./ai/schema";
import type { RunStatus } from "./ai/validator";
import type { ClaimSource, SourceDocument } from "./find-quote";

export type Role = "staff" | "reviewer";
export type Urgency = CaseExtraction["urgency"];
export type CaseStatus = "pending" | "ai_drafted" | "needs_human_review" | "approved";
export type ClaimKind =
  | "event"
  | "finding"
  | "contradiction"
  | "missing_record"
  | "diagnosis"
  | "medication"
  | "work_status"
  | "bill";
export type ClaimStatus = "unreviewed" | "verified" | "corrected" | "rejected";

export const DOCUMENT_KINDS = {
  evaluation: "Evaluation",
  visit: "Visit note",
  imaging: "Imaging",
  procedure: "Procedure",
  therapy: "Therapy",
  incident: "Incident report",
  billing: "Billing",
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
  created_by: string | null;
  incident_date: string | null;
  playbook_id: string | null;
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
  created_by: string | null;
  incident_date: string | null;
  open_tasks: number;
  next_deadline: string | null;
}

export interface Playbook {
  id: string;
  name: string;
  instructions: string;
}

export interface TaskRow {
  id: string;
  case_id: string;
  kind: "task" | "deadline";
  title: string;
  due_date: string | null;
  assignee_id: string | null;
  status: "open" | "done" | "dismissed";
  source_key: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface RecordRequest {
  id: string;
  record_name: string;
  recipient: string;
  letter: string;
  status: "draft" | "sent" | "received" | "unavailable";
  sent_on: string | null;
  follow_up_on: string | null;
  created_at: string;
}

export interface Draft {
  id: string;
  kind: DraftKind;
  title: string;
  body: string;
  version: number;
  run_id: string | null;
  model: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}
export type DraftKind = "demand_letter" | "examiner_letter" | "deposition_outline" | "case_memo";

export interface Share {
  id: string;
  expires_at: string;
  revoked_at: string | null;
  view_count: number;
  last_viewed_at: string | null;
  created_by: string | null;
  created_at: string;
}

export interface CaseDocument extends SourceDocument {
  kind: DocumentKind;
  document_date: string | null;
  provider: string | null;
  excluded_pages: number[];
  origin: DocumentOrigin;
  fingerprint: string;
  created_at: string;
}
export type DocumentOrigin = "upload" | "paste" | "transcription" | "sample";

export interface ClaimData {
  category?: EventCategory;
  stance?: Stance;
  why?: string;
  provider?: string;
  code?: string;
  body_region?: BodyRegion;
  pre_existing?: boolean;
  dose?: string;
  capacity?: WorkCapacity;
  billed?: number;
  paid?: number;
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
  original: { text: string; date_text: string | null; end_date_text: string | null; data?: ClaimData };
  /** "reviewer" marks a fact that Claude missed and a person added. */
  origin: "ai" | "reviewer";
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
