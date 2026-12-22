import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Everything except static files and the files that make the app installable.
  matcher: ["/((?!_next/static|_next/image|icons/|icon.svg|apple-icon|manifest.webmanifest|robots.txt|sw.js|offline.html).*)"],
};
