import { z } from "zod";
import { idFrom, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireMember } from "@/lib/auth";
import { hashToken, newShareToken } from "@/lib/shares";
import { createClient } from "@/lib/supabase/server";

export const POST = route(async (request, context: RouteContext<"/api/cases/[id]/shares">) => {
  await requireMember();
  const id = await idFrom(context);
  const { days } = await parseBody(request, z.object({ days: z.number().int().min(1).max(30) }));

  const token = newShareToken();
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_share", { p_case_id: id, p_token_hash: hashToken(token), p_days: days });
  if (error) throwDatabaseError(error);
  // The only time the token leaves the server. Only its hash is stored.
  return Response.json({ path: `/share/${token}` }, { status: 201 });
});
