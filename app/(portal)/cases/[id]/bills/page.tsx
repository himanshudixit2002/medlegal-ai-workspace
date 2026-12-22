import type { Metadata } from "next";
import { BillsView } from "@/components/bills-view";
import { EmptyOutput } from "@/components/empty-output";
import { requireProfile } from "@/lib/auth";
import { getCase, getClaims } from "@/lib/cases";

export const metadata: Metadata = { title: "Bills" };

export default async function BillsPage({ params }: PageProps<"/cases/[id]/bills">) {
  const profile = await requireProfile();
  const kase = await getCase((await params).id);
  if (!kase.structured_output) return <EmptyOutput role={profile.role} />;
  return <BillsView claims={await getClaims(kase.current_run_id)} caseCode={kase.case_code} />;
}
