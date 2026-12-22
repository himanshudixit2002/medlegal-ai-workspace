import { z } from "zod";
import { CLAUDE_MODEL, createClaudeCaller } from "@/lib/ai/analyze";
import { PROMPT_VERSION } from "@/lib/ai/prompts";
import { simulateBadOutput } from "@/lib/ai/simulate";
import { decideCaseUpdate, extractWithRepair } from "@/lib/ai/validator";
import { caseIdFrom, HttpError, parseBody, route } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { CaseRow } from "@/lib/types";

// Two Claude calls plus SDK retries. See the timeout in lib/ai/analyze.ts.
export const maxDuration = 300;

const AnalyzeSchema = z.object({
  simulateBadOutput: z.boolean().default(false),
  /** Must be true to analyze a case that already has output. */
  confirmReplace: z.boolean().default(false),
});

export const POST = route(async (request, context: RouteContext<"/api/cases/[id]/analyze">) => {
  await requireRole("staff");
  const id = await caseIdFrom(context);
  const options = await parseBody(request, AnalyzeSchema);

  const supabase = await createClient();
  const { data: kase, error: loadError } = await supabase
    .from("cases")
    .select("raw_notes, structured_output, updated_at")
    .eq("id", id)
    .maybeSingle<Pick<CaseRow, "raw_notes" | "structured_output" | "updated_at">>();
  if (loadError) throw loadError;
  if (!kase) throw new HttpError(404, "Case not found.");
  if (kase.structured_output && !options.confirmReplace) {
    throw new HttpError(409, "This case already has a summary. Confirm that you want to replace it.", "confirm_replace");
  }

  // Created before the Claude call so that a missing key fails before any spend.
  const admin = createAdminClient();

  const startedAt = performance.now();
  const outcome = await extractWithRepair(
    options.simulateBadOutput ? simulateBadOutput : createClaudeCaller(kase.raw_notes),
  );
  const latency_ms = Math.round(performance.now() - startedAt);
  const update = decideCaseUpdate(outcome, kase.structured_output !== null);

  // Log first: if this fails, the case must not change without an audit entry.
  const { error: logError } = await admin.from("ai_runs").insert({
    case_id: id,
    prompt_version: PROMPT_VERSION,
    model: options.simulateBadOutput ? "simulated" : CLAUDE_MODEL,
    status: outcome.status,
    confidence_score: outcome.confidence,
    latency_ms,
    retry_count: outcome.retryCount,
    error_message: outcome.error,
    raw_response: {
      simulated: options.simulateBadOutput,
      attempts: outcome.attempts,
      // Keeps the old version recoverable when a new draft replaces it.
      ...(update?.structured_output && kase.structured_output
        ? { replaced_output: kase.structured_output }
        : null),
    },
  });
  if (logError) throw logError;

  if (update) {
    // Matching on updated_at stops a slow run from overwriting a newer review.
    const { data: updated, error: updateError } = await admin
      .from("cases")
      .update(update)
      .eq("id", id)
      .eq("updated_at", kase.updated_at)
      .select("id");
    if (updateError) throw updateError;
    if (updated.length === 0) {
      throw new HttpError(409, "The case changed while the analysis was running. The run was logged but not applied.");
    }
  }

  return Response.json({ status: outcome.status, error: outcome.error });
});
