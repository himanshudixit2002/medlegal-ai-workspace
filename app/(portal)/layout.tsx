import Link from "next/link";
import { SafetyBadge } from "@/components/badges";
import { NavLinks, SignOutButton } from "@/components/nav";
import { requireProfile } from "@/lib/auth";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireProfile();

  return (
    <>
      <header className="sticky top-0 z-10 border-b border-line bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
          <Link href="/cases" className="font-bold text-petrol">
            MedLegal AI Workspace
          </Link>
          <NavLinks />
          <SafetyBadge />
          <div className="ml-auto flex items-center gap-3 text-sm">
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
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main>
    </>
  );
}
