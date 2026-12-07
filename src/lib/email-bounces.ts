// When Regibee stops emailing a guest's address because it keeps bouncing.
//
// Every email to an event guest carries Resend tags, and Resend's webhook
// counts the bounces in a row in event_guests.email_bounces
// (src/lib/email-tracking-server.ts). A delivered email sets it back to 0,
// and so does changing the guest's address. Once an address has bounced
// BOUNCE_LIMIT times in a row, the next email to it isn't sent, unless the
// host turned on "Keep emailing addresses that bounce" for the event
// (events.retry_bounced_emails). The server skips it in every sender
// (src/lib/email-bounces-server.ts). Pages use the same rule for their counts.
//
// Resend itself won't send to an address that hard-bounced on any of our
// emails (its suppression list), whatever the host chose. Those sends come
// back as "suppressed" and count as bounces too.
//
// This file has no imports, so the phone app can share it.

/** Bounces in a row before Regibee stops emailing an address. */
export const BOUNCE_LIMIT = 2;

/** Whether Regibee has stopped emailing this guest's address. */
export function emailStopped(
  guest: { email_bounces?: number | null },
  event: { retry_bounced_emails?: boolean | null },
): boolean {
  return !event.retry_bounced_emails && (guest.email_bounces ?? 0) >= BOUNCE_LIMIT;
}

/**
 * The guests with `email_stopped` set for this event, as the recipient rules
 * in src/lib/event-updates.ts read it. Server actions pass the guests they
 * read through this before counting who gets an email.
 */
export function withStopped<G extends { email_bounces?: number | null }>(
  guests: G[],
  event: { retry_bounced_emails?: boolean | null },
): (G & { email_stopped: boolean })[] {
  return guests.map((g) => ({ ...g, email_stopped: emailStopped(g, event) }));
}

/** The guest list's pill for a guest whose address Regibee stopped emailing. */
export const STOPPED_LABEL = "Email stopped";

/**
 * The line the guest's details show about a bounce, or null. `email_stopped`
 * comes from the host's page loader (buildEventPage in src/lib/events-page.ts).
 */
export function bounceNote(guest: {
  email_bounced_at?: string | null;
  email_bounces?: number | null;
  email_stopped?: boolean;
}): string | null {
  if (guest.email_stopped) {
    return `Emails to this address bounced ${bounceTimes(guest.email_bounces ?? BOUNCE_LIMIT)}, so Regibee stopped sending to it. Check the address.`;
  }
  if (guest.email_bounced_at) return "The last email bounced. Check the address, then send it again.";
  return null;
}

function bounceTimes(n: number): string {
  return n === 2 ? "twice" : `${n} times`;
}

/**
 * The line a send dialog adds for guests it skips, or "". It follows the
 * line saying who gets the email; with `sent` at 0 there's no such line, so
 * it stands on its own.
 */
export function stoppedNotice(count: number, sent?: number): string {
  if (count <= 0) return "";
  if (sent === 0) {
    return count === 1
      ? "1 guest won't be emailed: their address bounced twice."
      : `${count} guests won't be emailed: their addresses bounced twice.`;
  }
  return count === 1
    ? "1 more won't get it: their email bounced twice."
    : `${count} more won't get it: their emails bounced twice.`;
}
