import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { HttpError } from "./api";
import { isSupabaseConfigured } from "./supabase/env";
import { createClient } from "./supabase/server";
import type { Profile, Role } from "./types";

type Session = { signedIn: false } | { signedIn: true; profile: Profile | null };

/** Verifies the token and loads the role from the database. Cached per request. */
export const getSession = cache(async (): Promise<Session> => {
  // Never prerender pages that check auth, even if env vars are missing at build time.
  await connection();
  if (!isSupabaseConfigured) return { signedIn: false };
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims.sub) return { signedIn: false };

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, role")
    .eq("id", data.claims.sub)
    .maybeSingle<Profile>();
  if (error) throw new Error(`Could not load profile: ${error.message}`);
  return { signedIn: true, profile };
});

/** For pages: returns the profile or redirects to /login. */
export async function requireProfile(): Promise<Profile> {
  const session = await getSession();
  if (!session.signedIn || !session.profile) redirect("/login");
  return session.profile;
}

/** For API routes: returns the profile or throws a 401/403. */
export async function requireMember(): Promise<Profile> {
  const session = await getSession();
  if (!session.signedIn) throw new HttpError(401, "Sign in to continue.");
  if (!session.profile) throw new HttpError(403, "This account has no profile.");
  return session.profile;
}

export async function requireRole(role: Role): Promise<Profile> {
  const profile = await requireMember();
  if (profile.role !== role) throw new HttpError(403, `Only ${role} accounts can do this.`);
  return profile;
}
