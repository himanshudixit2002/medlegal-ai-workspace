import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SafetyBadge } from "@/components/badges";
import { LoginForm } from "@/components/login-form";
import { Notice } from "@/components/notice";
import { getSession } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage() {
  const session = await getSession();
  if (session.signedIn && session.profile) redirect("/home");

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-12">
      <p className="mb-2 text-lg font-bold text-petrol">MedLegal AI Workspace</p>
      <div className="mb-8">
        <SafetyBadge />
      </div>
      <div className="rounded-lg border border-line bg-surface p-6">
        {!isSupabaseConfigured ? (
          <Notice tone="warning">
            Supabase isn&apos;t configured. Copy .env.example to .env.local, fill in the values, and restart the server.
          </Notice>
        ) : (
          <>
            {session.signedIn && (
              <div className="mb-5">
                <Notice tone="warning">
                  This account has no profile. It was probably created before supabase/schema.sql was run. Create a new
                  account to continue.
                </Notice>
              </div>
            )}
            <LoginForm />
          </>
        )}
      </div>
    </main>
  );
}
