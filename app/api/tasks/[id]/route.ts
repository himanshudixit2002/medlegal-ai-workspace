import { z } from "zod";
import { HttpError, idFrom, parseBody, route, throwDatabaseError } from "@/lib/api";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TaskSchema } from "@/lib/task-input";

const UpdateSchema = TaskSchema.extend({ status: z.enum(["open", "done", "dismissed"]) })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, "Nothing to change");

export const PATCH = route(async (request, context: RouteContext<"/api/tasks/[id]">) => {
  await requireMember();
  const id = await idFrom(context);
  const changes = await parseBody(request, UpdateSchema);
  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").update(changes).eq("id", id).select("id");
  if (error) throwDatabaseError(error);
  if (data.length === 0) throw new HttpError(404, "Task not found.");
  return Response.json({ ok: true });
});
