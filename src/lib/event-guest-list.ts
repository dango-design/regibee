// Who's coming, as the invitation shows it, and the comment wall under it.
//
// Both are the host's choice: events.show_guest_list and
// events.allow_comments. Guests on their own link (with its token) and the
// event's hosts see them. Anyone else with the plain event link sees only
// how many are going, and no comments.
//
// The website's invitation and the phone app's invitation screen both show
// these. No imports, so the phone app can share it (@shared/event-guest-list).

/** A guest on the invitation's guest list: the name the host typed, or the one they gave. */
export interface GuestListEntry {
  name: string;
  /** People in their party besides them: "+2". */
  extra: number;
  /** The viewer's own entry. */
  isYou: boolean;
}

export interface InvitationGuestList {
  /** People going, counting each party. */
  goingCount: number;
  /** The names, for guests and hosts. Null for someone on the plain link, who sees only the count. */
  going: GuestListEntry[] | null;
  maybe: GuestListEntry[] | null;
  /** People on the waitlist, counting each party, when the event has a limit. */
  waitlistCount: number;
}

/** The guest list to show, from the guests' answers. `you` is the viewer's own guest id. */
export function invitationGuestList(
  guests: { id: string; name: string; rsvp_status: string; party_size: number }[],
  opts: { you: string | null; showNames: boolean },
): InvitationGuestList {
  const entry = (g: (typeof guests)[number]): GuestListEntry => ({
    name: g.name,
    extra: Math.max(g.party_size - 1, 0),
    isYou: g.id === opts.you,
  });
  // The viewer first, then everyone else as the host's list has them.
  const byYouFirst = (a: GuestListEntry, b: GuestListEntry) => Number(b.isYou) - Number(a.isYou);
  const going = guests.filter((g) => g.rsvp_status === "yes");
  const maybe = guests.filter((g) => g.rsvp_status === "maybe");
  const waiting = guests.filter((g) => g.rsvp_status === "waitlist");
  const count = (list: typeof guests) => list.reduce((sum, g) => sum + Math.max(g.party_size, 1), 0);
  return {
    goingCount: count(going),
    going: opts.showNames ? going.map(entry).sort(byYouFirst) : null,
    maybe: opts.showNames ? maybe.map(entry).sort(byYouFirst) : null,
    waitlistCount: count(waiting),
  };
}

/** "Maya", "Maya +2". */
export function guestListName(entry: Pick<GuestListEntry, "name" | "extra" | "isYou">): string {
  const name = entry.isYou ? `${entry.name} (you)` : entry.name;
  return entry.extra > 0 ? `${name} +${entry.extra}` : name;
}

// ── Comments ─────────────────────────────────────────────────

export const MAX_COMMENT_LENGTH = 1000;
/** Most comments one guest can post on one event in a day, so nobody floods the wall. */
export const MAX_COMMENTS_PER_GUEST_PER_DAY = 20;
/** How many comments the invitation loads, newest first. */
export const COMMENTS_SHOWN = 50;

/** A comment as the invitation shows it. No guest or account ids leave the server. */
export interface InvitationComment {
  id: string;
  name: string;
  body: string;
  created_at: string;
  /** Posted by one of the event's hosts. */
  fromHost: boolean;
  /** The viewer posted it, so they can delete it. */
  mine: boolean;
}

/** The wall as the invitation gets it. Null when the host turned comments off or the viewer can't see them. */
export interface InvitationComments {
  comments: InvitationComment[];
  /** The viewer can post: a guest on their own link, or a host. */
  canPost: boolean;
  /** The viewer is a host, who can delete anyone's comment. */
  canModerate: boolean;
}

/** A comment's text as typed, cleaned up, or an error to show. */
export function cleanComment(value: unknown): { body: string } | { error: string } {
  const body = typeof value === "string" ? value.trim().replace(/\n{3,}/g, "\n\n") : "";
  if (!body) return { error: "Write something first." };
  if (body.length > MAX_COMMENT_LENGTH) return { error: `Keep it under ${MAX_COMMENT_LENGTH} characters.` };
  return { body };
}
