import type { Metadata } from "next";
import { EmptyOutput } from "@/components/empty-output";
import { TimelineView } from "@/components/timeline-view";
import { requireProfile } from "@/lib/auth";
import { getCase, getClaims } from "@/lib/cases";

export const metadata: Metadata = { title: "Timeline" };

export default async function TimelinePage({ params }: PageProps<"/cases/[id]/timeline">) {
  const profile = await requireProfile();
  const kase = await getCase((await params).id);
  if (!kase.structured_output) return <EmptyOutput role={profile.role} />;
  return <TimelineView claims={await getClaims(kase.current_run_id)} incidentDate={kase.incident_date} />;
}
