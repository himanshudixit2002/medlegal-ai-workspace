import { z } from "zod";
import { askRecords } from "@/lib/ai/ask";
import { CLAUDE_MODEL } from "@/lib/ai/client";
import { withAiCall } from "@/lib/ai/usage";
import { HttpError, idFrom, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireMember } from "@/lib/auth";
import { requireCase, getDocuments } from "@/lib/cases";
import { MAX_QUESTION_CHARS } from "@/lib/limits";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 120;

const AskSchema = z.object({ question: z.string().trim().min(3, "Type a question").max(MAX_QUESTION_CHARS) });

export const POST = route(async (request, context: RouteContext<"/api/cases/[id]/ask">) => {
  const profile = await requireMember();
  const id = await idFrom(context);
  const { question } = await parseBody(request, AskSchema);
  await requireCase(id);
  const documents = await getDocuments(id);

  const startedAt = performance.now();
  const result = await withAiCall({ kind: "question", userId: profile.id, caseId: id }, (meter) =>
    askRecords(documents, question, meter).then(
      (answer) => ({ status: "answered" as const, answer, error: null }),
      (cause: unknown) => ({
        status: "failed" as const,
        answer: null,
        error: cause instanceof Error ? cause.message : "Unexpected error.",
      }),
    ),
  );
  const { data: saved, error } = await createAdminClient()
    .from("questions")
    .insert({
      case_id: id,
      asked_by: profile.id,
      question,
      ...result,
      model: CLAUDE_MODEL,
      latency_ms: Math.round(performance.now() - startedAt),
    })
    .select("id")
    .single<{ id: string }>();
  if (error) throwDatabaseError(error);

  if (result.status === "failed") throw new HttpError(502, result.error);
  return Response.json({ id: saved.id, answer: result.answer });
});
