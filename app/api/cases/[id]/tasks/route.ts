import { z } from "zod";
import { HttpError, idFrom, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TaskSchema } from "@/lib/task-input";

const NewTaskSchema = TaskSchema.extend({
  source_key: z.string().min(1).max(300).nullable().default(null),
  /** Saves a suggestion as dismissed, so it isn't suggested again. */
  dismissed: z.boolean().default(false),
});

export const POST = route(async (request, context: RouteContext<"/api/cases/[id]/tasks">) => {
  await requireMember();
  const id = await idFrom(context);
  const { dismissed, ...task } = await parseBody(request, NewTaskSchema);

  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").insert({ case_id: id, ...task }).select("id").single<{ id: string }>();
  if (error?.code === "23505") throw new HttpError(409, "Someone already handled this suggestion. Reload to see it.");
  if (error) throwDatabaseError(error);
  if (dismissed) {
    const { error: dismissError } = await supabase.from("tasks").update({ status: "dismissed" }).eq("id", data.id);
    if (dismissError) throwDatabaseError(dismissError);
  }
  return Response.json({ id: data.id }, { status: 201 });
});
