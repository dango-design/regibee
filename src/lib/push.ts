// Push notifications to the phone app: the parts with no server code, so the
// unit tests can run them. push-server.ts sends them.
//
// Expo's push service delivers them to iPhone and Android
// (https://docs.expo.dev/push-notifications/sending-notifications/). The app
// saves each phone's Expo push token in push_tokens after sign-in.
//
// Never put a gift idea in a push, and never tell an owner about a gift they
// hid from themselves. The senders in email.ts and push-server.ts use the
// same rules as the emails.

import { dayBeforeSubject } from "./event-updates.ts";
import { thanksSubject } from "./gift-thanks.ts";

/** What a person sees, and the app screen a tap opens. */
export interface PushNotice {
  title: string;
  body?: string;
  /** An app route, like "/events/<id>". */
  path: string;
  /**
   * Where a tap goes instead, when that's a tab of a screen
   * ("/events/<id>?tab=comments"), a page of the website the app shows
   * ("/address-request/<id>") or a guest's own invitation
   * (ownInvitationPath). App builds that don't know it open `path`, so
   * `path` must work alone.
   */
  opens?: string;
}

/** One message in Expo's format. */
export interface ExpoPushMessage {
  to: string;
  title: string;
  body?: string;
  /** `ref` names the push's row in push_sends, so the app can say it was tapped. */
  data: { path: string; opens?: string; ref?: string };
  sound: "default";
  /** The app's Android channel (mobile/src/lib/push.ts). */
  channelId: "default";
}

/** Expo's answer for one message, in the order they were sent. */
export type ExpoPushTicket =
  | { status: "ok"; id: string }
  | { status: "error"; message?: string; details?: { error?: string } };

/** Expo takes at most 100 messages in one request. */
export const EXPO_PUSH_BATCH = 100;

// iOS shows about this much on a lock screen, and Expo refuses a message over 4 KB.
const TITLE_MAX = 120;
const BODY_MAX = 240;

export function isExpoPushToken(token: string): boolean {
  return token.length <= 200 && /^Expo(nent)?PushToken\[[^\]]+\]$/.test(token);
}

function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

/** The messages for one notice, one per token, in batches Expo accepts. */
export function expoMessages(tokens: string[], notice: PushNotice): ExpoPushMessage[][] {
  const title = clip(notice.title, TITLE_MAX);
  const body = notice.body ? clip(notice.body, BODY_MAX) : undefined;
  const messages = [...new Set(tokens)].filter(isExpoPushToken).map(
    (to): ExpoPushMessage => ({
      to,
      title,
      ...(body ? { body } : {}),
      data: { path: notice.path, ...(notice.opens ? { opens: notice.opens } : {}) },
      sound: "default",
      channelId: "default",
    })
  );
  const batches: ExpoPushMessage[][] = [];
  for (let start = 0; start < messages.length; start += EXPO_PUSH_BATCH) {
    batches.push(messages.slice(start, start + EXPO_PUSH_BATCH));
  }
  return batches;
}

/**
 * The tokens Expo says no longer reach a phone, such as after the app was
 * removed. Their rows should go, so nothing is sent to them again.
 */
export function unregisteredTokens(batch: ExpoPushMessage[], tickets: ExpoPushTicket[]): string[] {
  return batch
    .filter((message, index) => {
      const ticket = tickets[index];
      return ticket?.status === "error" && ticket.details?.error === "DeviceNotRegistered";
    })
    .map((message) => message.to);
}

/** The screen a push opens: a path inside the app, never a website address. */
export function pushPath(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const { path, opens } = data as { path?: unknown; opens?: unknown };
  // The only query a push may carry is a tab's name, or `mine`. Never a
  // guest's RSVP token: anyone who has it can answer as them.
  if (typeof opens === "string" && /^\/(?!\/)[A-Za-z0-9/_-]*(\?(tab=[a-z]+|mine=1))?$/.test(opens)) return opens;
  return typeof path === "string" && /^\/(?!\/)[A-Za-z0-9/_-]*$/.test(path) ? path : null;
}

const REF = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The push's id in push_sends, from a tapped notification or what the app sent back. Null when there's none. */
export function pushRef(value: unknown): string | null {
  const ref = value && typeof value === "object" ? (value as { ref?: unknown }).ref : value;
  return typeof ref === "string" && REF.test(ref) ? ref.toLowerCase() : null;
}

/**
 * The line under an RSVP push's title: how many people the RSVP is for, when
 * it's more than one, and the message the guest left with it. Undefined when
 * there's neither. A public message shows here and gets no push of its own.
 */
export function rsvpPushBody(opts: { people: number; message: string | null }): string | undefined {
  const parts = [opts.people > 1 ? `${opts.people} people` : "", opts.message?.trim() ? `“${opts.message.trim()}”` : ""];
  return parts.filter(Boolean).join(" · ") || undefined;
}

