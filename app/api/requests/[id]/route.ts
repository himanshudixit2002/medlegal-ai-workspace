import { z } from "zod";
import { HttpError, idFrom, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const RequestSchema = z
  .object({
    recipient: z.string().trim().max(300),
    letter: z.string().trim().min(1, "The letter is empty").max(10_000),
    status: z.enum(["draft", "sent", "received", "unavailable"]),
    follow_up_on: z.iso.date().nullable(),
  })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, "Nothing to change");

export const PATCH = route(async (request, context: RouteContext<"/api/requests/[id]">) => {
  await requireRole("staff");
  const id = await idFrom(context);
  const changes = await parseBody(request, RequestSchema);
  const supabase = await createClient();
  const { data, error } = await supabase.from("record_requests").update(changes).eq("id", id).select("id");
  if (error) throwDatabaseError(error);
  if (data.length === 0) throw new HttpError(404, "Request not found.");
  return Response.json({ ok: true });
});
