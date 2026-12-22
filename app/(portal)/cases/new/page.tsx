import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { IntakeForm } from "@/components/intake-form";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export const metadata: Metadata = { title: "New case" };

export default async function NewCasePage() {
  const profile = await requireProfile();
  if (profile.role !== "staff") redirect("/cases");

  const supabase = await createClient();
  const { data: reviewers, error } = await supabase
    .from("profiles")
    .select("id, email, full_name")
    .eq("role", "reviewer")
    .order("full_name")
    .overrideTypes<Pick<Profile, "id" | "email" | "full_name">[], { merge: false }>();
  if (error) throw new Error(`Could not load reviewers: ${error.message}`);

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-6 text-2xl font-bold">New case</h1>
      <IntakeForm reviewers={reviewers} />
    </div>
  );
}
