import type { NextConfig } from "next";
import { existsSync, statSync } from "node:fs";
import path from "node:path";

// In a git worktree, .git is a file. A worktree's folder is inside the main
// checkout, and Next.js takes the outermost package-lock.json it finds for the
// project's root. That root holds every other worktree too, so a dev server
// there was slow enough for tests to time out. A worktree that has run
// `npm ci` is its own root instead. One that hasn't borrows the main
// checkout's packages, and needs Next.js's choice to find them.
const ownWorktree =
  statSync(path.join(__dirname, ".git"), { throwIfNoEntry: false })?.isFile() &&
  existsSync(path.join(__dirname, "node_modules/next"));

const nextConfig: NextConfig = {
  ...(ownWorktree ? { turbopack: { root: __dirname } } : {}),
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
  async headers() {
    return [
      // Which links open the iPhone app. Apple wants it served as JSON, and its
      // name has no extension to say so. See "How links open the app" in
      // mobile/README.md.
      {
        source: "/.well-known/apple-app-site-association",
        headers: [{ key: "Content-Type", value: "application/json" }],
      },
      // The invitations' scenes (src/lib/event-scenes.ts). Their addresses carry
      // a version, so browsers and the phone app can keep them.
      { source: "/scenes/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
  // PostHog's API paths end in a slash, which Next.js would otherwise redirect.
  skipTrailingSlashRedirect: true,
  // The pictures of invitations, lists and profiles read their fonts from disk
  // (src/lib/share-card-server.tsx), so they go in each one's function. An
  // invitation's also reads the scene behind it (src/lib/scene-card-server.tsx).
  outputFileTracingIncludes: {
    "/api/event-card/[file]": ["./src/assets/fonts/card/**", "./public/scenes/*-wide.webp"],
    "/api/list-card/[file]": ["./src/assets/fonts/card/**", "./public/scenes/*-wide.webp"],
    "/api/group-gift-card": ["./src/assets/fonts/card/**"],
    "/api/profile-card/[file]": ["./src/assets/fonts/card/**"],
  },
};

export default nextConfig;
