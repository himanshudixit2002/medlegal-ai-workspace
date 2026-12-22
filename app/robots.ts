import type { MetadataRoute } from "next";

/** Only the public pages are worth indexing. Everything else needs a login. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: ["/$", "/demo"], disallow: "/" } };
}
