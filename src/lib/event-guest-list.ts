// Who's coming, as the invitation shows it, and the comments under it.
//
// Both are the host's choice: events.show_guest_list and
// events.allow_comments. With the guest list on, the host also picks which
// answers it lists (guest_list_shows) and whether a guest sees the names
// before they answer (guest_list_after_rsvp). Hosts always see the names.
// Anyone on the plain event link sees only how many are going.
//
// Comments show to guests on their own link and to hosts. Among them, a
// short line says who answered (feed_rsvps), for the answers the guest list
// lists, only to someone who may see the guest list. The host can hide when
// things were posted (feed_times); the server then sends no times.
//
// The website's invitation and the phone app's invitation screen both show
// these. No imports, so the phone app can share it (@shared/event-guest-list).

// ── Who the guest list shows ─────────────────────────────────

export type GuestListShows = "going" | "going_maybe" | "all";

export const GUEST_LIST_SHOWS: { value: GuestListShows; label: string }[] = [
  { value: "going", label: "Going" },
  { value: "going_maybe", label: "Going and maybe" },
  { value: "all", label: "Going, maybe and can't go" },
];

export const GUEST_LIST_WHEN: { value: "before" | "after"; label: string }[] = [
  { value: "before", label: "Before and after they RSVP" },
  { value: "after", label: "Only after they RSVP" },
];

export function isGuestListShows(value: unknown): value is GuestListShows {
  return value === "going" || value === "going_maybe" || value === "all";
}

/** Which answers the guest list shows. An event saved before the choice shows going and maybe. */
export function guestListShows(event: { guest_list_shows?: string | null }): GuestListShows {
  return isGuestListShows(event.guest_list_shows) ? event.guest_list_shows : "going_maybe";
}

export type ShownAnswer = "yes" | "maybe" | "no";

/** The answers the guest list names, for the host's choice. */
export function shownAnswers(shows: GuestListShows): ShownAnswer[] {
  if (shows === "going") return ["yes"];
  if (shows === "going_maybe") return ["yes", "maybe"];
  return ["yes", "maybe", "no"];
}

/**
 * Whether this viewer sees the guests' names. Hosts always do. A guest on
 * their own link does, unless the host shows them only after an RSVP and the
 * guest hasn't answered. Someone on the plain link, or still asking to join,
 * doesn't.
 */
export function seesGuestNames(viewer: {
  isHost: boolean;
  /** The guest's answer on their own link, or null for the plain link. */
  guestStatus: string | null;
  afterRsvp: boolean;
}): boolean {
  if (viewer.isHost) return true;
  const status = viewer.guestStatus;
  if (status === null || status === "requested" || status === "declined") return false;
  if (viewer.afterRsvp && status === "pending") return false;
  return true;
}

/** "Going and maybe, only after they RSVP", for the host's settings. "Off" when the guest list is off. */
export function guestListSummary(event: {
  show_guest_list?: boolean;
  guest_list_shows?: string | null;
  guest_list_after_rsvp?: boolean;
}): string {
  if (!event.show_guest_list) return "Off";
  const shows = GUEST_LIST_SHOWS.find((choice) => choice.value === guestListShows(event))!.label;
  return event.guest_list_after_rsvp ? `${shows}, after they RSVP` : shows;
}

/** "On, with RSVPs, no times", for the host's settings. */
export function commentsSummary(event: {
  allow_comments?: boolean;
  show_guest_list?: boolean;
  feed_rsvps?: boolean;
  feed_times?: boolean;
}): string {
  if (!event.allow_comments) return "Off";
  const parts = ["On"];
  if (event.show_guest_list && event.feed_rsvps !== false) parts.push("with RSVPs");
  if (event.feed_times === false) parts.push("no times");
  return parts.join(", ");
}

// ── The guest list ───────────────────────────────────────────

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
  /** The names, for guests and hosts. Null for someone who sees only the counts. */
  going: GuestListEntry[] | null;
  /** Null when the viewer sees only counts, or the host doesn't show maybes. */
  maybe: GuestListEntry[] | null;
  /** Guests who can't go, when the host shows them. Null otherwise. */
  cantGo?: GuestListEntry[] | null;
  /** How many guests said maybe, when the host shows maybes. */
  maybeCount?: number;
  /** How many guests can't go, when the host shows them. */
  cantGoCount?: number;
  /** People on the waitlist, counting each party, when the event has a limit. */
  waitlistCount: number;
  /** The names show once this guest answers. */
  afterRsvp?: boolean;
}

