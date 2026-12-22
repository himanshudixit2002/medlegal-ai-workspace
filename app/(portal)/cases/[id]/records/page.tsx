import type { Metadata } from "next";
import { RecordsView } from "@/components/records-view";
import { requireProfile } from "@/lib/auth";
import { getCase } from "@/lib/cases";

export const metadata: Metadata = { title: "Records" };

export default async function RecordsPage({ params, searchParams }: PageProps<"/cases/[id]/records">) {
  const profile = await requireProfile();
  const kase = await getCase((await params).id);
  const { document, page } = await searchParams;
  const initial = typeof document === "string" ? { document_id: document, page: Number(page) || 1 } : null;
  // The key makes a new search result open even when this page is already showing.
  return <RecordsView key={`${document}-${page}`} kase={kase} role={profile.role} initial={initial} />;
}
