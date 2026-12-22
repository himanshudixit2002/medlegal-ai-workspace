import "server-only";
import { cache } from "react";
import { createClient } from "./supabase/server";

export interface NotificationRow {
  id: number;
  case_id: string | null;
  actor_id: string | null;
  kind: string;
  body: string;
  read_at: string | null;
  created_at: string;
  case: { case_code: string; claimant_alias: string } | null;
}

export const getNotifications = cache(async (): Promise<NotificationRow[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, case_id, actor_id, kind, body, read_at, created_at, case:cases!case_id(case_code, claimant_alias)")
    .order("created_at", { ascending: false })
    .limit(50)
    .overrideTypes<NotificationRow[], { merge: false }>();
  if (error) throw new Error(`Could not load notifications: ${error.message}`);
  return data;
});
