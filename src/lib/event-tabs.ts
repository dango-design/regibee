// The tabs on an event's host page (/dashboard/events/<id>), under the band in
// the invitation's color. The page keeps the open tab in its address as
// ?tab=<id>, so a link can open one and Back returns to the one before.
//
// This file has no imports, so the phone app can share it.

export type EventTab =
  | "overview"
  | "guests"
  | "messages"
  | "planning"
  | "signups"
  | "gifts"
  | "exchange"
  | "comments"
  | "photos"
  | "settings";

export const EVENT_TAB_LABELS: Record<EventTab, string> = {
  overview: "Overview",
  guests: "Guests",
  messages: "Messages",
  planning: "Planning",
  signups: "Sign-ups",
  gifts: "Gifts",
  exchange: "Gift exchange",
  comments: "Comments",
  photos: "Photos",
  settings: "Settings",
};

/** The ids of groups on Settings that links on other tabs scroll to. */
export const SETTINGS_PART = { rsvps: "rsvp-settings", emails: "email-settings", exchange: "exchange-settings" } as const;

export interface EventTabContext {
  /** The event has gifts, or its occasion usually does (usuallyHasGifts). */
  gifts: boolean;
  /** The event has a sign-up sheet. */
  signups: boolean;
  /** The event has a gift exchange. */
  exchange: boolean;
  /** Comments are on. */
  comments: boolean;
  /** The album is on (src/lib/event-photos.ts). The phone app has no Photos tab yet, so it sends none. */
  photos?: boolean;
  /** A host has started the event's plan (src/lib/event-planning.ts) and the tab isn't hidden. App builds from before the app's Planning tab send none. */
  planning?: boolean;
}

/**
 * The tabs an event shows, in order. Planning, Sign-ups and Gift exchange get
 * a tab once the host adds one. An event without gifts, like a game night, has no Gifts
 * tab until the host adds some: its Overview offers them instead.
 */
export function eventTabs(context: EventTabContext): EventTab[] {
  const tabs: EventTab[] = ["overview", "guests", "messages"];
  if (context.planning) tabs.push("planning");
  if (context.signups) tabs.push("signups");
  if (context.gifts) tabs.push("gifts");
  if (context.exchange) tabs.push("exchange");
  if (context.comments) tabs.push("comments");
  if (context.photos) tabs.push("photos");
  tabs.push("settings");
  return tabs;
}

/** The tab named in the address, or Overview for anything else, such as a tab this event doesn't have. */
export function readEventTab(value: unknown, tabs: EventTab[]): EventTab {
  return typeof value === "string" && (tabs as string[]).includes(value) ? (value as EventTab) : "overview";
}
