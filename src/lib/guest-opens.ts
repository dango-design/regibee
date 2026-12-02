// Whether a guest has opened their own invitation link. loadInvitationPage
// (src/lib/invitation-page.ts) records the first and the latest time, in
// event_guests.first_opened_at and last_opened_at, through
// src/lib/guest-opens-server.ts. The host's guest list shows it for guests
// who haven't replied, on the website and in the phone app. Only hosts see
// it, and it never goes to analytics.
//
// Opening means loading the page: no email tracking pixels. A text invite
// counts as opened only when the guest opens the link. The preview a
// messaging app makes of the link, on the host's phone or the guest's, isn't
// an open (isLinkPreview).
//
// This file has no imports, so the browser, the server, the phone app and
// tests can all use it.

/** How a guest who hasn't replied stands: opened their link, or was sent it and hasn't. */
export type SeenState = "opened" | "not_opened";

export const SEEN_LABELS: Record<SeenState, string> = {
  opened: "Opened",
  not_opened: "Not opened yet",
};

/**
 * "Opened" or "Not opened yet" for a guest who hasn't replied, or null for
 * anyone else. A guest who replied has opened it. A guest nobody has sent the
 * invitation to yet has nothing to open, unless they opened a link the host
 * handed them some other way.
 */
export function seenState(guest: {
  rsvp_status: string;
  invited_at: string | null;
  first_opened_at?: string | null;
}): SeenState | null {
  if (guest.rsvp_status !== "pending") return null;
  if (guest.first_opened_at) return "opened";
  return guest.invited_at ? "not_opened" : null;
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
