import Link from "next/link";
import { SafetyBadge } from "@/components/badges";
import { InstallButton } from "@/components/install";
import { CommandPalette } from "@/components/command-palette";
import { NavLinks, NotificationBell, SignOutButton, TabBar } from "@/components/nav";
import { requireProfile } from "@/lib/auth";
import { getCaseOverviews } from "@/lib/cases";
import { getNotifications } from "@/lib/notifications";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireProfile();
  const [cases, notifications] = await Promise.all([getCaseOverviews(), getNotifications()]);
  const paletteCases = cases.map(({ id, case_code, claimant_alias, specialty, has_output }) => ({ id, case_code, claimant_alias, specialty, has_output }));

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-line bg-surface" data-no-print>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-1.5 px-4 py-2.5 sm:px-6">
          <Link href="/home" className="font-bold text-petrol">
            MedLegal AI
            <span className="max-sm:hidden"> Workspace</span>
          </Link>
          <NavLinks />
          <div className="max-md:order-1">
            <SafetyBadge />
          </div>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <CommandPalette cases={paletteCases} role={profile.role} />
            <NotificationBell unread={notifications.filter((item) => !item.read_at).length} />
            <InstallButton />
            <span className="hidden text-muted lg:inline">{profile.full_name || profile.email}</span>
            <span
              className={`rounded px-2 py-0.5 text-xs font-semibold text-white ${
                profile.role === "reviewer" ? "bg-ink" : "bg-petrol"
              }`}
            >
              {profile.role === "reviewer" ? "Reviewer" : "Staff"}
            </span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 pt-6 pb-[calc(var(--tab-bar)+2rem)] sm:px-6 md:pt-8 print:p-0">{children}</main>
      <TabBar />
    </>
  );
}
