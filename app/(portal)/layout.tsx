import Link from "next/link";
import { AccountMenu } from "@/components/account-menu";
import { SafetyBadge } from "@/components/badges";
import { CommandPalette } from "@/components/command-palette";
import { NavLinks, NotificationBell, TabBar } from "@/components/nav";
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
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-1.5 px-4 py-2.5 sm:px-6">
          <Link href="/home" className="font-bold text-petrol">
            MedLegal AI
            <span className="max-xl:hidden"> Workspace</span>
          </Link>
          <NavLinks />
          <div className="max-md:order-1">
            <SafetyBadge />
          </div>
          <div className="ml-auto flex items-center gap-1.5 text-sm">
            <CommandPalette cases={paletteCases} role={profile.role} />
            <NotificationBell unread={notifications.filter((item) => !item.read_at).length} />
            <AccountMenu profile={profile} />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 pt-6 pb-[calc(var(--tab-bar)+2rem)] sm:px-6 md:pt-8 print:p-0">{children}</main>
      <TabBar />
    </>
  );
}
