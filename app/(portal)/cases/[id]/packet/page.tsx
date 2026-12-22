import type { Metadata } from "next";
import { PacketView } from "@/components/packet-view";
import { requireProfile } from "@/lib/auth";
import { getCase } from "@/lib/cases";

export const metadata: Metadata = { title: "Record packet" };

export default async function PacketPage({ params }: PageProps<"/cases/[id]/packet">) {
  await requireProfile();
  const { case_code, claimant_alias } = await getCase((await params).id);
  return <PacketView kase={{ case_code, claimant_alias }} />;
}
