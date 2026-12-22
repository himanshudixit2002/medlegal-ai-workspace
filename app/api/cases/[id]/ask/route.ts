import { z } from "zod";
import { askRecords } from "@/lib/ai/ask";
import { CLAUDE_MODEL } from "@/lib/ai/client";
import { HttpError, idFrom, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireMember } from "@/lib/auth";
import { requireCase, getDocuments } from "@/lib/cases";
import { MAX_QUESTION_CHARS } from "@/lib/limits";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 120;

const AskSchema = z.object({ question: z.string().trim().min(3, "Type a question").max(MAX_QUESTION_CHARS) });

function dailyLimit(): number {
  const limit = Number(process.env.ASK_DAILY_LIMIT || 20);
  return Number.isInteger(limit) && limit >= 0 ? limit : 20;
}

export const POST = route(async (request, context: RouteContext<"/api/cases/[id]/ask">) => {
  const profile = await requireMember();
  const id = await idFrom(context);
  const { question } = await parseBody(request, AskSchema);
  await requireCase(id);
  const documents = await getDocuments(id);

  // Reserved before the Claude call, so parallel requests can't get past the limit.
  const admin = createAdminClient();
  const limit = dailyLimit();
  const { data: questionId, error } = await admin.rpc("start_question", {
    p_case_id: id,
    p_user: profile.id,
    p_question: question,
    p_daily_limit: limit,
  });
  if (error) throwDatabaseError(error);
  if (!questionId) {
    throw new HttpError(429, `You've used your ${limit} questions for the last 24 hours. Try again later.`);
  }

  const startedAt = performance.now();
  const result = await askRecords(documents, question).then(
    (answer) => ({ status: "answered" as const, answer, error: null }),
    (cause: unknown) => ({
      status: "failed" as const,
      answer: null,
      error: cause instanceof Error ? cause.message : "Unexpected error.",
    }),
  );
  const { error: saveError } = await admin
    .from("questions")
    .update({ ...result, model: CLAUDE_MODEL, latency_ms: Math.round(performance.now() - startedAt) })
    .eq("id", questionId);
  if (saveError) console.error("Could not save the answer", saveError);

  if (result.status === "failed") throw new HttpError(502, result.error);
  return Response.json({ id: questionId, answer: result.answer });
});
