// A guest asking to change the email their host has for them.
//
// On their own RSVP link, a guest sees their name and email filled in and
// can't change them: anyone holding the link could. "Wrong email?" under the
// email lets them send a new address instead. It waits on the guest's row
// (event_guests.requested_email) until a host approves it, which makes it the
// guest's email, or declines it. Changing the guest's email any other way
// clears the request (20261207003040_guest_email_change_requests.sql).
//
// A guest whose email came from their Regibee account (invited from a
// follow, src/lib/guest-emails.ts) can't ask: the host can't change that
// email either. Someone who asked to join isn't a guest yet, so they can't
// ask until they're approved.
//
// Only relative imports of files with no imports, so the phone app can share it.

import { isEmail } from "./guest-input.ts";

/** The address as it's saved: trimmed and lowercased. */
export function readRequestedEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

/** Why this new address can't be sent, or null when it can. */
export function emailChangeProblem(current: string | null, next: string): string | null {
  const email = readRequestedEmail(next);
  if (!email) return "Add your new email.";
  if (!isEmail(email)) return "That doesn't look like an email address.";
  if (current && email === current.trim().toLowerCase()) return "That's already your email.";
  return null;
}

interface RequestGuest {
  name: string;
  rsvp_status: string;
  requested_email?: string | null;
  email_requested_at?: string | null;
}

/** Guests waiting for a host to answer their new email, oldest request first. */
export function emailChangeRequests<G extends RequestGuest>(guests: G[]): G[] {
  return guests
    .filter((g) => Boolean(g.requested_email) && g.rsvp_status !== "requested" && g.rsvp_status !== "declined")
    .sort((a, b) => Date.parse(a.email_requested_at ?? "") - Date.parse(b.email_requested_at ?? ""));
}

/** The Overview's to-do for them (src/lib/host-todos.ts). */
export function emailChangeTodo(requests: { name: string }[]): string | null {
  if (requests.length === 0) return null;
  return requests.length === 1
    ? `${requests[0].name} asked to change their email`
    : `${requests.length} guests asked to change their email`;
}

/** Whether the guest on this link may ask for a new email. */
export function canAskForEmailChange(guest: { status: string; emailFromAccount?: boolean }): boolean {
  return !guest.emailFromAccount && guest.status !== "requested" && guest.status !== "declined";
}
