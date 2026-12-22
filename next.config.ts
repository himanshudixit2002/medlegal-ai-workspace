import type { NextConfig } from "next";

const securityHeaders = [
  // Nobody can put this site in a frame and trick someone into clicking Approve.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Case ids and share links must not leak to other sites.
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
  // Pin the root so a stray lockfile in a parent folder can't change it.
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;
