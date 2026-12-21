import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // From Next.js 16.3, `next dev` adds a block of its own to AGENTS.md when a
  // coding agent runs it, and from 16.5 a second one with upgrade reminders
  // (`agentUpgrade`, which also has `next build` check for upgrades). This
  // repo's AGENTS.md and CLAUDE.md are written by hand (see CLAUDE.md), and
  // upgrades are done on purpose, so both are turned off.
  agentRules: false,
  experimental: { agentUpgrade: false },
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
  // The photo check (src/lib/photo-filter-server.ts) runs TensorFlow.js with
  // its WebAssembly backend, which reads its .wasm files from its own folder,
  // and the model's weights load from nsfwjs's folder. Left out of the
  // bundle, they load from node_modules as they are.
  serverExternalPackages: ["nsfwjs", "@tensorflow/tfjs", "@tensorflow/tfjs-backend-wasm"],
  // The pictures of invitations, lists and profiles read their fonts from disk
  // (src/lib/share-card-server.tsx), so they go in each one's function. An
  // invitation's also reads the scene behind it (src/lib/scene-card-server.tsx).
  outputFileTracingIncludes: {
    // Any page's server actions can save a photo, and the app's
    // /api/app/action runs them too.
    "/**": [
      "./node_modules/@tensorflow/tfjs-backend-wasm/dist/*.wasm",
      "./node_modules/nsfwjs/dist/models/mobilenet_v2_mid/**",
    ],
    "/api/event-card/[file]": ["./src/assets/fonts/card/**", "./public/scenes/*-wide.webp"],
    "/api/list-card/[file]": ["./src/assets/fonts/card/**", "./public/scenes/*-wide.webp"],
    "/api/group-gift-card": ["./src/assets/fonts/card/**"],
    "/api/profile-card/[file]": ["./src/assets/fonts/card/**"],
  },
  // nsfwjs ships three models, and only MobileNetV2Mid is used. The other two
  // would add 34 MB to every function.
  outputFileTracingExcludes: {
    "/**": ["./node_modules/nsfwjs/dist/models/inception_v3/**", "./node_modules/nsfwjs/dist/models/mobilenet_v2/**"],
  },
};

export default nextConfig;
