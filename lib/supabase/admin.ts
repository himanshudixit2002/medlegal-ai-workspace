import "server-only";
import { createClient } from "@supabase/supabase-js";
import { HttpError } from "../api";
import { SUPABASE_URL } from "./env";

/**
 * Bypasses RLS. Use it only to write AI results and ai_runs, and only after
 * checking the caller's role.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new HttpError(503, "SUPABASE_SECRET_KEY is not set on the server.");
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
