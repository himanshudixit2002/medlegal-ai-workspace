import { z } from "zod";
import { idFrom, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { DocumentDetailsSchema } from "@/lib/document-input";
import { MAX_PAGES } from "@/lib/limits";
import { createClient } from "@/lib/supabase/server";

const UpdateSchema = DocumentDetailsSchema.extend({ excluded_pages: z.array(z.number().int().positive()).max(MAX_PAGES) });

export const PATCH = route(async (request, context: RouteContext<"/api/documents/[id]">) => {
  await requireRole("staff");
  const id = await idFrom(context);
  const input = await parseBody(request, UpdateSchema);

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_document", {
    p_document_id: id,
    p_title: input.title,
    p_kind: input.kind,
    p_date: input.date,
    p_provider: input.provider,
    p_excluded_pages: input.excluded_pages,
  });
  if (error) throwDatabaseError(error);
  return Response.json({ ok: true });
});
