import type { Metadata } from "next";
import Link from "next/link";
import { MarkRead } from "@/components/mark-read";
import { requireProfile } from "@/lib/auth";
import { getPersonNames } from "@/lib/cases";
import { formatDateTime } from "@/lib/format";
import { getNotifications } from "@/lib/notifications";

export const metadata: Metadata = { title: "Notifications" };

const MESSAGES: Record<string, { text: string; tab: string }> = {
  assigned: { text: "assigned you this case", tab: "" },
  ready_for_review: { text: "ran the analysis. It's ready for you to review", tab: "/review" },
  approved: { text: "approved the summary", tab: "/report" },
  reopened: { text: "reopened the case", tab: "" },
  mentioned: { text: "mentioned you", tab: "/activity" },
  task_assigned: { text: "gave you a task", tab: "/follow-up" },
};

export default async function NotificationsPage() {
  await requireProfile();
  const [notifications, names] = await Promise.all([getNotifications(), getPersonNames()]);
  const unread = notifications.some((item) => !item.read_at);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Notifications</h1>
        {unread && <MarkRead />}
      </div>
      {notifications.length === 0 ? (
        <div className="card px-6 py-12">
          <p className="font-semibold">You&apos;re all caught up</p>
          <p className="mt-1 text-sm text-muted">You&apos;ll hear about assignments, mentions, approvals, and tasks here.</p>
        </div>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden">
          {notifications.map((item) => {
            const message = MESSAGES[item.kind] ?? { text: item.kind.replaceAll("_", " "), tab: "" };
            return (
              <li key={item.id} className={item.read_at ? "" : "bg-petrol/5"}>
                <Link href={`/cases/${item.case_id}${message.tab}`} className="block px-5 py-3 text-sm hover:bg-page">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <span>
                      {!item.read_at && <span className="mr-2 inline-block size-2 rounded-full bg-petrol" aria-label="Unread" />}
                      <span className="font-semibold">{(item.actor_id && names[item.actor_id]) || "Someone"}</span> {message.text}
                    </span>
                    <time dateTime={item.created_at} className="text-xs text-muted">
                      {formatDateTime(item.created_at)}
                    </time>
                  </span>
                  <span className="text-muted">{item.case && `${item.case.claimant_alias}, ${item.case.case_code}`}</span>
                  {item.body && <span className="mt-1 line-clamp-2">{item.body}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
