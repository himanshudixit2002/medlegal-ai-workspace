import type { Metadata } from "next";
import { RecordsView } from "@/components/records-view";
import { requireProfile } from "@/lib/auth";
import { getCase } from "@/lib/cases";

export const metadata: Metadata = { title: "Records" };

export default async function RecordsPage({ params }: PageProps<"/cases/[id]/records">) {
  const profile = await requireProfile();
  const kase = await getCase((await params).id);
  return <RecordsView caseId={kase.id} canAdd={profile.role === "staff"} approved={kase.status === "approved"} />;
}
