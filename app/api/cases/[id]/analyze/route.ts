import { z } from "zod";
import { createClaudeCaller } from "@/lib/ai/analyze";
import { buildClaims } from "@/lib/ai/claims";
import { CLAUDE_MODEL } from "@/lib/ai/client";
import { PROMPT_VERSION } from "@/lib/ai/prompts";
import { simulateBadOutput } from "@/lib/ai/simulate";
import { withAiCall } from "@/lib/ai/usage";
import { decideCaseUpdate, extractWithRepair } from "@/lib/ai/validator";
import { HttpError, idFrom, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { getDocuments, getPlaybooks, requireCase } from "@/lib/cases";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;
/** Time for both Claude attempts, leaving room to save the result. */
const CLAUDE_BUDGET_MS = 270_000;

const AnalyzeSchema = z.object({
  simulateBadOutput: z.boolean().default(false),
  /** Must be true to analyze a case that already has output. */
  confirmReplace: z.boolean().default(false),
});

export const POST = route(async (request, context: RouteContext<"/api/cases/[id]/analyze">) => {
  const profile = await requireRole("staff");
  const id = await idFrom(context);
  const options = await parseBody(request, AnalyzeSchema);

  const [kase, documents] = await Promise.all([requireCase(id), getDocuments(id)]);
  if (kase.structured_output && !options.confirmReplace) {
    throw new HttpError(409, "This case already has a summary. Confirm that you want to replace it.", "confirm_replace");
  }
  const playbook = kase.playbook_id
    ? ((await getPlaybooks()).find((item) => item.id === kase.playbook_id)?.instructions ?? null)
    : null;
  // Created before the Claude call so that a missing key fails before any spend.
  const admin = createAdminClient();

  const startedAt = performance.now();
  const outcome = options.simulateBadOutput
    ? await extractWithRepair(simulateBadOutput)
    : await withAiCall({ kind: "analysis", userId: profile.id, caseId: id }, (meter) =>
        extractWithRepair(createClaudeCaller(documents, playbook, CLAUDE_BUDGET_MS, meter)),
      );
  const latency_ms = Math.round(performance.now() - startedAt);
  const update = decideCaseUpdate(outcome, kase.structured_output !== null);

  const { data: applied, error } = await admin.rpc("apply_ai_run", {
    p_case_id: id,
    p_revision: kase.revision,
    p_run: {
      prompt_version: PROMPT_VERSION,
      model: options.simulateBadOutput ? "simulated" : CLAUDE_MODEL,
      status: outcome.status,
      confidence_score: outcome.confidence,
      latency_ms,
      retry_count: outcome.retryCount,
      error_message: outcome.error,
      raw_response: { simulated: options.simulateBadOutput, attempts: outcome.attempts },
      triggered_by: profile.id,
    },
    p_update: update,
    p_claims: update?.structured_output ? buildClaims(update.structured_output, documents) : [],
  });
  if (error) throwDatabaseError(error);
  if (applied === "stale") {
    throw new HttpError(409, "The case changed while the analysis was running. The run was logged but not applied.");
  }
  return Response.json({ status: outcome.status, error: outcome.error });
});
