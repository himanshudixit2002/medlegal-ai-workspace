import { z } from "zod";
import { HttpError, parseBody, route } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { MAX_NOTES_CHARS } from "@/lib/limits";
import { createClient } from "@/lib/supabase/server";

const NewCaseSchema = z.object({
  claimant_alias: z.string().trim().min(1).max(120),
  contact_email: z.email().max(254),
  // Postgres text can't store NUL characters, which some PDFs contain.
  raw_notes: z
    .string()
    .transform((notes) => notes.replaceAll("\0", "").trim())
    .pipe(z.string().min(1, "Case notes are required").max(MAX_NOTES_CHARS)),
  assigned_reviewer: z.uuid().nullable(),
});

export const POST = route(async (request) => {
  await requireRole("staff");
  const input = await parseBody(request, NewCaseSchema);

  const supabase = await createClient();
  const { data, error } = await supabase.from("cases").insert(input).select("id").single<{ id: string }>();
  if (error) {
    console.error("Case insert failed", error);
    throw new HttpError(500, "Could not create the case.");
  }
  return Response.json({ id: data.id }, { status: 201 });
});
