// Starts PostHog (analytics) in the browser. Next.js runs this file once, before
// the page becomes interactive. It also adds the listener that lets an open
// editor catch the Back button (src/lib/back-guard.ts).
//
// The browser sends page views, a few named clicks (trackClick in
// src/lib/analytics-client.ts), heatmaps (where people click and scroll) and
// session recordings. It never says which account is signed in: what accounts
// do is counted on the server (src/lib/analytics-server.ts). See "Analytics"
// in CLAUDE.md.
//
// What it keeps in the browser: a random visitor id and session id, in session
// storage, which the browser clears when the tab closes. Recordings need a
// session id that lasts across page loads, and PostHog's cookieless mode
// doesn't record. Nothing goes in cookies or local storage.
//
// What keeps it private:
// - Every address goes through src/lib/analytics-urls.ts first, which hides
//   list slugs, invite tokens and ids, and drops page titles. In recordings,
//   the same rules clean every link, image address and word on the page.
// - Recordings hide everything typed into a field. Gift idea and support pages
//   send nothing and aren't recorded, and their pieces carry the ph-no-capture
//   class as a second guard, which PostHog records as a blank box.
// - A browser that sends Do Not Track sends nothing (the privacy policy says so).
// - No autocapture, no surveys, no network or console capture.
//
// Events go to /ingest on our own domain, which next.config.ts passes on to
// PostHog, so ad blockers don't drop them.

import posthog from "posthog-js";
import { isUntrackedPath, scrubAttribute, scrubEventProperties, scrubLinksInText, scrubUrl } from "@/lib/analytics-urls";
import { listenForBack } from "@/lib/back-guard";
import { IN_APP_COOKIE } from "@/lib/in-app";

// Before PostHog starts, so it doesn't count a Back that an editor caught.
listenForBack();

const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;

// The phone app's web view counts its own screens (mobile/src/lib/analytics.ts).
const inApp = typeof document !== "undefined" && document.cookie.split("; ").some((c) => c.startsWith(`${IN_APP_COOKIE}=`));

const enabled = Boolean(key) && !inApp;

if (enabled && key) {
  const origin = window.location.origin;
  posthog.init(key, {
    api_host: "/ingest",
    ui_host: "https://us.posthog.com",
    defaults: "2026-01-30",
    persistence: "sessionStorage",
    person_profiles: "never",
    capture_pageview: "history_change",
    capture_pageleave: false,
    autocapture: false,
    rageclick: false,
    capture_dead_clicks: false,
    capture_heatmaps: true,
    capture_exceptions: false,
    capture_performance: false,
    // Recording starts only when it's turned on in the PostHog project's
    // settings, which also set how many sessions are recorded. A gift idea or
    // support page as the first page starts with it off (see
    // onRouterTransitionStart and syncRecording below).
    disable_session_recording: isUntrackedPath(window.location.pathname),
    session_recording: {
      maskAllInputs: true,
      // Every word on the page goes through maskTextFn, which only cleans
      // secret links and leaves other words as they are.
      maskTextSelector: "*",
      maskTextFn: (text) => scrubLinksInText(text),
      maskAttributeFn: (_name, value) => scrubAttribute(value, origin),
      // The page's address, which the recording keeps for each page.
      maskCapturedNetworkRequestFn: (request) => ({ ...request, name: request.name ? scrubUrl(request.name) : request.name }),
      // Leaves out scripts, comments and the head's social tags (which hold
      // the page's address and title).
      slimDOMOptions: "all",
      captureJsonLd: false,
      recordHeaders: false,
      recordBody: false,
    },
    enable_recording_console_log: false,
    disable_surveys: true,
    disable_product_tours: true,
    disable_conversations: true,
    disable_web_experiments: true,
    mask_all_text: true,
    mask_all_element_attributes: true,
    mask_personal_data_properties: true,
    respect_dnt: true,
    before_send: (event) => {
      if (!event) return null;
      // Recordings are guarded separately: they stop on these pages. A batch
      // sent from one can still hold the page before it.
      if (event.event !== "$snapshot" && isUntrackedPath(window.location.pathname)) return null;
      return {
        ...event,
        properties: scrubEventProperties(event.properties ?? {}, origin),
        ...(event.$set ? { $set: scrubEventProperties(event.$set, origin) } : {}),
        ...(event.$set_once ? { $set_once: scrubEventProperties(event.$set_once, origin) } : {}),
      };
    },
  });
}

let paused = enabled && isUntrackedPath(window.location.pathname);

/** Stops recording on a gift idea or support page, and starts it again off one. */
function syncRecording(path: string, { startAllowed }: { startAllowed: boolean }) {
  if (isUntrackedPath(path)) {
    if (!paused) posthog.stopSessionRecording();
    paused = true;
  } else if (paused && startAllowed) {
    paused = false;
    posthog.startSessionRecording();
  }
}

if (enabled) {
  // Next.js changes the address after the new page is on screen, and also for
  // a redirect, which onRouterTransitionStart doesn't see. Starting again only
  // here means the new recording's first picture is of the new page.
  for (const method of ["pushState", "replaceState"] as const) {
    const original = history[method].bind(history);
    history[method] = (...args: Parameters<History["pushState"]>) => {
      original(...args);
      syncRecording(window.location.pathname, { startAllowed: true });
    };
  }
  window.addEventListener("popstate", () => syncRecording(window.location.pathname, { startAllowed: true }));
}

/**
 * Next.js calls this before each move to another page, before the new page
 * shows, so recording stops before a gift idea or support page draws. It starts
 * again once the address has changed to a page that's recorded (above).
 */
export function onRouterTransitionStart(url: string) {
  if (!enabled) return;
  try {
    syncRecording(new URL(url, window.location.origin).pathname, { startAllowed: false });
  } catch {
    // Not an address: nothing to do.
  }
}
