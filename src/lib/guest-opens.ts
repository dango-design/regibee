// How far a guest has got with their invitation, for the host's guest list:
// the email delivered or bounced, the email opened, the invitation link
// opened, then the reply. Only hosts see it, on the website and in the phone
// app, and it never goes to analytics.
//
// - Opening the link: loadInvitationPage (src/lib/invitation-page.ts) records
//   the first and the latest time, in event_guests.first_opened_at and
//   last_opened_at, through src/lib/guest-opens-server.ts. A text invite
//   counts as opened only when the guest opens the link. The preview a
//   messaging app makes of the link, on the host's phone or the guest's,
//   isn't an open (isLinkPreview).
// - Delivered and bounced: Resend's webhook, through
//   src/lib/email-tracking-server.ts (email_delivered_at, email_bounced_at).
// - Opening the email: a 1x1 image in invitations and reminders
//   (email_opened_at, src/lib/email-tracking.ts). Some email apps load every
//   image when the email arrives. The ones Regibee can spot don't count, but
//   Apple Mail's look like a person's, so it says "may have".
//
// This file imports only other shared files, so the browser, the server, the
// phone app and tests can all use it.

import { changedBy, ownReplies, type RsvpChange } from "./rsvp-changes.ts";

/** How a guest who hasn't replied stands, furthest along first. */
export type SeenState = "opened" | "email_opened" | "delivered" | "not_opened" | "bounced";

/** The states in the order the guest list's filters show them. */
export const SEEN_STATES: SeenState[] = ["opened", "email_opened", "delivered", "not_opened", "bounced"];

export const SEEN_LABELS: Record<SeenState, string> = {
  opened: "Viewed invite",
  email_opened: "May have opened email",
  delivered: "Delivered",
  not_opened: "Not opened yet",
  bounced: "Email bounced",
};

/** Said wherever a host sees "May have opened email", to say why it isn't certain. */
export const EMAIL_OPEN_HINT = "Some email apps open every email on their own, so this can show before the guest reads it.";

export interface GuestProgress {
  rsvp_status: string;
  invited_at: string | null;
  reminded_at?: string | null;
  /** When they were last sent a save the date. */
  save_the_date_at?: string | null;
  responded_at?: string | null;
  added_by_guest?: boolean;
  first_opened_at?: string | null;
  last_opened_at?: string | null;
  email_delivered_at?: string | null;
  email_bounced_at?: string | null;
  email_opened_at?: string | null;
  /** Emails to the address that bounced in a row (src/lib/email-bounces.ts). */
  email_bounces?: number | null;
  /** Each time a host set their RSVP (src/lib/rsvp-changes.ts). */
  rsvp_changes?: RsvpChange[];
}

/**
 * Where a guest who hasn't replied stands, or null for anyone else. A guest
 * who replied has opened it. A guest nobody has sent the invitation to yet
 * has nothing to open, unless they opened a link the host handed them some
 * other way. Viewing the invitation beats everything the email says. A
 * bounce comes next, since the host has to fix the address.
 */
export function seenState(guest: GuestProgress): SeenState | null {
  if (guest.rsvp_status !== "pending") return null;
  return trackingState(guest);
}

/**
 * How far a guest's invitation got, whether or not they've replied. The
 * guest list uses it for the family member whose email reached someone
 * with no address of their own (familySeenState in src/lib/guest-table.ts).
 */
export function trackingState(guest: Omit<GuestProgress, "rsvp_status">): SeenState | null {
  if (guest.first_opened_at) return "opened";
  if (!guest.invited_at) return null;
  if (guest.email_bounced_at) return "bounced";
  if (guest.email_opened_at) return "email_opened";
  if (guest.email_delivered_at) return "delivered";
  return "not_opened";
}

/** How many guests are in each state, for the filters. */
export function seenCounts(guests: GuestProgress[]): Record<SeenState, number> {
  const counts: Record<SeenState, number> = { opened: 0, email_opened: 0, delivered: 0, not_opened: 0, bounced: 0 };
  for (const guest of guests) {
    const state = seenState(guest);
    if (state) counts[state] += 1;
  }
  return counts;
}

