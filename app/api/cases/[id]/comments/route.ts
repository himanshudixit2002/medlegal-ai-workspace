import { z } from "zod";
import { idFrom, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const POST = route(async (request, context: RouteContext<"/api/cases/[id]/comments">) => {
  await requireMember();
  const id = await idFrom(context);
  const { body } = await parseBody(request, z.object({ body: z.string().trim().min(1).max(4000) }));

  const supabase = await createClient();
  const { error } = await supabase.from("comments").insert({ case_id: id, body });
  if (error) throwDatabaseError(error);
  return Response.json({ ok: true }, { status: 201 });
});
