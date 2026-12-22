import { z } from "zod";
import { HttpError, idFrom, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const AssignmentSchema = z
  .object({
    assigned_reviewer: z.uuid().nullable(),
    due_date: z.iso.date().nullable(),
    incident_date: z.iso.date().nullable(),
    playbook_id: z.uuid().nullable(),
  })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, "Nothing to change");

export const PATCH = route(async (request, context: RouteContext<"/api/cases/[id]">) => {
  await requireRole("staff");
  const id = await idFrom(context);
  const input = await parseBody(request, AssignmentSchema);

  const supabase = await createClient();
  const { data, error } = await supabase.from("cases").update(input).eq("id", id).select("id");
  if (error) throwDatabaseError(error);
  if (data.length === 0) throw new HttpError(404, "Case not found.");
  return Response.json({ ok: true });
});
