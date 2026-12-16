// Who an email went to, in the few words a row has room for: "Maria, Luis
// and 3 others", and how one send went for each of them. Only relative
// imports of shared files, so the phone app can share it.

import { SEND_CELL_LABELS, familySendCell, type GridSend, type TableGuest } from "./guest-table.ts";

/**
 * `total` is how many it reached, which can be more than the names we have:
 * a guest taken off the list since has no name any more.
 */
export function recipientsLine(names: string[], total: number = names.length, shown = 3): string {
  const count = Math.max(total, names.length);
  if (count === 0) return "Nobody";
  if (names.length === 0) return count === 1 ? "1 guest" : `${count} guests`;
  // "and 1 other" takes as much room as the name, so name that person instead.
  const listed = names.length === count && count === shown + 1 ? names : names.slice(0, shown);
  const others = count - listed.length;
  if (others > 0) return `${listed.join(", ")} and ${others === 1 ? "1 other" : `${others} others`}`;
  return listed.length === 1 ? listed[0] : `${listed.slice(0, -1).join(", ")} and ${listed[listed.length - 1]}`;
}

/** The names of the guests with these ids, in the guest list's order. */
export function namesOf(guests: { id: string; name: string }[], ids: readonly string[]): string[] {
  const wanted = new Set(ids);
  return guests.filter((guest) => wanted.has(guest.id)).map((guest) => guest.name);
}

/** A guest a send went to, or will. */
export interface SendRecipient {
  id: string;
  name: string;
  /** "May have opened", or for a child reached through a parent, "May have opened via Krystal". Null before it goes. */
  result: string | null;
  bad: boolean;
}

/**
 * Who a send went to, in the guest list's order, with how it went for each:
 * the guests it reached and the ones it skipped. For a draft or a scheduled
 * send, the guests the host picked.
 */
export function sendRecipients<G extends TableGuest>(send: GridSend, guests: readonly G[]): SendRecipient[] {
  if (send.status !== "sent") {
    const picked = new Set(send.guestIds);
    return guests.filter((g) => picked.has(g.id)).map((g) => ({ id: g.id, name: g.name, result: null, bad: false }));
  }
  return guests.flatMap((g) => {
    const { cell, via } = familySendCell(send, g, guests);
    if (!cell) return [];
    return [{ id: g.id, name: g.name, result: `${SEND_CELL_LABELS[cell]}${via ? ` ${via}` : ""}`, bad: cell === "bounced" }];
  });
}

/** How a sent email went, for its row: "May have opened" for one guest, "3 of 4 may have opened" for more. */
export function sendOutcome(send: { sentCount: number; delivered: number; opened: number; bounced: number }): string {
  const { sentCount: sent, delivered, opened, bounced } = send;
  if (sent === 1) return bounced > 0 ? "Bounced" : opened > 0 ? SEND_CELL_LABELS.opened : delivered > 0 ? "Delivered" : "Sent";
  const parts = [opened > 0 ? `${opened} of ${sent} may have opened` : delivered > 0 ? `${delivered} of ${sent} delivered` : "Sent"];
  if (bounced > 0) parts.push(`${bounced} bounced`);
  return parts.join(" · ");
}
