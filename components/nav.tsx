"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const LINKS = [
  { href: "/cases", label: "Cases" },
  { href: "/audit-logs", label: "AI runs" },
];

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex gap-1">
      {LINKS.map(({ href, label }) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname.startsWith(href) ? "page" : undefined}
          className="rounded-md px-3 py-1.5 text-sm font-semibold text-muted hover:text-ink aria-[current=page]:bg-page aria-[current=page]:text-ink"
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="text-sm font-semibold text-muted hover:text-ink"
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
