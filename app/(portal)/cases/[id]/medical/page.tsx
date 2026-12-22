import type { Metadata } from "next";
import { MedicalView } from "@/components/medical-view";
import { EmptyOutput } from "@/components/empty-output";
import { requireProfile } from "@/lib/auth";
import { getCase, getClaims } from "@/lib/cases";

export const metadata: Metadata = { title: "Medical" };

export default async function MedicalPage({ params }: PageProps<"/cases/[id]/medical">) {
  const profile = await requireProfile();
  const kase = await getCase((await params).id);
  if (!kase.structured_output) return <EmptyOutput role={profile.role} />;
  return <MedicalView claims={await getClaims(kase.current_run_id)} />;
}
