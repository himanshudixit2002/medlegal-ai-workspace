import { z } from "zod";
import { idFrom, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { DocumentsSchema } from "@/lib/document-input";
import { createClient } from "@/lib/supabase/server";

export const POST = route(async (request, context: RouteContext<"/api/cases/[id]/documents">) => {
  await requireRole("staff");
  const id = await idFrom(context);
  const { documents } = await parseBody(request, z.object({ documents: DocumentsSchema }));

  const supabase = await createClient();
  const { error } = await supabase.rpc("add_documents", { p_case_id: id, p_documents: documents });
  if (error) throwDatabaseError(error);
  return Response.json({ ok: true }, { status: 201 });
});
