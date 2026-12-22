import { z } from "zod";
import { HttpError, idFrom, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const DraftSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().min(1, "The draft is empty").max(60_000),
  /** The version being edited, so two people can't overwrite each other. */
  version: z.number().int(),
});

/** Earlier versions, newest first. */
export const GET = route(async (_request, context: RouteContext<"/api/drafts/[id]">) => {
  await requireMember();
  const id = await idFrom(context);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("draft_versions")
    .select("version, body, saved_by, created_at")
    .eq("draft_id", id)
    .order("version", { ascending: false })
    .limit(50);
  if (error) throwDatabaseError(error);
  return Response.json(data);
});

export const PATCH = route(async (request, context: RouteContext<"/api/drafts/[id]">) => {
  await requireMember();
  const id = await idFrom(context);
  const { version, ...changes } = await parseBody(request, DraftSchema);
  const supabase = await createClient();
  const { data, error } = await supabase.from("drafts").update(changes).eq("id", id).eq("version", version).select("version");
  if (error) throwDatabaseError(error);
  if (data.length === 0) throw new HttpError(409, "Someone else saved this draft while you were editing. Copy your changes, then reload.");
  return Response.json(data[0]);
});
