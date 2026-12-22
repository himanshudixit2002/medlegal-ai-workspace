"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PendingBar } from "./pending";

const TABS = [
  ["", "Overview"],
  ["/review", "Review"],
  ["/timeline", "Timeline"],
  ["/medical", "Medical"],
  ["/bills", "Bills"],
  ["/records", "Records"],
  ["/ask", "Ask"],
  ["/drafts", "Drafts"],
  ["/follow-up", "Follow-up"],
  ["/activity", "Activity"],
  ["/report", "Report"],
] as const;

export function CaseTabs({ caseId }: { caseId: string }) {
  const pathname = usePathname();
  const base = `/cases/${caseId}`;
  return (
    <nav aria-label="Case" className="-mx-4 overflow-x-auto border-b border-line px-4 [scrollbar-width:none] sm:mx-0 sm:px-0" data-no-print>
      <ul className="flex gap-5">
        {TABS.map(([path, label]) => (
          <li key={path}>
            <Link
              href={base + path}
              aria-current={pathname === base + path ? "page" : undefined}
              className="tab relative"
            >
              {label}
              <PendingBar />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
