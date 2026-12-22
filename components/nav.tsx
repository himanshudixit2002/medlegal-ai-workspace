"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Icon, type IconName } from "./icons";
import { PendingBar } from "./pending";

const LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: "/home", label: "Home", icon: "home" },
  { href: "/cases", label: "Cases", icon: "folder" },
  { href: "/tasks", label: "Tasks", icon: "tasks" },
  { href: "/insights", label: "Insights", icon: "chart" },
  { href: "/audit-logs", label: "AI runs", icon: "list" },
];

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="hidden gap-1 md:flex">
      {LINKS.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname.startsWith(href) ? "page" : undefined}
          className="relative rounded-md px-3 py-1.5 text-sm font-semibold text-muted hover:text-ink aria-[current=page]:bg-page aria-[current=page]:text-ink"
        >
          {label}
          <PendingBar />
        </Link>
      ))}
    </nav>
  );
}

/** Phones: the main navigation, within reach of a thumb. */
export function TabBar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      data-tab-bar
      data-no-print
      className="fixed inset-x-0 bottom-0 z-10 grid h-(--tab-bar) grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {LINKS.map(({ href, label, icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname.startsWith(href) ? "page" : undefined}
          className="relative flex flex-col items-center justify-center gap-0.5 text-xs font-semibold text-muted aria-[current=page]:text-petrol"
        >
          <Icon name={icon} />
          {label}
          <PendingBar />
        </Link>
      ))}
    </nav>
  );
}

export function NotificationBell({ unread }: { unread: number }) {
  return (
    <Link
      href="/notifications"
      aria-label={unread === 0 ? "Notifications" : `Notifications, ${unread} unread`}
      className="relative inline-flex size-9 items-center justify-center rounded-md text-muted hover:bg-page hover:text-ink"
    >
      <Icon name="bell" />
      {unread > 0 && (
        <span className="absolute -top-0.5 -right-0.5 min-w-4.5 rounded-full bg-[#b91c1c] px-1 text-center text-[11px] leading-4.5 font-bold text-white" aria-hidden>
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="menu-item"
      onClick={async () => {
        await createClient().auth.signOut({ scope: "local" });
        router.replace("/login");
        router.refresh();
      }}
    >
      Log out
    </button>
  );
}
