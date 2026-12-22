import { z } from "zod";
import { parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { DocumentsSchema } from "@/lib/document-input";
import { createClient } from "@/lib/supabase/server";

const NewCaseSchema = z.object({
  claimant_alias: z.string().trim().min(1).max(120),
  contact_email: z.email().max(254),
  assigned_reviewer: z.uuid().nullable(),
  due_date: z.iso.date().nullable(),
  playbook_id: z.uuid().nullable().default(null),
  documents: DocumentsSchema,
});

export const POST = route(async (request) => {
  await requireRole("staff");
  const input = await parseBody(request, NewCaseSchema);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_case", {
    p_claimant_alias: input.claimant_alias,
    p_contact_email: input.contact_email,
    p_assigned_reviewer: input.assigned_reviewer,
    p_due_date: input.due_date,
    p_documents: input.documents,
    p_playbook_id: input.playbook_id,
  });
  if (error) throwDatabaseError(error);
  return Response.json({ id: data }, { status: 201 });
});
