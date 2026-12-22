import { z } from "zod";
import { HttpError, idFrom, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { requireCase } from "@/lib/cases";
import { recordRequestLetter } from "@/lib/letters";
import { createClient } from "@/lib/supabase/server";

const NewRequestSchema = z.object({
  record_name: z.string().trim().min(1, "Name the record").max(300),
  recipient: z.string().trim().max(300).default(""),
});

export const POST = route(async (request, context: RouteContext<"/api/cases/[id]/requests">) => {
  await requireRole("staff");
  const input = await parseBody(request, NewRequestSchema);
  const kase = await requireCase(await idFrom(context));

  const supabase = await createClient();
  const { error } = await supabase
    .from("record_requests")
    .insert({ case_id: kase.id, ...input, letter: recordRequestLetter(kase, input.record_name, input.recipient) });
  if (error?.code === "23505") throw new HttpError(409, "There is already a request for that record.");
  if (error) throwDatabaseError(error);
  return Response.json({ ok: true }, { status: 201 });
});
