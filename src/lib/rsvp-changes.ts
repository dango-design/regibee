// Telling a guest's own reply from an answer a host set for them. A host who
// hears back by phone can set a guest's RSVP, and each time they do, the
// server saves who did it and the answer it replaced (event_rsvp_changes).
// The guest's own replies aren't saved one by one: they come from the time on
// the guest's row (responded_at) and the answers the hosts replaced.
//
// Only hosts see any of this. The host's page loader puts the changes on each
// guest as `rsvp_changes`, with a name and never an account id.
//
// This file has no imports, so the phone app can share it.

/** One time a host set a guest's RSVP. */
export interface RsvpChange {
  /** When. The guest's responded_at is the same time while this is their answer. */
  at: string;
  /** The answer before, and when it was given. */
  from: string;
  fromAt: string | null;
  /** The answer the host set. "pending" when they cleared it. */
  to: string;
  /** The viewer is the host who did it. */
  you: boolean;
  /** The host's first name, or null for one who has deleted their account. */
  by: string | null;
}

export interface ChangedGuest {
  rsvp_status: string;
  responded_at?: string | null;
  /** Oldest first. Missing from older servers. */
  rsvp_changes?: RsvpChange[];
}

const sameTime = (a: string | null | undefined, b: string | null | undefined) =>
  Boolean(a && b) && Date.parse(a as string) === Date.parse(b as string);

/** The change behind the answer a guest has now, or null when it's their own. */
export function setByHost(guest: ChangedGuest): RsvpChange | null {
  if (guest.rsvp_status === "pending") return null;
  return guest.rsvp_changes?.find((change) => sameTime(change.at, guest.responded_at)) ?? null;
}

/**
 * The guest's own replies we know of, oldest first: the one a host replaced
 * each time, and the one they have now. A reply the guest changed themself
 * isn't kept.
 */
export function ownReplies(guest: ChangedGuest): { status: string; at: string }[] {
  const changes = guest.rsvp_changes ?? [];
  const byHost = (at: string | null | undefined) => changes.some((change) => sameTime(change.at, at));
  const replies = changes
    .filter((change) => change.from !== "pending" && change.fromAt && !byHost(change.fromAt))
    .map((change) => ({ status: change.from, at: change.fromAt as string }));
  if (guest.rsvp_status !== "pending" && guest.responded_at && !byHost(guest.responded_at)) {
    replies.push({ status: guest.rsvp_status, at: guest.responded_at });
  }
  return replies;
}

/**
 * The guest's own last reply, when a host's answer has taken its place, or
 * null when the answer they have now is their own.
 */
export function replacedReply(guest: ChangedGuest): { status: string; at: string } | null {
  if (guest.rsvp_status !== "pending" && !setByHost(guest)) return null;
  return ownReplies(guest).at(-1) ?? null;
}

/** "you", "Maya", or "a host" for one whose account is gone. */
export function changedBy(change: Pick<RsvpChange, "you" | "by">): string {
  return change.you ? "you" : (change.by ?? "a host");
}

/** "Changed by you", or "Set by you" for a guest who had no answer before. */
export function setByText(change: RsvpChange): string {
  return `${change.from === "pending" ? "Set" : "Changed"} by ${changedBy(change)}`;
}

/** "You changed RSVP to Can't go", for the guest's timeline. `labels` is RSVP_LABELS (src/lib/events.ts). */
export function changeLine(change: RsvpChange, labels: Record<string, string>): string {
  const who = change.you ? "You" : (change.by ?? "A host");
  if (change.to === "pending") return `${who} cleared the RSVP`;
  return `${who} ${change.from === "pending" ? "set" : "changed"} RSVP to ${labels[change.to] ?? change.to}`;
}
