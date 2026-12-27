// What Home says about each update, for the website (src/components/dashboard-home.tsx)
// and the phone app's Home tab. The loader is src/lib/dashboard-page.ts.
// Shared with the app through @shared/*, so only relative type imports.

import type {
  DashboardAddressRequest,
  DashboardEvent,
  DashboardFollowingUpdate,
  DashboardHostInvite,
  DashboardRsvpRequest,
  DashboardUpdate,
} from "./dashboard-page-types";

/** How far back Home looks for updates. */
export const UPDATE_DAYS = 14;
/** How many updates "On your lists" shows. */
export const UPDATES_SHOWN = 5;
/** How many lists "From people you follow" shows. */
export const FOLLOWING_UPDATES_SHOWN = 3;
/** How many unanswered invitations "Needs you" shows. The rest are on the Events tab. */
export const RSVP_REQUESTS_SHOWN = 3;
/** How many follow requests "Needs you" shows. The rest are on the Account page. */
export const FOLLOW_REQUESTS_SHOWN = 3;
/** How many days ahead Home shows birthdays of people the user follows. */
export const HOME_BIRTHDAY_DAYS = 14;
/** How many of the user's lists Home shows before "See all". */
export const HOME_LISTS_SHOWN = 4;

/** A piece of an update's sentence. `strong` pieces show in bold. */
export interface TextPart {
  text: string;
  strong?: boolean;
}

/** The sentence for an update on the user's lists or events. */
export function homeUpdateText(update: DashboardUpdate): TextPart[] {
  const target = update.targetTitle;
  const one = update.count === 1;
  switch (update.kind) {
    case "gifts":
      if (one && update.name) {
        return update.itemTitle
          ? [{ text: update.name, strong: true }, { text: ` is giving ${update.itemTitle} from ${target}` }]
          : [{ text: update.name, strong: true }, { text: ` is giving a gift from ${target}` }];
      }
      return [{ text: one ? "1 gift" : `${update.count} gifts`, strong: true }, { text: ` on ${target}` }];
    case "items": {
      const who = update.name ?? "A co-manager";
      const what = one && update.itemTitle ? update.itemTitle : `${update.count} items`;
      return [{ text: who, strong: true }, { text: ` added ${what} to ${target}` }];
    }
    case "suggestions":
      if (one && update.name) {
        return update.itemTitle
          ? [{ text: update.name, strong: true }, { text: ` suggested ${update.itemTitle} for ${target}` }]
          : [{ text: update.name, strong: true }, { text: ` suggested something for ${target}` }];
      }
      return [{ text: one ? "1 suggestion" : `${update.count} suggestions`, strong: true }, { text: ` for ${target}` }];
    case "rsvps":
      if (one && update.name) {
        return [{ text: update.name, strong: true }, { text: update.yes === 1 ? ` said yes to ${target}` : ` replied to ${target}` }];
      }
      if (update.yes === update.count) {
        return [{ text: `${update.count} people`, strong: true }, { text: ` said yes to ${target}` }];
      }
      return [{ text: one ? "1 reply" : `${update.count} replies`, strong: true }, { text: ` to ${target}` }];
  }
}

/** The sentence for items someone the user follows added. */
export function followingUpdateText(update: DashboardFollowingUpdate): TextPart[] {
  const what = update.count === 1 && update.items[0] ? update.items[0].title : `${update.count} items`;
  return [{ text: update.ownerName, strong: true }, { text: ` added ${what} to ${update.listTitle}` }];
}

/**
 * The sentence for a co-host invitation in "Needs you", in the Events tab's
 * words: "Ana asked you to co-host Game night".
 */
export function hostInviteText(invite: Pick<DashboardHostInvite, "inviterName" | "title">): TextPart[] {
  return [
    { text: invite.inviterName, strong: true },
    { text: " asked you to co-host " },
    { text: invite.title, strong: true },
  ];
}

/** The sentence for a guest who asked for the user's address: "Alex Kim asked for your address". */
export function addressRequestText(request: Pick<DashboardAddressRequest, "name">): TextPart[] {
  return [{ text: request.name, strong: true }, { text: " asked for your address" }];
}

/** Where a co-host invitation is accepted: the website's /host-invite/<token>. */
export function hostInvitePath(invite: Pick<DashboardHostInvite, "token">): string {
  return `/host-invite/${encodeURIComponent(invite.token)}`;
}

/** The whole sentence as plain text, for screen readers and tests. */
export function plainText(parts: TextPart[]): string {
  return parts.map((part) => part.text).join("");
}

/**
 * When something happened, as Home shows it: "Just now", "5 minutes ago",
 * "3 hours ago", "Yesterday", "4 days ago", then the date. It counts whole
 * hours and days back from `now`, so it reads the same in any time zone.
 */
export function timeAgo(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * The event Home puts first, in a large card: one that's on now, or else one
 * today or tomorrow, that the user hosts or is going to. Null when there's
 * none. The loader leaves out events that are over, so a date before `today`
 * is one still on past midnight. `today` is YYYY-MM-DD.
 */
export function featuredEvent(
  events: DashboardEvent[],
  today: string,
): { event: DashboardEvent; when: "Now" | "Today" | "Tomorrow" } | null {
  const tomorrow = addDays(today, 1);
  const going = events.filter(
    (event) => event.eventDate <= tomorrow && (event.role === "host" || (event.role === "guest" && event.rsvp === "yes")),
  );
  const event = going.find((e) => e.onNow) ?? going[0];
  if (!event) return null;
  return { event, when: event.onNow ? "Now" : event.eventDate === tomorrow ? "Tomorrow" : "Today" };
}

/**
 * The events for "Coming up": the ones Home doesn't already show in its large
 * card (`featuredId`) or among the invitations to answer in "Needs you".
 */
export function comingUpEvents(
  events: DashboardEvent[],
  featuredId: string | undefined,
  rsvpRequests: Pick<DashboardRsvpRequest, "id">[],
): DashboardEvent[] {
  const waiting = new Set(rsvpRequests.map((request) => request.id));
  return events.filter((event) => event.id !== featuredId && !waiting.has(event.id));
}

/** Whether a birthday on `date` (YYYY-MM-DD) is close enough to show on Home. */
export function birthdayIsSoon(date: string, today: string): boolean {
  return date >= today && date <= addDays(today, HOME_BIRTHDAY_DAYS);
}

/** "Today", "Tomorrow", or "In 10 days", for a date from today on. */
export function daysUntil(date: string, today: string): string {
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}
