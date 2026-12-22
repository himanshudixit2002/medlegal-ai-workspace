import { route, throwDatabaseError } from "@/lib/api";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** Marks everything as read. RLS limits this to the person's own notifications. */
export const PATCH = route(async () => {
  const profile = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", profile.id)
    .is("read_at", null);
  if (error) throwDatabaseError(error);
  return Response.json({ ok: true });
});
