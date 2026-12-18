// The composer's guest picker: what each guest has been sent so far, and the
// filters above the list. The website's is src/components/send-guest-picker.tsx
// and the phone app's is mobile/src/components/event/send-guest-picker.tsx.
//
// Only relative imports of shared files, so the phone app can use it.

import { canEmail } from "./guest-emails.ts";
import { SEND_CELL_LABELS, familySendCell, type GridSend, type SendCell, type TableGuest } from "./guest-table.ts";
import { SEND_KINDS, readInviteMethod, sendSkip, type SendGuest, type SendKind, type SendSkip } from "./event-sends.ts";

/** The fields of a guest the picker reads. EventGuest has them all. */
export type PickGuest = TableGuest & SendGuest;

/** What a guest has had of one kind of email. */
export interface SentSoFar {
  /** "May have opened", "Delivered", "Sent", "Bounced", "Scheduled", "Text", "In person" or "By mail". */
  label: string;
  /** When the latest one went, or goes. */
  at: string | null;
  /** How the latest one went, for its dot. Null when nothing was tracked. */
  cell: Exclude<SendCell, null | "skipped"> | null;
  /** How many of this kind they've had. */
  times: number;
}

const time = (at: string | null | undefined): number => (at ? Date.parse(at) || 0 : 0);

/**
 * What a guest has had of one kind of email, or null for nothing. The latest
 * one speaks for the rest. One waiting to go counts, so nobody gets it twice.
 * An invitation given in person, by mail or by text counts too.
 */
export function sentSoFar<G extends PickGuest>(
  kind: SendKind,
  guest: G,
  sends: readonly GridSend[],
  everyone: readonly G[],
): SentSoFar | null {
  const method = kind === "invitation" ? readInviteMethod(guest.invite_method) : null;
  if (method) return { label: method === "mail" ? "By mail" : "In person", at: null, cell: null, times: 1 };
  let latest: { at: string | null; cell: Exclude<SendCell, null | "skipped"> } | null = null;
  let waiting: string | null | undefined;
  let times = 0;
  for (const send of sends) {
    if (send.kind !== kind || send.status === "draft") continue;
    const { cell } = familySendCell(send, guest, everyone);
    if (!cell || cell === "skipped") continue;
    if (cell === "scheduled") {
      if (waiting === undefined || time(send.sendAt) < time(waiting)) waiting = send.sendAt;
      continue;
    }
    times++;
    if (!latest || time(send.sentAt) > time(latest.at)) latest = { at: send.sentAt, cell };
  }
  if (latest) return { label: SEND_CELL_LABELS[latest.cell], at: latest.at, cell: latest.cell, times };
  // Sent before sends were kept, by text, or too long ago for the list of sends.
  const at = kind === "invitation" ? guest.invited_at : kind === "save_the_date" ? guest.save_the_date_at : guest.reminded_at;
  if (at) {
    const texted = kind === "invitation" && !canEmail(guest) && Boolean(guest.phone);
    return { label: texted ? "Text" : "Sent", at, cell: texted ? null : "sent", times: 1 };
  }
  return waiting === undefined ? null : { label: "Scheduled", at: waiting, cell: "scheduled", times: 1 };
}

/** The kinds that get a column: the one being written, and any a guest has had. */
export function sentColumns<G extends PickGuest>(kind: SendKind, guests: readonly G[], sends: readonly GridSend[]): SendKind[] {
  return SEND_KINDS.map((k) => k.id).filter((id) => id === kind || guests.some((g) => sentSoFar(id, g, sends, guests) !== null));
}

/** How many other emails about the event a guest got: messages, change notices and the day-before reminder. */
export function otherEmails(guestId: string, messages: readonly { guest_ids?: string[] | null }[]): number {
  return messages.filter((m) => m.guest_ids?.includes(guestId)).length;
}

/**
 * Whether a guest still needs this kind of email: they've never had one and
 * haven't answered. A guest with no email address counts, so the host sees
 * who they can't reach this way. A reminder is only for guests who have the
 * invitation, and guests invited in person or by mail get no emails.
 */
export function stillNeeds<G extends PickGuest>(
  kind: SendKind,
  guest: G,
  sends: readonly GridSend[],
  everyone: readonly G[],
): boolean {
  if (guest.rsvp_status !== "pending" || readInviteMethod(guest.invite_method)) return false;
  if (kind === "reminder" && !guest.invited_at) return false;
  // Nobody is due a message: each is about something new.
  if (kind === "message") return false;
  return sentSoFar(kind, guest, sends, everyone) === null;
}

export type PickFilter = "not_sent" | "picked" | "all" | "pending" | "yes" | "maybe" | "waitlist" | "no";

/** The filters in order, each with its words. "Not sent yet" comes first: it's what a host looks for most. */
export const PICK_FILTERS: { id: PickFilter; label: string }[] = [
  { id: "not_sent", label: "Not sent yet" },
  { id: "pending", label: "No reply" },
  { id: "yes", label: "Going" },
  { id: "maybe", label: "Maybe" },
  { id: "waitlist", label: "Waitlist" },
  { id: "no", label: "Can't go" },
  { id: "all", label: "Everyone" },
  { id: "picked", label: "Selected" },
];

/** The guests a filter shows. `picked` is who "Selected" holds. */
export function pickFiltered<G extends PickGuest>(
  filter: PickFilter,
  kind: SendKind,
  guests: readonly G[],
  opts: { picked: ReadonlySet<string>; sends: readonly GridSend[]; everyone: readonly G[] },
): G[] {
  if (filter === "all") return [...guests];
  if (filter === "picked") return guests.filter((g) => opts.picked.has(g.id));
  if (filter === "not_sent") return guests.filter((g) => stillNeeds(kind, g, opts.sends, opts.everyone));
  return guests.filter((g) => g.rsvp_status === filter);
}

/**
 * The filter the picker opens on: "Not sent yet" when it holds everyone the
 * host picked, or they picked nobody. Otherwise the guests they picked.
 */
export function startFilter<G extends PickGuest>(
  kind: SendKind,
  guests: readonly G[],
  picked: ReadonlySet<string>,
  sends: readonly GridSend[],
): PickFilter {
  const needs = new Set(guests.filter((g) => stillNeeds(kind, g, sends, guests)).map((g) => g.id));
  const onList = guests.filter((g) => picked.has(g.id));
  if (onList.length === 0) return needs.size > 0 ? "not_sent" : "all";
  return onList.every((g) => needs.has(g.id)) ? "not_sent" : "picked";
}

const SKIP_LABELS: Record<Exclude<SendSkip, "in_person">, string> = {
  no_email: "No email address",
  stopped: "Email stopped",
  replied: "Already replied",
  reminded: "Reminded in the last day",
};

/** Why this email can't go to a guest, for their row, or null when it can. */
export function cantSend<G extends PickGuest>(kind: SendKind, guest: G, now: number, everyone: readonly G[]): string | null {
  const skip = sendSkip(kind, guest, now, everyone);
  if (!skip) return null;
  if (skip === "in_person") return readInviteMethod(guest.invite_method) === "mail" ? "Invited by mail" : "Invited in person";
  return SKIP_LABELS[skip];
}
