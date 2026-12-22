import type { Metadata } from "next";
import { RecordRequests } from "@/components/record-requests";
import { requireProfile } from "@/lib/auth";
import { getCase, getClaims } from "@/lib/cases";
import { createClient } from "@/lib/supabase/server";
import type { RecordRequest } from "@/lib/types";

export const metadata: Metadata = { title: "Follow-up" };

export default async function FollowUpPage({ params }: PageProps<"/cases/[id]/follow-up">) {
  const profile = await requireProfile();
  const kase = await getCase((await params).id);
  const supabase = await createClient();
  const [claims, requests] = await Promise.all([
    getClaims(kase.current_run_id),
    supabase
      .from("record_requests")
      .select("id, record_name, recipient, letter, status, sent_on, follow_up_on, created_at")
      .eq("case_id", kase.id)
      .order("created_at")
      .overrideTypes<RecordRequest[], { merge: false }>(),
  ]);
  if (requests.error) throw new Error(`Could not load record requests: ${requests.error.message}`);

  return <RecordRequests caseId={kase.id} claims={claims} requests={requests.data} canEdit={profile.role === "staff"} today={new Date().toISOString().slice(0, 10)} />;
}
