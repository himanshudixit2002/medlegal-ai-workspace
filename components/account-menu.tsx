"use client";

import Link from "next/link";
import type { Profile } from "@/lib/types";
import { Icon } from "./icons";
import { InstallButton } from "./install";
import { SignOutButton } from "./nav";
import { ThemeButton } from "./theme";

/** The role stays visible in the header, and everything about the account is behind it. */
export function AccountMenu({ profile }: { profile: Profile }) {
  const role = profile.role === "reviewer" ? "Reviewer" : "Staff";
  return (
    <>
      <button
        type="button"
        popoverTarget="account-menu"
        aria-label={`${role} account menu`}
        className={`ml-1 rounded px-2.5 py-1 text-xs font-semibold ${profile.role === "reviewer" ? "bg-ink text-surface" : "bg-petrol text-on-petrol"}`}
      >
        {role}
      </button>
      <div
        id="account-menu"
        popover="auto"
        className="fixed inset-auto top-13 right-3 m-0 w-60 rounded-lg border border-line bg-surface p-1.5 text-ink shadow-xl sm:right-6"
      >
        <div className="border-b border-line px-3 pt-1.5 pb-2.5 text-sm">
          <p className="truncate font-semibold">{profile.full_name || profile.email}</p>
          <p className="truncate text-muted">{profile.email}</p>
        </div>
        <div className="pt-1.5">
          <ThemeButton asMenuItem />
          <Link
            href="/playbooks"
            onClick={(event) => event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover()}
            className="menu-item"
          >
            <Icon name="list" />
            Playbooks
          </Link>
          <InstallButton />
          <SignOutButton />
        </div>
      </div>
    </>
  );
}
