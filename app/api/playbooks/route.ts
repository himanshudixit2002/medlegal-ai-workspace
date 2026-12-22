import { z } from "zod";
import { HttpError, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const PlaybookSchema = z.object({
  id: z.uuid().nullable(),
  name: z.string().trim().min(1).max(80),
  instructions: z.string().trim().min(1).max(2000),
});

export const PUT = route(async (request) => {
  await requireRole("staff");
  const { id, ...values } = await parseBody(request, PlaybookSchema);

  const supabase = await createClient();
  const query = id ? supabase.from("playbooks").update(values).eq("id", id) : supabase.from("playbooks").insert(values);
  const { error } = await query;
  if (error?.code === "23505") throw new HttpError(409, "There is already a playbook with that name.");
  if (error) throwDatabaseError(error);
  return Response.json({ ok: true });
});
