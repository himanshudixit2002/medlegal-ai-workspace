import type { Metadata } from "next";
import { CaseTasks } from "@/components/case-tasks";
import { RecordRequests } from "@/components/record-requests";
import { requireProfile } from "@/lib/auth";
import { getCase, getCaseTasks, getClaims, getPeople, getRecordRequests } from "@/lib/cases";

export const metadata: Metadata = { title: "Follow-up" };

export default async function FollowUpPage({ params }: PageProps<"/cases/[id]/follow-up">) {
  const profile = await requireProfile();
  const kase = await getCase((await params).id);
  const [claims, requests, tasks, people] = await Promise.all([
    getClaims(kase.current_run_id),
    getRecordRequests(kase.id),
    getCaseTasks(kase.id),
    getPeople(),
  ]);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-10">
      <CaseTasks caseId={kase.id} claims={claims} tasks={tasks} people={people} today={today} />
      <RecordRequests caseId={kase.id} claims={claims} requests={requests} canEdit={profile.role === "staff"} today={today} />
    </div>
  );
}
