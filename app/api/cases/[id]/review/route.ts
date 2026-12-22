import { z } from "zod";
import { HttpError, idFrom, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { MAX_SUMMARY_CHARS } from "@/lib/limits";
import { createClient } from "@/lib/supabase/server";

const summary = z.string().trim().min(1, "The summary can't be empty").max(MAX_SUMMARY_CHARS);
const revision = z.number().int();

const ReviewSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), summary, revision }),
  z.object({ action: z.literal("approve"), summary, revision }),
  z.object({ action: z.literal("reopen"), revision }),
]);

export const PATCH = route(async (request, context: RouteContext<"/api/cases/[id]/review">) => {
  await requireRole("reviewer");
  const id = await idFrom(context);
  const input = await parseBody(request, ReviewSchema);

  const changes = {
    save: () => ({ summary: "summary" in input ? input.summary : undefined }),
    approve: () => ({ summary: "summary" in input ? input.summary : undefined, status: "approved" }),
    reopen: () => ({ status: "ai_drafted" }),
  }[input.action]();

  // The database refuses to approve while any claim is unchecked. Matching on revision
  // means a reviewer can only approve the version they saw.
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cases")
    .update(changes)
    .eq("id", id)
    .eq("revision", input.revision)
    .select("id");
  if (error) throwDatabaseError(error);
  if (data.length === 0) {
    throw new HttpError(409, "This case changed since you opened it. Reload the page and review it again.");
  }
  return Response.json({ ok: true });
});
