import type { MetadataRoute } from "next";
import { OCCASION_PAGES } from "@/lib/occasion-pages";
import { SITE_ORIGIN } from "@/lib/site-origin";

// The pages search engines should know about, served at /sitemap.xml. Only
// public pages that describe Regibee: people's lists, events and profiles are
// shared by link, and most of them ask not to be indexed.
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    "/",
    ...OCCASION_PAGES.map((page) => page.path),
    "/demo",
    "/demo/dashboard",
    "/signup",
    "/login",
    "/privacy",
    "/terms",
  ];
  return paths.map((path) => ({ url: `${SITE_ORIGIN}${path}` }));
}