/** The push to an event's hosts when a guest comments on the invitation. Tapping it opens the Comments tab. */
export function commentPush(event: { id: string; title: string }, guestName: string, body: string): PushNotice {
  return {
    title: `${guestName} commented on ${event.title}`,
    body,
    path: `/events/${event.id}`,
    opens: `/events/${event.id}?tab=comments`,
  };
}

// ── To an event's guests ─────────────────────────────────────
// Each goes next to an email (src/lib/email.ts), to the guests with an
// account (src/lib/guest-push-server.ts). A push shows on a lock screen, so
// none of them adds the event's address.

/**
 * A guest's own invitation, with no RSVP token in the path. The app asks the
 * website for the invitation of whoever is signed in (`mine` on the
 * invitationPage loader in src/lib/app-loaders.ts).
 */
export function ownInvitationPath(slug: string): string {
  return `/e/${slug}?mine=1`;
}

/** App builds from before `mine` open Home, which lists the invitation. */
function guestPush(slug: string, title: string, body?: string | null): PushNotice {
  return { title, ...(body ? { body } : {}), path: "/", opens: ownInvitationPath(slug) };
}

/** An invitation, a save the date or a reminder to reply, with its email's subject and From name. */
export function eventSendPush(event: { slug: string }, subject: string, fromName: string): PushNotice {
  return guestPush(event.slug, subject, `From ${fromName}`);
}

/** The reminder the day before. `time` is "2 – 5 PM". */
export function dayBeforePush(event: { slug: string; title: string }, time: string | null, days: number): PushNotice {
  return guestPush(event.slug, dayBeforeSubject(event.title, days), time);
}

/** A message the host wrote. */
export function guestMessagePush(event: { slug: string }, hostName: string, subject: string, body: string): PushNotice {
  return guestPush(event.slug, `${hostName}: ${subject}`, body);
}

/** A new date, time or place. `when` is the new date and time, when either changed. */
export function eventChangePush(event: { slug: string }, subject: string, when: string | null): PushNotice {
  return guestPush(event.slug, subject, when);
}

/** The event is cancelled, with the host's note. A deleted event has no page left to open. */
export function eventCancelledPush(
  event: { slug: string },
  subject: string,
  note: string | null,
  pageStaysUp: boolean,
): PushNotice {
  return pageStaysUp ? guestPush(event.slug, subject, note) : { title: subject, ...(note ? { body: note } : {}), path: "/" };
}

/**
 * The name a guest drew in a gift exchange. It never says whose: the exchange
 * is a secret, and anyone near the phone can read its lock screen.
 */
export function exchangeDrawPush(event: { slug: string }, subject: string, redraw: boolean): PushNotice {
  return guestPush(event.slug, subject, redraw ? "Names were drawn again. See who you have now." : "See who you drew.");
}

/** The reminder to get that gift, some days before the event. */
export function exchangeReminderPush(event: { slug: string }, subject: string, daysLeft: number | undefined): PushNotice {
  return guestPush(event.slug, subject, daysLeft ? `The event is in ${daysLeft === 1 ? "1 day" : `${daysLeft} days`}.` : null);
}

/** The person a guest drew added a wishlist or gift ideas. The email names them, and this must not. */
export function exchangeWishlistPush(event: { slug: string; title: string }): PushNotice {
  return guestPush(event.slug, `The person you drew added a wishlist for ${event.title}`);
}

/**
 * The host took a guest off the sign-up sheet, or removed it. Everyone gets
 * the same words, so they also fit a guest who signed up for their kid.
 */
export function signupRemovedPush(
  event: { slug: string },
  subject: string,
  hostName: string,
  sheetGone: boolean,
): PushNotice {
  return guestPush(
    event.slug,
    subject,
    sheetGone ? `${hostName} removed the sign-up sheet.` : `${hostName} removed something you signed up for.`,
  );
}

// ── Replies ──────────────────────────────────────────────────

/**
 * Someone replied to a comment. A host opens the event's Comments tab. A
 * guest opens their own invitation.
 */
export function commentReplyPush(
  event: { id: string; slug: string; title: string },
  name: string,
  body: string,
  to: "host" | "guest",
): PushNotice {
  const title = `${name} replied to your comment on ${event.title}`;
  return to === "host"
    ? { title, body, path: `/events/${event.id}`, opens: `/events/${event.id}?tab=comments` }
    : guestPush(event.slug, title, body);
}

/** A list's manager thanks someone for a gift. It opens Saved → Given; older app builds open Saved. */
export function giftThanksPush(name: string, giftTitle: string, body: string | null): PushNotice {
  return {
    title: `❤️ ${thanksSubject(name, giftTitle)}`,
    ...(body ? { body } : {}),
    path: "/saved",
    opens: "/saved?tab=given",
  };
}
