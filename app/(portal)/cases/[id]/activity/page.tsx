import type { Metadata } from "next";
import { CommentForm } from "@/components/comment-form";
import { buildFeed, type ActivityRow } from "@/lib/activity";
import { requireProfile } from "@/lib/auth";
import { getCase, getPeople, getPersonNames } from "@/lib/cases";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Activity" };

const LIMIT = 500;

export default async function ActivityPage({ params }: PageProps<"/cases/[id]/activity">) {
  await requireProfile();
  const kase = await getCase((await params).id);
  const supabase = await createClient();
  type Comment = { id: string; author_id: string | null; body: string; created_at: string };
  const [names, people, activity, comments] = await Promise.all([
    getPersonNames(),
    getPeople(),
    supabase
      .from("activity")
      .select("id, actor_id, action, detail, created_at")
      .eq("case_id", kase.id)
      .order("created_at", { ascending: false })
      .limit(LIMIT)
      .overrideTypes<ActivityRow[], { merge: false }>(),
    supabase
      .from("comments")
      .select("id, author_id, body, created_at")
      .eq("case_id", kase.id)
      .order("created_at", { ascending: false })
      .limit(LIMIT)
      .overrideTypes<Comment[], { merge: false }>(),
  ]);
  if (activity.error || comments.error) {
    throw new Error(`Could not load activity: ${(activity.error ?? comments.error)!.message}`);
  }
  const feed = buildFeed(activity.data, comments.data, names);

  return (
    <div className="max-w-3xl space-y-8">
      <CommentForm caseId={kase.id} people={people} />
      <ol className="card divide-y divide-line">
        {feed.map((entry) => (
          <li key={entry.key} className="px-5 py-3 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <p>
                <span className="font-semibold">{entry.actor}</span> {entry.text}
              </p>
              <time dateTime={entry.at} className="text-xs text-muted">
                {formatDateTime(entry.at)}
              </time>
            </div>
            {entry.comment && <p className="mt-1.5 rounded-md bg-page px-3 py-2 whitespace-pre-line">{entry.comment}</p>}
            {entry.items && (
              <details className="mt-1">
                <summary className="text-muted">Show claims</summary>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {entry.items.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </details>
            )}
          </li>
        ))}
        {feed.length === 0 && <li className="px-5 py-3 text-sm text-muted">No activity recorded yet.</li>}
      </ol>
    </div>
  );
}
