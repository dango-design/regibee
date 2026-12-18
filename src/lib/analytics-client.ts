// Named clicks the server can't see, sent to PostHog (analytics) from the
// browser. PostHog is started in src/instrumentation-client.ts; when it isn't
// (no key, the phone app's web view, Storybook), these do nothing.
//
// Like the server's events, these carry no names, links or anything about a
// gift idea. See "Analytics" in CLAUDE.md.

import posthog from "posthog-js";

/** Every click the browser sends, with the only properties it may carry. One is a view, not a click. */
export type ClickEvents = {
  /** A guest had the offer of an account on screen (src/components/account-prompt.tsx). `context` is which wording. */
  account_offer_seen: { context: "rsvp" | "quiet" | "gift" };
  account_offer_clicked: { context: "rsvp" | "quiet" | "gift"; choice: "sign_up" | "log_in" };
  /** Someone copied or shared a list's, an event's, a profile's or one item's link to send it. */
  link_copied: { page: "list" | "event" | "item" | "profile" };
};

export function trackClick<E extends keyof ClickEvents>(event: E, properties: ClickEvents[E]): void {
  try {
    if (!posthog.__loaded) return;
    posthog.capture(event, { ...properties, platform: "web" });
  } catch {
    // Counting must never break the page.
  }
}