export interface GuestStep {
  label: string;
  at: string;
  /** The guest's reply, an RSVP a host set, or a bounce, which the guest's details draw apart from the other steps. */
  kind?: "reply" | "host" | "bounce";
  /** For a reply: the answer. */
  status?: string;
  /** For an RSVP a host set: who, and from what to what. */
  change?: RsvpChange;
}

/** "Email bounced", or "Email bounced twice" once it has bounced more than once in a row. */
function bouncedLabel(bounces: number | null | undefined): string {
  if (!bounces || bounces < 2) return "Email bounced";
  return `Email bounced ${bounces === 2 ? "twice" : `${bounces} times`}`;
}

/**
 * Everything that has happened with a guest's invitation, oldest first:
 * invited, reminded, delivered or bounced, opened the email, viewed the
 * invitation and replied, and each time a host set their RSVP. The rest show
 * once, with their time.
 */
export function guestTimeline(guest: GuestProgress): GuestStep[] {
  const steps: (GuestStep | null)[] = [
    step("Save the date", guest.save_the_date_at),
    guest.added_by_guest ? null : step("Invited", guest.invited_at),
    step("Reminded", guest.reminded_at),
    step("Delivered", guest.email_delivered_at),
    step(bouncedLabel(guest.email_bounces), guest.email_bounced_at, "bounce"),
    step("May have opened email", guest.email_opened_at),
    step("Viewed invite", guest.first_opened_at),
    ...ownReplies(guest).map((reply) => {
      const replied = step(guest.added_by_guest ? "RSVPed from the event link" : "Replied", reply.at, "reply");
      return replied && { ...replied, status: reply.status };
    }),
    ...(guest.rsvp_changes ?? []).map((change) => {
      const set = step(`RSVP changed by ${changedBy(change)}`, change.at, "host");
      return set && { ...set, change };
    }),
  ];
  return steps
    .filter((s): s is GuestStep => s !== null)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

function step(label: string, at: string | null | undefined, kind?: GuestStep["kind"]): GuestStep | null {
  return at && Number.isFinite(Date.parse(at)) ? { label, at, ...(kind ? { kind } : {}) } : null;
}

/**
 * Link previews and crawlers that fetch a page without a person opening it.
 * iMessage makes its preview on the sender's phone with a user agent that
 * names facebookexternalhit and Twitterbot. WhatsApp, Slack, Telegram,
 * Discord and the rest name themselves.
 */
const PREVIEW_AGENT =
  /bot\b|bot\/|crawler|spider|preview|facebookexternalhit|facebot|twitterbot|slackbot|whatsapp|telegrambot|discordbot|linkedinbot|skypeuripreview|embedly|pinterest|redditbot|applebot|googlebot|google-pagerenderer|googleimageproxy|bingbot|yahoo! slurp|duckduckbot|bitlybot|vkshare|w3c_validator|lighthouse|curl\/|wget\/|python-requests|python-urllib|go-http-client|axios\/|node-fetch|undici/i;

/**
 * Whether a request for the invitation is a link preview, crawler or script
 * rather than a person: by its user agent, a missing one, or a browser's or
 * Next.js's prefetch. The phone app's requests name the app's own HTTP stack
 * (CFNetwork, okhttp), so they count.
 */
export function isLinkPreview(request: { userAgent: string | null; prefetch?: boolean }): boolean {
  if (request.prefetch) return true;
  const agent = request.userAgent?.trim();
  if (!agent) return true;
  return PREVIEW_AGENT.test(agent);
}

/**
 * Whether opening the invitation counts as the guest opening it: on their own
 * link, by a person, and not by one of the event's hosts or the support team
 * looking at it.
 */
export function countsAsOpen(opts: {
  hasGuest: boolean;
  isHost: boolean;
  isSupport: boolean;
  userAgent: string | null;
  prefetch?: boolean;
}): boolean {
  if (!opts.hasGuest || opts.isHost || opts.isSupport) return false;
  return !isLinkPreview({ userAgent: opts.userAgent, prefetch: opts.prefetch });
}
