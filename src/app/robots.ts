import type { MetadataRoute } from "next";
import { SITE_ORIGIN } from "@/lib/site-origin";

// Served at /robots.txt. It keeps crawlers out of pages that need an account or
// do nothing without one. It doesn't block /r, /e or /u: a list, event or
// profile that shouldn't be in search results says so in its own page
// (robots noindex), and a crawler blocked here could never read that.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/dashboard", "/support", "/share", "/api/", "/auth/", "/extension/", "/ingest/", "/welcome", "/email-changed"],
    },
    sitemap: `${SITE_ORIGIN}/sitemap.xml`,
  };
}
