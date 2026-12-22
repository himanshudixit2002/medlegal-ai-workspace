import { z } from "zod";
import { writeDraft } from "@/lib/ai/draft";
import { CLAUDE_MODEL } from "@/lib/ai/client";
import { withAiCall } from "@/lib/ai/usage";
import { HttpError, idFrom, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireMember } from "@/lib/auth";
import { getClaims, requireCase } from "@/lib/cases";
import { DRAFT_KINDS, isAccepted } from "@/lib/draft-check";
import { createAdminClient } from "@/lib/supabase/admin";
import type { DraftKind } from "@/lib/types";

export const maxDuration = 200;

const NewDraftSchema = z.object({
  kind: z.enum(Object.keys(DRAFT_KINDS) as [DraftKind, ...DraftKind[]]),
  instructions: z.string().trim().max(1000).nullable().default(null),
});

export const POST = route(async (request, context: RouteContext<"/api/cases/[id]/drafts">) => {
  const profile = await requireMember();
  const id = await idFrom(context);
  const { kind, instructions } = await parseBody(request, NewDraftSchema);
  const kase = await requireCase(id);
  const claims = await getClaims(kase.current_run_id);
  if (!claims.some(isAccepted)) {
    throw new HttpError(409, "Drafts only use claims a reviewer has verified or corrected, and there are none yet.");
  }

  const body = await withAiCall({ kind: "draft", userId: profile.id, caseId: id }, (meter) =>
    writeDraft(kind, kase, claims, instructions, meter).catch((cause: unknown) => {
      throw new HttpError(502, cause instanceof Error ? cause.message : "Could not write the draft.");
    }),
  );
  const { data, error } = await createAdminClient()
    .from("drafts")
    .insert({
      case_id: id,
      kind,
      title: `${DRAFT_KINDS[kind].label}, ${kase.claimant_alias}`,
      body,
      run_id: kase.current_run_id,
      model: CLAUDE_MODEL,
      created_by: profile.id,
      updated_by: profile.id,
    })
    .select("id")
    .single<{ id: string }>();
  if (error) throwDatabaseError(error);
  return Response.json({ id: data.id }, { status: 201 });
});
