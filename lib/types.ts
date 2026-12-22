import type { CaseExtraction } from "./ai/schema";
import type { RunStatus } from "./ai/validator";

export type Role = "staff" | "reviewer";
export type Urgency = CaseExtraction["urgency"];
export type CaseStatus = "pending" | "ai_drafted" | "needs_human_review" | "approved";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: Role;
}

export interface CaseRow {
  id: string;
  case_code: string;
  claimant_alias: string;
  contact_email: string;
  specialty: string;
  urgency: Urgency;
  raw_notes: string;
  structured_output: CaseExtraction | null;
  status: CaseStatus;
  created_by: string | null;
  assigned_reviewer: string | null;
  created_at: string;
  updated_at: string;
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
  raw_response: unknown;
  reviewed_by: string | null;
  created_at: string;
}
