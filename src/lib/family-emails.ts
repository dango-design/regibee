// Each person's own email address on a family invitation (src/lib/households.ts).
//
// A family has one address, event_guests.email, the family's. A host can
// also give any person in it their own address. Those are kept in their own
// table, event_guest_emails (20261204213202_family_member_emails.sql), never
// in event_guests.members, since that list goes to the family's invitation
// page. Only hosts and the support team see them.
//
// - Copies: every email the family gets also goes to each person's address,
//   as a separate email, so nobody sees another's address. That's
//   invitations, reminders, messages, changes, cancellations, RSVP
//   confirmations, "You're in" and Secret Santa emails. The server attaches
//   each guest's copies (`copies`, from withCopies in
//   src/lib/family-emails-server.ts) and every guest email sender in
//   src/lib/email.ts and src/lib/event-email.ts sends to them.
// - The family's address leads: a person's address needs one, and when
//   Regibee stops emailing the family's address after it bounces, the copies
//   stop too, until the host fixes it.
// - Each address counts against today's email allowance (reserveEmails), so
//   a family with four addresses costs four. A family is sent whole or not at
//   all (fitAddresses).
// - Each copy is tracked on its own, like a guest's address: delivered,
//   bounced and opened, and after two bounces in a row Regibee stops emailing
//   it (src/lib/email-bounces.ts). The host's guest list shows the family's
//   row as far as any address got (familyProgress), and each person's line
//   in the guest's details says how their address is doing.
// - One address per guest on an event: a person's address can't be the
//   family's, another person's or another guest's (memberEmailProblem). The
//   database refuses it too.
//
// The website, the server and the phone app share this file
// (@shared/family-emails), so it imports only other shared files.

import { emailStopped } from "./email-bounces.ts";
import { isEmail } from "./guest-input.ts";
import { storedMembers, type HouseholdMember } from "./households.ts";

/** A copy of the family's emails to one person's own address. */
export interface GuestCopy {
  /** The address's row in event_guest_emails, named in the open image and Resend's tags. */
  id: string;
  email: string;
}

/** A row of event_guest_emails, as the server reads it. */
export interface FamilyEmailRow {
  id: string;
  guest_id: string;
  member_id: string;
  email: string;
  email_delivered_at: string | null;
  email_bounced_at: string | null;
  email_opened_at: string | null;
  email_bounces: number | null;
}

/** How a person's own address is doing, furthest along first. */
export type MemberEmailState = "opened" | "delivered" | "bounced" | "stopped";

export const MEMBER_EMAIL_LABELS: Record<MemberEmailState, string> = {
  opened: "Opened email",
  delivered: "Delivered",
  bounced: "Email bounced",
  stopped: "Email stopped",
};

/** A person as the host's page sends them: with their own address and how it's doing. */
export type HostMember = HouseholdMember & { email_state?: MemberEmailState | null };

/**
 * How a person's address is doing, or null before anything happened. A
 * stopped address comes first, since the host has to fix it.
 */
export function memberEmailState(
  row: Pick<FamilyEmailRow, "email_delivered_at" | "email_bounced_at" | "email_opened_at" | "email_bounces">,
  event: { retry_bounced_emails?: boolean | null },
): MemberEmailState | null {
  if (emailStopped(row, event)) return "stopped";
  if (row.email_bounced_at) return "bounced";
  if (row.email_opened_at) return "opened";
  if (row.email_delivered_at) return "delivered";
  return null;
}

/** Whether Regibee still emails this person's address. */
export function copyStillEmailed(
  row: Pick<FamilyEmailRow, "email_bounces">,
  event: { retry_bounced_emails?: boolean | null },
): boolean {
  return !emailStopped(row, event);
}

/**
 * A family's people for the host's page: as saved, each with their own
 * address and how it's doing. Only the host's page loader calls this.
 */
export function membersForHost(
  raw: unknown,
  rows: FamilyEmailRow[],
  event: { retry_bounced_emails?: boolean | null },
): HostMember[] {
  const byMember = new Map(rows.map((row) => [row.member_id, row]));
  return storedMembers(raw).map((m) => {
    const row = byMember.get(m.id);
    return row ? { ...m, email: row.email, email_state: memberEmailState(row, event) } : m;
  });
}

const STATES = new Set<string>(Object.keys(MEMBER_EMAIL_LABELS));

/**
 * Reads the people on the host's page, keeping each one's own address and
 * its state. storedMembers would drop them.
 */