type ListGuest = { id: string; name: string; rsvp_status: string; party_size: number };

/** The guest list to show, from the guests' answers. `you` is the viewer's own guest id. */
export function invitationGuestList(
  guests: ListGuest[],
  opts: {
    you: string | null;
    showNames: boolean;
    /** Which answers to list. Going and maybe when left out. */
    shows?: GuestListShows;
    /** The viewer would see names once they answer. */
    afterRsvp?: boolean;
  },
): InvitationGuestList {
  const shows = opts.shows ?? "going_maybe";
  const answers = shownAnswers(shows);
  const entry = (g: ListGuest): GuestListEntry => ({
    name: g.name,
    extra: Math.max(g.party_size - 1, 0),
    isYou: g.id === opts.you,
  });
  // The viewer first, then everyone else as the host's list has them.
  const byYouFirst = (a: GuestListEntry, b: GuestListEntry) => Number(b.isYou) - Number(a.isYou);
  const names = (list: ListGuest[]) => (opts.showNames ? list.map(entry).sort(byYouFirst) : null);
  const going = guests.filter((g) => g.rsvp_status === "yes");
  const maybe = guests.filter((g) => g.rsvp_status === "maybe");
  const cantGo = guests.filter((g) => g.rsvp_status === "no");
  const waiting = guests.filter((g) => g.rsvp_status === "waitlist");
  const count = (list: ListGuest[]) => list.reduce((sum, g) => sum + Math.max(g.party_size, 1), 0);
  return {
    goingCount: count(going),
    going: names(going),
    maybe: answers.includes("maybe") ? names(maybe) : null,
    ...(answers.includes("maybe") && { maybeCount: count(maybe) }),
    ...(answers.includes("no") && { cantGo: names(cantGo), cantGoCount: cantGo.length }),
    waitlistCount: count(waiting),
    ...(opts.afterRsvp && !opts.showNames && { afterRsvp: true }),
  };
}

/** "Maya", "Maya +2". */
export function guestListName(entry: Pick<GuestListEntry, "name" | "extra" | "isYou">): string {
  const name = entry.isYou ? `${entry.name} (you)` : entry.name;
  return entry.extra > 0 ? `${name} +${entry.extra}` : name;
}

