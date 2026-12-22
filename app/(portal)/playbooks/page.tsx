import type { Metadata } from "next";
import { PlaybookEditor } from "@/components/playbook-editor";
import { requireProfile } from "@/lib/auth";
import { getPlaybooks } from "@/lib/cases";

export const metadata: Metadata = { title: "Playbooks" };

export default async function PlaybooksPage() {
  const profile = await requireProfile();
  const playbooks = await getPlaybooks();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Playbooks</h1>
        <p className="mt-1 max-w-prose text-sm text-muted">
          Reusable instructions that tell Claude what to focus on for a kind of case. They can&apos;t change the rules about sources.
        </p>
      </div>
      <PlaybookEditor playbooks={playbooks} canEdit={profile.role === "staff"} />
    </div>
  );
}
