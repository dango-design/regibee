// The "Activity" list on an event's Guests tab: what guests did with their
// invitation, newest first. They opened the email, viewed the invitation,
// replied or commented. Only hosts see it, like the rest of how far a guest
// got (src/lib/guest-opens.ts), and nothing about it goes to analytics.
//
// Each guest keeps one time for each step, so changing an RSVP moves the
// "replied" line to the new time instead of adding a second one.
//
// No imports, so the phone app can share it.

/** The id of the list on the website's Guests tab, for the Overview's link to it. */
export const ACTIVITY_ID = "guest-activity";

export type GuestActivityKind = "replied" | "viewed" | "opened_email" | "commented";

export interface GuestActivity {
  /** Unique in the list. */
  id: string;
  kind: GuestActivityKind;
  /** Null for a comment, which names its guest but doesn't say which row they are. */
  guestId: string | null;
  name: string;
  at: string;
  /** For a reply: the answer. */
  status?: string;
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
    const replied = ANSWERS.includes(guest.rsvp_status) ? guest.responded_at : null;
    const steps: { kind: GuestActivityKind; at: string | null | undefined }[] = [
      { kind: "opened_email", at: guest.email_opened_at },
      { kind: "viewed", at: guest.first_opened_at },
      { kind: "replied", at: replied },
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
          status: guest.rsvp_status,
          partySize: guest.party_size,
          text: guest.rsvp_note?.trim() || null,
        }),
      });
    });
  }
  for (const comment of comments) {
    if (comment.fromHost || !comment.created_at || Number.isNaN(Date.parse(comment.created_at))) continue;
    list.push({ id: `comment:${comment.id}`, kind: "commented", guestId: null, name: comment.name, at: comment.created_at, text: comment.body });
  }
  return list.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** What a line says after the guest's name. A reply shows the answer as a pill instead. */
export const ACTIVITY_LABELS: Record<GuestActivityKind, string> = {
  replied: "replied",
  viewed: "viewed the invitation",
  opened_email: "may have opened the email",
  commented: "commented",
};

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
