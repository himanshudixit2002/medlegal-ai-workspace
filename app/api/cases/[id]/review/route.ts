import { z } from "zod";
import { caseIdFrom, HttpError, parseBody, route } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { CaseRow } from "@/lib/types";

const ReviewSchema = z.object({
  action: z.enum(["save", "approve"]),
  draft_summary: z.string().trim().min(1, "The summary can't be empty").max(20_000),
  updated_at: z.string().min(1),
});

export const PATCH = route(async (request, context: RouteContext<"/api/cases/[id]/review">) => {
  await requireRole("reviewer");
  const id = await caseIdFrom(context);
  const { action, draft_summary, updated_at } = await parseBody(request, ReviewSchema);

  const supabase = await createClient();
  const { data: kase, error: loadError } = await supabase
    .from("cases")
    .select("structured_output, status")
    .eq("id", id)
    .maybeSingle<Pick<CaseRow, "structured_output" | "status">>();
  if (loadError) throw loadError;
  if (!kase) throw new HttpError(404, "Case not found.");
  if (!kase.structured_output) throw new HttpError(409, "This case has no AI draft to review yet.");
  if (action === "save" && kase.status === "approved") {
    throw new HttpError(409, "This case is approved. Approve it again to change the summary.");
  }

  // Matching on updated_at means a reviewer can only approve the version they saw.
  const { data: updated, error } = await supabase
    .from("cases")
    .update({
      structured_output: { ...kase.structured_output, draft_summary },
      status: action === "approve" ? "approved" : kase.status,
    })
    .eq("id", id)
    .eq("updated_at", updated_at)
    .select("id");
  if (error) throw error;
  if (updated.length === 0) {
    throw new HttpError(409, "This case changed since you opened it. Reload the page and review it again.");
  }
  return Response.json({ ok: true });
});
