"use client";

import { useLinkStatus } from "next/link";

/** Shows at once that a tapped link is loading. Goes inside a <Link> with position: relative. */
export function PendingBar() {
  const { pending } = useLinkStatus();
  return pending ? <span className="pending-bar absolute inset-x-0 -bottom-px h-0.5 rounded bg-petrol" aria-hidden /> : null;
}
