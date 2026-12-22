import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { IntakeForm } from "@/components/intake-form";
import { requireProfile } from "@/lib/auth";
import { getPeople, getPlaybooks } from "@/lib/cases";

export const metadata: Metadata = { title: "New case" };

export default async function NewCasePage() {
  const profile = await requireProfile();
  if (profile.role !== "staff") redirect("/cases");
  const [people, playbooks] = await Promise.all([getPeople(), getPlaybooks()]);
  const reviewers = people.filter((person) => person.role === "reviewer");

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-6 text-2xl font-bold">New case</h1>
      <IntakeForm reviewers={reviewers} playbooks={playbooks} />
    </div>
  );
}
