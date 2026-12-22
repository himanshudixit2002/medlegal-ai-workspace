import { HttpError, idFrom, route } from "@/lib/api";
import { requireMember } from "@/lib/auth";
import { getClaims, getDocuments } from "@/lib/cases";
import { docxResponse, draftDocx } from "@/lib/docx";
import { createClient } from "@/lib/supabase/server";

export const GET = route(async (_request, context: RouteContext<"/api/drafts/[id]/export">) => {
  await requireMember();
  const id = await idFrom(context);
  const supabase = await createClient();
  const { data: draft, error } = await supabase
    .from("drafts")
    .select("title, body, case_id, run_id")
    .eq("id", id)
    .maybeSingle<{ title: string; body: string; case_id: string; run_id: string | null }>();
  if (error) throw new Error(error.message);
  if (!draft) throw new HttpError(404, "Draft not found.");
  // Citations refer to the claims the draft was written from, even if the case was analyzed again.
  const [claims, documents] = await Promise.all([getClaims(draft.run_id), getDocuments(draft.case_id)]);
  return docxResponse(`${draft.title}.docx`, await draftDocx(draft.title, draft.body, claims, documents));
});