export function hostMembers(raw: unknown): HostMember[] {
  const extra = new Map<string, { email?: unknown; email_state?: unknown }>();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (item && typeof item === "object" && typeof item.id === "string") extra.set(item.id, item);
    }
  }
  return storedMembers(raw).map((m) => {
    const found = extra.get(m.id);
    const email = typeof found?.email === "string" && found.email.trim() ? found.email.trim().toLowerCase() : null;
    if (!email) return m;
    const state = typeof found?.email_state === "string" && STATES.has(found.email_state) ? (found.email_state as MemberEmailState) : null;
    return { ...m, email, email_state: state };
  });
}

/** The people who have their own address. */
export function membersWithEmail(members: HouseholdMember[]): (HouseholdMember & { email: string })[] {
  return members.filter((m): m is HouseholdMember & { email: string } => Boolean(m.email));
}

/**
 * The people's addresses, without one that's the same as the family's: that
 * person gets everything already.
 */
export function withoutFamilyEmail<M extends HouseholdMember>(members: M[], familyEmail: string | null): M[] {
  const family = familyEmail?.trim().toLowerCase();
  return members.map((m) => {
    if (!m.email || m.email !== family) return m;
    const { email: _email, ...rest } = m;
    return rest as M;
  });
}

/**
 * What's wrong with the addresses a host gave a family's people, or null.
 * `taken` holds every other address on the event, in lower case: other
 * guests' and their people's.
 */
export function memberEmailProblem(
  members: HouseholdMember[],
  familyEmail: string | null,
  taken: ReadonlySet<string> = new Set(),
): string | null {
  const withEmail = membersWithEmail(members);
  if (withEmail.length === 0) return null;
  for (const m of withEmail) {
    if (!isEmail(m.email)) return `${m.name}'s email doesn't look right.`;
  }
  if (!familyEmail) return "Add the family's email first. Each person's own email gets a copy.";
  const seen = new Map<string, string>();
  for (const m of withEmail) {
    const other = seen.get(m.email);
    if (other) return `${other} and ${m.name} have the same email. Each address can go to one person.`;
    seen.set(m.email, m.name);
    if (taken.has(m.email)) return `${m.name}'s email is already on the guest list.`;
  }
  return null;
}

/** How many emails a send to these guests makes: each one's address and its copies. */
export function addressCount(guests: { copies?: readonly unknown[] }[]): number {
  return guests.reduce((total, g) => total + 1 + (g.copies?.length ?? 0), 0);
}

/**
 * The guests a send can reach within `granted` emails, in order. A family
 * goes whole or not at all, and the send stops at the first that doesn't fit,
 * so the next send picks up where this one stopped.
 */
export function fitAddresses<G extends { copies?: readonly unknown[] }>(guests: G[], granted: number): G[] {
  const fit: G[] = [];
  let used = 0;
  for (const guest of guests) {
    const cost = 1 + (guest.copies?.length ?? 0);
    if (used + cost > granted) break;
    fit.push(guest);
    used += cost;
  }
  return fit;
}

type Progress = { email_delivered_at?: string | null; email_opened_at?: string | null };

/**
 * The family's row on the host's guest list: delivered and opened when any
 * of its addresses got that far, at the first time one did. A bounce still
 * follows the family's own address, since that's the one the host fixes.
 */
export function familyProgress<G extends Progress>(guest: G, rows: Pick<FamilyEmailRow, "email_delivered_at" | "email_opened_at">[]): G {
  if (rows.length === 0) return guest;
  const earliest = (values: (string | null | undefined)[]) =>
    values.filter((v): v is string => Boolean(v)).sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null;
  return {
    ...guest,
    email_delivered_at: earliest([guest.email_delivered_at, ...rows.map((r) => r.email_delivered_at)]),
    email_opened_at: earliest([guest.email_opened_at, ...rows.map((r) => r.email_opened_at)]),
  };
}

/** The people's own addresses for the CSV download: "Luis Garcia <luis@example.com>; …". */
export function memberEmailsCell(members: HouseholdMember[]): string {
  return membersWithEmail(members)
    .map((m) => `${m.name} <${m.email}>`)
    .join("; ");
}

/** "+2 emails", after the family's address on its row, or "". */
export function moreEmailsLabel(members: HouseholdMember[]): string {
  const count = membersWithEmail(members).length;
  if (count === 0) return "";
  return `+${count} ${count === 1 ? "email" : "emails"}`;
}
