import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./env";

const PUBLIC_PAGES = new Set(["/", "/login", "/demo"]);

/** Refreshes the session cookie and sends signed-out visitors to /login. */
export async function updateSession(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // API routes return their own 401s.
  const isPublic = PUBLIC_PAGES.has(pathname) || pathname.startsWith("/share/") || pathname.startsWith("/api/");

  const redirectToLogin = (from?: NextResponse) => {
    const redirect = NextResponse.redirect(new URL("/login", request.url));
    from?.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  };

  if (!isSupabaseConfigured) return isPublic ? NextResponse.next() : redirectToLogin();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, headers) => {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  return data?.claims || isPublic ? response : redirectToLogin(response);
}
