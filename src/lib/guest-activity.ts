// The "Activity" list on an event's Guests tab: what guests did with their
// invitation, newest first. They opened the email, viewed the invitation,
// replied or commented. Only hosts see it, like the rest of how far a guest
// got (src/lib/guest-opens.ts), and nothing about it goes to analytics.
//
// Each guest keeps one time for each step, so a guest who changes their RSVP
// moves the "replied" line to the new time instead of adding a second one. An
// RSVP a host set has a line of its own, which says who did it
// (src/lib/rsvp-changes.ts), and the reply it replaced keeps its line.
//
// It imports only other shared files, so the phone app can share it.

import { changedBy, ownReplies, type RsvpChange } from "./rsvp-changes.ts";

/** The id of the list on the website's Guests tab, for the Overview's link to it. */
export const ACTIVITY_ID = "guest-activity";

export type GuestActivityKind = "replied" | "changed" | "viewed" | "opened_email" | "commented";

export interface GuestActivity {
  /** Unique in the list. */
  id: string;
  kind: GuestActivityKind;
  /** Null for a comment, which names its guest but doesn't say which row they are. */
  guestId: string | null;
  name: string;
  at: string;
  /** For a reply, or an RSVP a host set: the answer. */
  status?: string;
  /** For an RSVP a host set: "you", or the host's first name. */
  by?: string;
  /** For a reply: how many people it counts. */
  partySize?: number;
  /** The private note sent with the reply, or the comment's words. */
  text?: string | null;
}

interface ActivityGuest {
  id: string;
  name: string;
  rsvp_status: string;
  party_size: number;
  rsvp_note: string | null;
  responded_at: string | null;
  first_opened_at?: string | null;
  email_opened_at?: string | null;
  rsvp_changes?: RsvpChange[];
}

interface ActivityComment {
  id: string;
  name: string;
  body: string;
  created_at: string | null;
  fromHost: boolean;
}

const ANSWERS = ["yes", "maybe", "no", "waitlist"];

/**
 * A guest usually opens the email, views the invitation and replies in one
 * go. Only the last of those shows when they're this close together, so one
 * visit is one line.
 */
export const ONE_VISIT_MS = 30 * 60 * 1000;

/** What the guests did, newest first. */
export function guestActivity(guests: ActivityGuest[], comments: ActivityComment[] = []): GuestActivity[] {
  const list: GuestActivity[] = [];
  for (const guest of guests) {
    const replies = ownReplies(guest).filter((reply) => ANSWERS.includes(reply.status));
    const latest = replies.at(-1);
    // Still the answer they have, so it shows how many it's for and their note.
    const current = latest?.at === guest.responded_at;
    const steps: { kind: GuestActivityKind; at: string | null | undefined }[] = [
      { kind: "opened_email", at: guest.email_opened_at },
      { kind: "viewed", at: guest.first_opened_at },
      { kind: "replied", at: latest?.at },
    ];
    steps.forEach(({ kind, at }, index) => {
      const time = at ? Date.parse(at) : NaN;
      if (!at || Number.isNaN(time)) return;
      const followed = steps.slice(index + 1).some((later) => {
        const gap = later.at ? Date.parse(later.at) - time : NaN;
        return gap >= 0 && gap <= ONE_VISIT_MS;
      });
      if (followed) return;
      list.push({
        id: `${guest.id}:${kind}`,
        kind,
        guestId: guest.id,
        name: guest.name,
        at,
        ...(kind === "replied" && {
          status: latest?.status,
          ...(current && { partySize: guest.party_size, text: guest.rsvp_note?.trim() || null }),
        }),
      });
    });
    const line = (id: string, kind: GuestActivityKind, at: string, status: string) => ({ id: `${guest.id}:${id}`, kind, guestId: guest.id, name: guest.name, at, status });
    // Replies from before a host's earlier changes.
    for (const reply of replies.slice(0, -1)) list.push(line(`replied:${reply.at}`, "replied", reply.at, reply.status));
    for (const change of guest.rsvp_changes ?? []) {
      list.push({ ...line(`changed:${change.at}`, "changed", change.at, change.to), by: changedBy(change) });
    }
  }
  for (const comment of comments) {
    if (comment.fromHost || !comment.created_at || Number.isNaN(Date.parse(comment.created_at))) continue;
    list.push({ id: `comment:${comment.id}`, kind: "commented", guestId: null, name: comment.name, at: comment.created_at, text: comment.body });
  }
  return list.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

const LABELS: Record<Exclude<GuestActivityKind, "changed">, string> = {
  replied: "replied",
  viewed: "viewed the invitation",
  opened_email: "may have opened the email",
  commented: "commented",
};

/**
 * What a line says after the guest's name: "replied", or "RSVP changed by
 * you". The answer shows as a pill after it.
 */
export function activityLabel(item: Pick<GuestActivity, "kind" | "by">): string {
  return item.kind === "changed" ? `RSVP changed by ${item.by ?? "a host"}` : LABELS[item.kind];
}

/** Whether a line is about an answer, for the "Replies" filter. */
export function isAnswer(item: Pick<GuestActivity, "kind">): boolean {
  return item.kind === "replied" || item.kind === "changed";
}

/** "Dec 8, 3:14 PM", in the event's own time zone, so the server and the browser agree. */
export function activityTime(iso: string, timeZone: string | null): string {
  const format = (zone: string) =>
    new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: zone });
  try {
    return format(timeZone || "UTC");
  } catch {
    return format("UTC");
  }
}
