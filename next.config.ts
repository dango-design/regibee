import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The end-to-end tests run their own dev server against the local database
  // (see e2e/README.md). Its own folder keeps it from sharing compiled files,
  // which hold the Supabase address, with a dev server that uses production.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // PostHog (analytics) events from the browser go to /ingest on our own
  // domain, and these pass them on to PostHog's US servers. Ad blockers drop
  // requests to PostHog's own domains. See src/instrumentation-client.ts.
  async rewrites() {
    return [
      { source: "/ingest/static/:path*", destination: "https://us-assets.i.posthog.com/static/:path*" },
      { source: "/ingest/array/:path*", destination: "https://us-assets.i.posthog.com/array/:path*" },
      { source: "/ingest/:path*", destination: "https://us.i.posthog.com/:path*" },
    ];
  },
  // The invitations' scenes (src/lib/event-scenes.ts). Their addresses carry a
  // version, so browsers and the phone app can keep them.
  async headers() {
    return [
      { source: "/scenes/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
  // PostHog's API paths end in a slash, which Next.js would otherwise redirect.
  skipTrailingSlashRedirect: true,
  // The invitation picture for emails reads its fonts from disk
  // (src/app/api/event-card/[file]/route.tsx), and the scene behind it, so
  // they go in its function.
  outputFileTracingIncludes: {
    "/api/event-card/[file]": ["./src/assets/fonts/card/**", "./public/scenes/*-wide.webp"],
  },
};

export default nextConfig;
