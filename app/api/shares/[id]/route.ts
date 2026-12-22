import { idFrom, route, throwDatabaseError } from "@/lib/api";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Turns a link off. The record of it stays. */
export const DELETE = route(async (_request, context: RouteContext<"/api/shares/[id]">) => {
  await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_share", { p_share_id: await idFrom(context) });
  if (error) throwDatabaseError(error);
  return Response.json({ ok: true });
});