/** "4 going · 2 maybe · 1 can't go · 2 on the waitlist", under the guest list's heading. */
export function guestListCounts(list: InvitationGuestList): string {
  // Older loaders sent no maybeCount, only the names.
  const maybe = list.maybeCount ?? list.maybe?.length ?? 0;
  return [
    `${list.goingCount} going`,
    maybe > 0 ? `${maybe} maybe` : null,
    list.cantGoCount ? `${list.cantGoCount} can't go` : null,
    list.waitlistCount > 0 ? `${list.waitlistCount} on the waitlist` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

// ── Comments ─────────────────────────────────────────────────

export const MAX_COMMENT_LENGTH = 1000;
/** Most comments one guest can post on one event in a day, so nobody floods the wall. */
export const MAX_COMMENTS_PER_GUEST_PER_DAY = 20;
/** How many comments the invitation loads, newest first. */
export const COMMENTS_SHOWN = 50;
/** How many answers the comments list, newest first. */
export const RSVPS_SHOWN = 100;

/** A comment as the invitation shows it. No guest or account ids leave the server. */
export interface InvitationComment {
  id: string;
  name: string;
  body: string;
  /**
   * When it was posted. Null when the host hides times: then no time leaves
   * the server. Older app builds expect a string, which they get unless the
   * host hides times.
   */
  created_at: string | null;
  /** Posted by one of the event's hosts. */
  fromHost: boolean;
  /** The viewer posted it, so they can delete it. */
  mine: boolean;
  /** The answer the guest gave when they posted it with their RSVP, when the viewer may see it. */
  rsvp?: ShownAnswer | null;
}

/** One guest's answer, as a line in the comments shows it. */
export interface FeedRsvp {
  name: string;
  status: ShownAnswer;
  isYou: boolean;
}

/**
 * What the comments show, newest first: each comment, and between them one
 * line for the guests who answered in a row ("Maya and Leo are going").
 */
export type FeedItem =
  | { kind: "comment"; comment: InvitationComment }
  | { kind: "rsvps"; id: string; rsvps: FeedRsvp[]; created_at: string | null };

/** The wall as the invitation gets it. Null when the host turned comments off or the viewer can't see them. */
export interface InvitationComments {
  /** The comments alone, newest first. Older app builds read only these. */
  comments: InvitationComment[];
  /** The comments with the answers between them, newest first. */
  feed?: FeedItem[];
  /** The host shows when things were posted. */
  showTimes?: boolean;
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

/** The answer to tag a comment posted with an RSVP. A waitlisted "yes" isn't going yet, so it gets none. */
export function commentAnswer(status: string): ShownAnswer | null {
  return status === "yes" || status === "maybe" || status === "no" ? status : null;
}

/**
 * The comments with the answers between them, newest first. Answers in a
 * row, with no comment between them, share one line, so comments stay in
 * front. With times hidden, no item keeps its time.
 */
export function buildFeed(
  comments: (InvitationComment & { created_at: string })[],
  rsvps: (FeedRsvp & { at: string })[],
  opts: { showTimes: boolean },
): FeedItem[] {
  type Timed = { at: number; comment?: InvitationComment & { created_at: string }; rsvp?: FeedRsvp & { at: string } };
  const timed: Timed[] = [
    ...comments.map((comment): Timed => ({ at: Date.parse(comment.created_at), comment })),
    ...rsvps.map((rsvp): Timed => ({ at: Date.parse(rsvp.at), rsvp })),
  ]
    .filter((item) => !Number.isNaN(item.at))
    // Newest first. A comment posted with an RSVP sorts ahead of the answer saved with it.
    .sort((a, b) => b.at - a.at || Number(Boolean(b.comment)) - Number(Boolean(a.comment)));

  const feed: FeedItem[] = [];
  for (const item of timed) {
    if (item.comment) {
      const { comment } = item;
      feed.push({ kind: "comment", comment: opts.showTimes ? comment : { ...comment, created_at: null } });
      continue;
    }
    const rsvp = item.rsvp!;
    const { at: _at, ...entry } = rsvp;
    const last = feed[feed.length - 1];
    if (last?.kind === "rsvps") {
      last.rsvps.push(entry);
    } else {
      feed.push({ kind: "rsvps", id: `rsvps-${rsvp.at}`, rsvps: [entry], created_at: opts.showTimes ? rsvp.at : null });
    }
  }
  return feed;
}

const ANSWER_WORDS: Record<ShownAnswer, { one: string; many: string; you: string }> = {
  yes: { one: "is going", many: "are going", you: "You're going" },
  maybe: { one: "might go", many: "might go", you: "You might go" },
  no: { one: "can't go", many: "can't go", you: "You can't go" },
};

/** "Maya", "Maya and Leo", "Maya, Leo and 3 others". */
function nameList(names: string[]): string {
  if (names.length <= 2) return names.join(" and ");
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]}`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} others`;
}

/**
 * The sentences for a line of answers, one per answer, going first:
 * ["You and Maya are going", "Leo can't go"].
 */
export function feedRsvpSentences(rsvps: FeedRsvp[]): string[] {
  const sentences: string[] = [];
  for (const status of ["yes", "maybe", "no"] as const) {
    const these = rsvps.filter((r) => r.status === status);
    if (these.length === 0) continue;
    const you = these.some((r) => r.isYou);
    const others = these.filter((r) => !r.isYou).map((r) => r.name);
    const words = ANSWER_WORDS[status];
    if (you && others.length === 0) sentences.push(words.you);
    else if (you) sentences.push(`${nameList(["You", ...others])} ${words.many}`);
    else sentences.push(`${nameList(others)} ${others.length === 1 ? words.one : words.many}`);
  }
  return sentences;
}

/** The small tag on a comment posted with an RSVP. */
export function answerTag(status: ShownAnswer): string {
  return status === "yes" ? "Going" : status === "maybe" ? "Maybe" : "Can't go";
}
