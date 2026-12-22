import { z } from "zod";
import { toDay } from "../dates";
import { CaseExtractionSchema, CONFIDENCE_THRESHOLD, type CaseExtraction } from "./schema";

export type RunStatus = "success" | "repaired" | "failed_validation" | "api_error";

export interface ModelReply {
  text: string;
  stopReason: string | null;
}

export interface RepairContext {
  previousOutput: string;
  error: string;
}

/** Calls the model once. `repair` is set only on the retry. */
export type ModelCaller = (repair?: RepairContext) => Promise<ModelReply>;

export interface Attempt {
  raw_text: string;
  stop_reason: string | null;
  error: string | null;
}

export interface ExtractionOutcome {
  status: RunStatus;
  /** Schema-valid output, if any. On failure this is a low-confidence draft or null. */
  data: CaseExtraction | null;
  confidence: number | null;
  retryCount: number;
  error: string | null;
  attempts: Attempt[];
}

type Validation =
  | { ok: true; data: CaseExtraction }
  | { ok: false; error: string; lowConfidenceData: CaseExtraction | null };

export function validateReply({ text, stopReason }: ModelReply): Validation {
  const fail = (error: string, lowConfidenceData: CaseExtraction | null = null): Validation => ({
    ok: false,
    error,
    lowConfidenceData,
  });

  // Output from a response that stopped early may be cut short, even if it parses.
  if (stopReason !== "end_turn") {
    return fail(`Response stopped before completing (stop_reason: ${stopReason ?? "unknown"}).`);
  }

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (cause) {
    return fail(`Malformed JSON: ${cause instanceof Error ? cause.message : String(cause)}`);
  }

  const parsed = CaseExtractionSchema.safeParse(json);
  if (!parsed.success) {
    return fail(`Schema validation failed:\n${z.prettifyError(parsed.error)}`);
  }

  const { confidence_score } = parsed.data;
  if (confidence_score < CONFIDENCE_THRESHOLD) {
    return fail(
      `Low confidence: confidence_score ${confidence_score} is below the ${CONFIDENCE_THRESHOLD} threshold.`,
      parsed.data,
    );
  }
  return { ok: true, data: parsed.data };
}

/** Validates the model's output and retries exactly once with the validation error. */
export async function extractWithRepair(callModel: ModelCaller): Promise<ExtractionOutcome> {
  const attempts: Attempt[] = [];
  let lowConfidenceData: CaseExtraction | null = null;
  let repair: RepairContext | undefined;

  const failed = (status: "failed_validation" | "api_error", retryCount: number, error: string) => ({
    status,
    data: lowConfidenceData,
    confidence: lowConfidenceData?.confidence_score ?? null,
    retryCount,
    error,
    attempts,
  });
  const describeErrors = () =>
    attempts.map((attempt, i) => `Attempt ${i + 1}: ${attempt.error}`).join("\n\n");

  for (let retryCount = 0; retryCount <= 1; retryCount++) {
    let reply: ModelReply;
    try {
      reply = await callModel(repair);
    } catch (cause) {
      const error = cause instanceof Error ? cause.message : String(cause);
      attempts.push({ raw_text: "", stop_reason: null, error });
      return failed("api_error", retryCount, describeErrors());
    }

    const result = validateReply(reply);
    attempts.push({
      raw_text: reply.text,
      stop_reason: reply.stopReason,
      error: result.ok ? null : result.error,
    });

    if (result.ok) {
      return {
        status: retryCount === 0 ? "success" : "repaired",
        data: result.data,
        confidence: result.data.confidence_score,
        retryCount,
        // A repaired run keeps the first attempt's error, so the log shows what was fixed.
        error: attempts[0]?.error ?? null,
        attempts,
      };
    }

    lowConfidenceData = result.lowConfidenceData ?? lowConfidenceData;
    repair = { previousOutput: reply.text, error: result.error };
  }

  return failed("failed_validation", 1, describeErrors());
}

export interface CaseUpdate {
  status: "ai_drafted" | "needs_human_review";
  structured_output?: CaseExtraction;
  /** Only when Claude found a full date. */
  incident_date?: string;
}

/**
 * Decides what a run may change on its case. A failed run never replaces existing
 * output. Returns null when the case should be left alone.
 */
export function decideCaseUpdate(outcome: ExtractionOutcome, hasExistingOutput: boolean): CaseUpdate | null {
  const { status, data, retryCount } = outcome;
  const output = data && {
    structured_output: data,
    ...(toDay(data.incident_date) !== null ? { incident_date: data.incident_date } : null),
  };

  if (output && (status === "success" || status === "repaired")) return { status: "ai_drafted", ...output };
  // Claude was never reached, so there is nothing for a person to review.
  if (status === "api_error" && retryCount === 0) return null;

  return { status: "needs_human_review", ...(output && !hasExistingOutput ? output : null) };
}
