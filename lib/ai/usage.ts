import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { HttpError, throwDatabaseError } from "../api";
import { createAdminClient } from "../supabase/admin";
import { CLAUDE_MODEL } from "./client";

export type AiCallKind = "analysis" | "question" | "draft" | "transcription";

const LIMITS: Record<AiCallKind, { env: string | undefined; fallback: number; plural: string }> = {
  analysis: { env: process.env.ANALYSIS_DAILY_LIMIT, fallback: 20, plural: "analyses" },
  question: { env: process.env.ASK_DAILY_LIMIT, fallback: 20, plural: "questions" },
  draft: { env: process.env.DRAFT_DAILY_LIMIT, fallback: 20, plural: "drafts" },
  transcription: { env: process.env.TRANSCRIPTION_DAILY_LIMIT, fallback: 20, plural: "scans" },
};

export interface TokenMeter {
  input: number;
  output: number;
}

export function countTokens(meter: TokenMeter, usage: Anthropic.Usage): void {
  meter.input += usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0);
  meter.output += usage.output_tokens;
}

/**
 * Checks the person's daily limit, runs a paid Claude call, and records the tokens it used,
 * whether or not it succeeded.
 */
export async function withAiCall<T>(
  { kind, userId, caseId }: { kind: AiCallKind; userId: string; caseId: string | null },
  run: (meter: TokenMeter) => Promise<T>,
): Promise<T> {
  const { env, fallback, plural } = LIMITS[kind];
  const configured = Number(env || fallback);
  const limit = Number.isInteger(configured) && configured >= 0 ? configured : fallback;

  const admin = createAdminClient();
  const { data: callId, error } = await admin.rpc("reserve_ai_call", {
    p_user: userId,
    p_case_id: caseId,
    p_kind: kind,
    p_daily_limit: limit,
  });
  if (error) throwDatabaseError(error);
  if (!callId) throw new HttpError(429, `You've used your ${limit} ${plural} for the last 24 hours. Try again later.`);

  const meter: TokenMeter = { input: 0, output: 0 };
  try {
    return await run(meter);
  } finally {
    const { error: saveError } = await admin
      .from("ai_calls")
      .update({ model: CLAUDE_MODEL, input_tokens: meter.input, output_tokens: meter.output })
      .eq("id", callId);
    if (saveError) console.error("Could not record token usage", saveError);
  }
}
