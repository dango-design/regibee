// Named clicks the server can't see, sent to PostHog (analytics) from the
// browser. PostHog is started in src/instrumentation-client.ts; when it isn't
// (no key, the phone app's web view, Storybook), these do nothing.
//
// Like the server's events, these carry no names, links or anything about a
// gift idea. See "Analytics" in CLAUDE.md.

import posthog from "posthog-js";
import type { SignupSource } from "@/lib/signup-source";

/** Every click the browser sends, with the only properties it may carry. Two are views, not clicks. */
export type ClickEvents = {
  /** A guest had the offer of an account on screen (src/components/account-prompt.tsx). `context` is which wording. */
  account_offer_seen: { context: "rsvp" | "quiet" | "gift" };
  account_offer_clicked: { context: "rsvp" | "quiet" | "gift"; choice: "sign_up" | "log_in" };
  /** The X on the card, which hides it for good in that browser. */
  account_offer_closed: { context: "rsvp" | "quiet" | "gift" };
  /**
   * Someone really used the sign-up page (src/lib/use-count-signup-opened.ts).
   * `source` is the kind of page or email that led there, never which one.
   */
  signup_opened: { source: SignupSource };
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
