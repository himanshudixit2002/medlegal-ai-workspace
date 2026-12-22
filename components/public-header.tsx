import Link from "next/link";
import { SafetyBadge } from "./badges";

export function PublicHeader() {
  return (
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-1.5 px-4 py-3 sm:px-6">
        <Link href="/" className="font-bold text-petrol">
          MedLegal AI
          <span className="max-sm:hidden"> Workspace</span>
        </Link>
        <div className="max-sm:order-1">
          <SafetyBadge />
        </div>
        <Link href="/login" className="link ml-auto text-sm">
          Log in
        </Link>
      </div>
    </header>
  );
}
