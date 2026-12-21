// Who's coming, as the invitation shows it, and the comments under it.
//
// Both are the host's choice: events.show_guest_list and
// events.allow_comments. With the guest list on, the host also ticks which
// groups it lists (guest_list_groups: going, maybe, can't go, and invited
// guests who haven't replied) and whether a guest sees the names before they
// answer (guest_list_after_rsvp). Hosts always see the names. Anyone on the
// plain event link sees only the counts.
//
// Comments show to guests on their own link and to hosts. Among them, a
// short line says who answered (feed_rsvps), for the answers the guest list
// lists, only to someone who may see the guest list. The host can hide when
// things were posted (feed_times); the server then sends no times. Anyone who
// can post can react to any comment, their own included, with one of a few emoji
// (COMMENT_REACTIONS).
//
// The website's invitation and the phone app's invitation screen both show
// these. Imports only other shared files, so the phone app can share it
// (@shared/event-guest-list).

import { unnamedGuestName } from "./households.ts";

// ── Who the guest list shows ─────────────────────────────────

/**
 * A group the guest list can list: guests going, maybe, can't go, or invited
 * and not replied yet. "invited" counts a guest who hasn't answered only once
 * the host sent the invitation (or marked it sent in person, by mail or by
 * text) or the guest opened their link, so a guest the host added and hasn't
 * invited yet never shows.
 */
export type GuestListGroup = "yes" | "maybe" | "no" | "invited";

export const GUEST_LIST_GROUPS: { value: GuestListGroup; label: string }[] = [
  { value: "yes", label: "Going" },
  { value: "maybe", label: "Maybe" },
  { value: "no", label: "Can't go" },
  { value: "invited", label: "Invited" },
];

/** What a new event's guest list shows. */
export const DEFAULT_GUEST_LIST_GROUPS: GuestListGroup[] = ["yes", "maybe", "invited"];

/** Who sees what, under "Guests see the guest list" on the website and in the app. */
export const GUEST_LIST_HINT = "Guests see each other's names. Others with the event link see only how many.";

export const GUEST_LIST_WHEN: { value: "before" | "after"; label: string }[] = [
  { value: "before", label: "Before and after they RSVP" },
  { value: "after", label: "Only after they RSVP" },
];

/**
 * The single choice events.guest_list_shows held before the groups. Older app
 * builds still read and send it, so the server keeps it in step with the
 * groups (legacyGuestListShows).
 */
export type GuestListShows = "going" | "going_maybe" | "all";

export function isGuestListShows(value: unknown): value is GuestListShows {
  return value === "going" || value === "going_maybe" || value === "all";
}

/** The groups an older single choice meant. */
export function groupsFromShows(shows: GuestListShows): GuestListGroup[] {
  if (shows === "going") return ["yes"];
  if (shows === "going_maybe") return ["yes", "maybe"];
  return ["yes", "maybe", "no"];
}

/** The nearest older single choice, for app builds that only know it. */
export function legacyGuestListShows(groups: GuestListGroup[]): GuestListShows {
  if (groups.includes("no")) return "all";
  if (groups.includes("maybe")) return "going_maybe";
  return "going";
}

/**
 * The groups as a form sent them ("yes,maybe" or a list), in the order the
 * guest list shows them, without repeats or unknown values. Null when none
 * is left: the guest list always lists at least one group.
 */
export function cleanGuestListGroups(value: unknown): GuestListGroup[] | null {
  const raw = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
  const wanted = new Set(raw.map((v) => String(v).trim()));
  const groups = GUEST_LIST_GROUPS.map((g) => g.value).filter((g) => wanted.has(g));
  return groups.length > 0 ? groups : null;
}

/**
 * Which groups the guest list shows. An event saved before the groups uses
 * its single choice, and one saved before that shows going and maybe.
 */
export function guestListGroups(event: {
  guest_list_groups?: readonly string[] | null;
  guest_list_shows?: string | null;
}): GuestListGroup[] {
  const groups = cleanGuestListGroups(event.guest_list_groups);
  if (groups) return groups;
  return groupsFromShows(isGuestListShows(event.guest_list_shows) ? event.guest_list_shows : "going_maybe");
}

/** "Going, maybe and invited", for the host's settings. */
export function guestListGroupsLabel(groups: GuestListGroup[]): string {
  const words = GUEST_LIST_GROUPS.filter((g) => groups.includes(g.value)).map((g, i) =>
    i === 0 ? g.label : g.label.toLowerCase(),
  );
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

export type ShownAnswer = "yes" | "maybe" | "no";

/** The answers the guest list names, for the host's groups. Invited guests haven't answered, so they're not one. */
export function shownAnswers(groups: GuestListGroup[]): ShownAnswer[] {
  return groups.filter((g): g is ShownAnswer => g !== "invited");
}

/** Whether a guest who hasn't answered has the invitation: it was sent, or they opened their link. */
export function isInvitedGuest(guest: {
  rsvp_status: string;
  invited_at?: string | null;
  first_opened_at?: string | null;
}): boolean {
  return guest.rsvp_status === "pending" && Boolean(guest.invited_at || guest.first_opened_at);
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
  guest_list_groups?: readonly string[] | null;
  guest_list_shows?: string | null;
  guest_list_after_rsvp?: boolean;
}): string {
  if (!event.show_guest_list) return "Off";
  const shows = guestListGroupsLabel(guestListGroups(event));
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
  /** People coming with them who have no name: "+2". */
  extra: number;
  /** The viewer's own entry. */
  isYou: boolean;
  /**
   * Their profile's path, when they have a Regibee account this signed-in
   * viewer may be shown (src/lib/guest-follow-rules.ts). Never on the viewer's
   * own entry.
   */
  profile?: string;
}

export interface InvitationGuestList {
  /**
   * People going, counting each party. 0 when the host leaves Going off the
   * list (goingHidden): older app builds always show it, so it's always sent.
   */
  goingCount: number;
  /** The host leaves Going off the list, so nothing says who or how many. Older servers never send it. */
  goingHidden?: boolean;
  /** The names. Null when the viewer sees only counts, or the host leaves Going off the list. */
  going: GuestListEntry[] | null;
  /** Null when the viewer sees only counts, or the host doesn't show maybes. */
  maybe: GuestListEntry[] | null;
  /** Guests who can't go, when the host shows them. Null otherwise. */
  cantGo?: GuestListEntry[] | null;
  /** How many guests said maybe, when the host shows maybes. */
  maybeCount?: number;
  /** How many guests can't go, when the host shows them. */
  cantGoCount?: number;
  /**
   * Invited guests who haven't replied, when the host shows them. Null when
   * the viewer sees only counts. Older app builds don't show these.
   */
  invited?: GuestListEntry[] | null;
  /** How many invited guests haven't replied, when the host shows them. */
  invitedCount?: number;
  /** People on the waitlist, counting each party, when the event has a limit. */
  waitlistCount: number;
  /** The names show once this guest answers. */
  afterRsvp?: boolean;
  /**
   * The signed-in guest's friends among the guests going, in the guest
   * list's order (friendsGoing below). Missing when there are none, or when
   * the viewer can't see the names of guests going.
   */
  friendsGoing?: FriendGoing[];
}

/** A friend who's going: the name the guest list has for them, and their account's photo. */
export interface FriendGoing {
  name: string;
  /** Checked with profilePhotoUrl. Null shows their initials. */
  photoUrl: string | null;
}

type ListGuest = {
  id: string;
  name: string;
  rsvp_status: string;
  party_size: number;
  /** Their family, and whether they were added without a name (foldPlusOnes). */
  household_id?: string | null;
  unnamed?: boolean | null;
  /** For the invited group (isInvitedGuest). */
  invited_at?: string | null;
  first_opened_at?: string | null;
};

/**
 * The guests to name, with the people added without a name counted on whoever
 * they came with: "Maria +1", not "Maria" and "Maria's guest". `guests` all
 * gave the same answer. They count on the person they're named after, or else
 * on the first named person in their family. With nobody to count on, or when
 * the viewer is one of them, they keep their own entry.
 */
export function foldPlusOnes<G extends Pick<ListGuest, "id" | "name" | "household_id" | "unnamed">>(
  guests: G[],
  you: string | null,
): { guest: G; plusOnes: number }[] {
  const plusOnes = new Map<string, number>();
  const named = guests.filter((g) => !g.unnamed);
  const shown = guests.filter((g) => {
    if (!g.unnamed || !g.household_id || g.id === you) return true;
    const family = named.filter((n) => n.household_id === g.household_id);
    const cameWith = family.find((n) => unnamedGuestName(n.name) === g.name) ?? family[0];
    if (!cameWith) return true;
    plusOnes.set(cameWith.id, (plusOnes.get(cameWith.id) ?? 0) + 1);
    return false;
  });
  return shown.map((guest) => ({ guest, plusOnes: plusOnes.get(guest.id) ?? 0 }));
}

/** The guest list to show, from the guests' answers. `you` is the viewer's own guest id. */
export function invitationGuestList(
  guests: ListGuest[],
  opts: {
    you: string | null;
    showNames: boolean;
    /** Which groups to list. The default when left out. */
    groups?: GuestListGroup[];
    /** The viewer would see names once they answer. */
    afterRsvp?: boolean;
    /** Profile paths by guest id, for the guests whose profile this viewer may open. */
    profiles?: ReadonlyMap<string, string>;
  },
): InvitationGuestList {
  const groups = opts.groups ?? DEFAULT_GUEST_LIST_GROUPS;
  const entry = ({ guest: g, plusOnes }: { guest: ListGuest; plusOnes: number }): GuestListEntry => {
    const isYou = g.id === opts.you;
    const profile = isYou ? undefined : opts.profiles?.get(g.id);
    return { name: g.name, extra: Math.max(g.party_size - 1, 0) + plusOnes, isYou, ...(profile && { profile }) };
  };
  // The viewer first, then everyone else as the host's list has them.
  const byYouFirst = (a: GuestListEntry, b: GuestListEntry) => Number(b.isYou) - Number(a.isYou);
  const names = (list: ListGuest[]) => (opts.showNames ? foldPlusOnes(list, opts.you).map(entry).sort(byYouFirst) : null);
  const going = guests.filter((g) => g.rsvp_status === "yes");
  const maybe = guests.filter((g) => g.rsvp_status === "maybe");
  const cantGo = guests.filter((g) => g.rsvp_status === "no");
  // The viewer on their own link has the invitation, even before their first open is saved.
  const invited = guests.filter((g) => isInvitedGuest(g) || (g.id === opts.you && g.rsvp_status === "pending"));
  const waiting = guests.filter((g) => g.rsvp_status === "waitlist");
  const count = (list: ListGuest[]) => list.reduce((sum, g) => sum + Math.max(g.party_size, 1), 0);
  const listsGoing = groups.includes("yes");
  return {
    goingCount: listsGoing ? count(going) : 0,
    going: listsGoing ? names(going) : null,
    ...(!listsGoing && { goingHidden: true }),
    maybe: groups.includes("maybe") ? names(maybe) : null,
    ...(groups.includes("maybe") && { maybeCount: count(maybe) }),
    ...(groups.includes("no") && { cantGo: names(cantGo), cantGoCount: cantGo.length }),
    ...(groups.includes("invited") && { invited: names(invited), invitedCount: invited.length }),
    waitlistCount: count(waiting),
    ...(opts.afterRsvp && !opts.showNames && { afterRsvp: true }),
  };
}

// ── Friends going ────────────────────────────────────────────
//
// On a guest's own link, the guest list says which of the signed-in viewer's
// friends are going. Friends are two accounts that follow each other, both
// approved. The line only names people the guest list already names to this
// viewer, so it shows nothing when the host hides the list or its Going
// group, or waits for the guest's answer. The reads are in
// src/lib/friends-going-server.ts.

/** Whether this viewer may be told which friends are going. */
export function seesFriendsGoing(viewer: {
  signedIn: boolean;
  /** The answer on the guest link they opened, or null for the plain link or a request to join. */
  guestStatus: string | null;
  isHost: boolean;
  /** events.show_guest_list. */
  showGuestList: boolean;
  groups: GuestListGroup[];
  afterRsvp: boolean;
  cancelled: boolean;
}): boolean {
  if (!viewer.signedIn || viewer.guestStatus === null || viewer.cancelled) return false;
  if (!viewer.showGuestList || !viewer.groups.includes("yes")) return false;
  return seesGuestNames(viewer);
}

/**
 * The guests going who may be the viewer's friends: everyone who said yes
 * except the guest whose link it is, and people added without a name
 * ("Maria's guest"), since a photo would say who they are.
 */
export function guestsWhoMayBeFriends<T extends { id: string; rsvp_status: string; unnamed?: boolean | null }>(
  guests: T[],
  you: string | null,
): T[] {
  return guests.filter((g) => g.rsvp_status === "yes" && g.id !== you && !g.unnamed);
}

/**
 * The guests who are the viewer's friends, one for each account, in the
 * order given. `accountOf` is the account behind each guest, by guest id.
 * Nobody either side blocked counts, and nor does the viewer.
 */
export function friendsAmong<T extends { id: string }>(
  guests: T[],
  opts: {
    viewerId: string;
    accountOf: ReadonlyMap<string, string>;
    /** Accounts the viewer follows that follow them back, both approved. */
    friendIds: ReadonlySet<string>;
    /** Accounts the viewer blocked, or that blocked the viewer. */
    blockedIds: ReadonlySet<string>;
  },
): { guest: T; accountId: string }[] {
  const seen = new Set<string>([opts.viewerId]);
  return guests.flatMap((guest) => {
    const accountId = opts.accountOf.get(guest.id);
    if (!accountId || seen.has(accountId)) return [];
    if (!opts.friendIds.has(accountId) || opts.blockedIds.has(accountId)) return [];
    seen.add(accountId);
    return [{ guest, accountId }];
  });
}

/** "Glinda and Oz are going", or "Glinda, Oz and 3 other friends are going". */
export function friendsGoingLine(friends: Pick<FriendGoing, "name">[]): string {
  const names = friends.map((f) => f.name);
  if (names.length > 3) return `${names[0]}, ${names[1]} and ${names.length - 2} other friends are going`;
  return `${nameList(names)} ${names.length === 1 ? "is" : "are"} going`;
}

/** "Maya", "Maya +2". */
export function guestListName(entry: Pick<GuestListEntry, "name" | "extra" | "isYou">): string {
  const name = entry.isYou ? `${entry.name} (you)` : entry.name;
  return entry.extra > 0 ? `${name} +${entry.extra}` : name;
}

/**
 * "4 going · 2 maybe · 1 can't go · 3 invited · 2 on the waitlist", under the
 * guest list's heading. Empty when the host leaves Going off the list and
 * nobody is in the other groups: then there's no guest list to show.
 */
export function guestListCounts(list: InvitationGuestList): string {
  // Older loaders sent no maybeCount, only the names.
  const maybe = list.maybeCount ?? list.maybe?.length ?? 0;
  return [
    list.goingHidden ? null : `${list.goingCount} going`,
    maybe > 0 ? `${maybe} maybe` : null,
    list.cantGoCount ? `${list.cantGoCount} can't go` : null,
    list.invitedCount ? `${list.invitedCount} invited` : null,
    list.waitlistCount > 0 ? `${list.waitlistCount} on the waitlist` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Under the counts, for a guest who sees the names once they answer. */
export function seeAfterRsvpLine(list: Pick<InvitationGuestList, "goingHidden">): string {
  return list.goingHidden ? "RSVP to see the guest list." : "RSVP to see who's coming.";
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
  /** Its emoji reactions, in COMMENT_REACTIONS order. Older servers send none. */
  reactions?: CommentReaction[];
  /** For a reply, the comment at the top of its thread. Older servers send none. */
  threadId?: string | null;
  /** Who a reply answers, when that isn't the thread's first comment. "You" for the viewer. */
  answering?: string | null;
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
  /** The viewer can react to comments. Older servers send none. */
  canReact?: boolean;
  /** The viewer can reply to comments. Older servers send none. */
  canReply?: boolean;
  /**
   * A comment the viewer posts as a host shows "Host": they're on the
   * "Hosted by" line (accountsOnLine in src/lib/shown-hosts.ts). Older
   * servers send none, where every host showed as one.
   */
  hostTag?: boolean;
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

/** A thread as the page shows it: a comment with the replies under it, oldest first. */
export type ThreadedFeedItem =
  | { kind: "comment"; comment: InvitationComment; replies: InvitationComment[] }
  | Extract<FeedItem, { kind: "rsvps" }>;

/**
 * The feed with each reply under its thread's first comment. The server sends
 * replies among the other comments, so app builds from before replies still
 * show them. A reply whose first comment is gone stands on its own. Taking
 * replies out can leave two lines of answers side by side, which become one.
 */
export function threadFeed(feed: FeedItem[]): ThreadedFeedItem[] {
  const comments = feed.flatMap((item) => (item.kind === "comment" ? [item.comment] : []));
  const ids = new Set(comments.map((comment) => comment.id));
  const parentOf = (comment: InvitationComment) =>
    comment.threadId && comment.threadId !== comment.id && ids.has(comment.threadId) ? comment.threadId : null;
  const replies = new Map<string, InvitationComment[]>();
  for (const comment of comments) {
    const parent = parentOf(comment);
    // The feed is newest first, and a thread reads oldest first.
    if (parent) replies.set(parent, [comment, ...(replies.get(parent) ?? [])]);
  }
  const threaded: ThreadedFeedItem[] = [];
  for (const item of feed) {
    if (item.kind === "comment") {
      if (!parentOf(item.comment)) {
        threaded.push({ kind: "comment", comment: item.comment, replies: replies.get(item.comment.id) ?? [] });
      }
      continue;
    }
    const last = threaded[threaded.length - 1];
    if (last?.kind === "rsvps") threaded[threaded.length - 1] = { ...last, rsvps: [...last.rsvps, ...item.rsvps] };
    else threaded.push(item);
  }
  return threaded;
}

// ── Telling someone about replies ────────────────────────────

/** Someone gets at most one email about replies in this time, per event. */
export const REPLY_EMAIL_EVERY_MS = 24 * 60 * 60 * 1000;

/** The subject of the email about new replies: "Maya replied to your comment on Remi's Shower". */
export function replySubject(replies: { name: string }[], eventTitle: string): string {
  const names = [...new Set(replies.map((reply) => reply.name))];
  return `${nameList(names)} replied to your ${replies.length > 1 ? "comments" : "comment"} on ${eventTitle}`;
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

// ── Reactions ────────────────────────────────────────────────

/** The emoji anyone who can comment can add to any comment. */
export const COMMENT_REACTIONS = ["❤️", "👍", "😂", "🎉", "😮", "😢"] as const;
export type CommentReactionEmoji = (typeof COMMENT_REACTIONS)[number];

/** Most names one reaction carries to the page. The label counts the rest. */
export const REACTION_NAMES_SENT = 10;

/** One emoji on a comment, with everyone who added it. */
export interface CommentReaction {
  emoji: CommentReactionEmoji;
  /** How many people added it, the viewer included. */
  count: number;
  /** The viewer added it. */
  mine: boolean;
  /** The names of the other people who added it, first added first, at most REACTION_NAMES_SENT. */
  names: string[];
}

export function isCommentReaction(value: unknown): value is CommentReactionEmoji {
  return typeof value === "string" && (COMMENT_REACTIONS as readonly string[]).includes(value);
}

/**
 * A comment's reaction rows as chips, in COMMENT_REACTIONS order. Rows with
 * an emoji that's no longer offered are left out. Pass the rows oldest first.
 */
export function summarizeReactions(rows: { emoji: string; name: string; mine: boolean }[]): CommentReaction[] {
  return COMMENT_REACTIONS.flatMap((emoji): CommentReaction[] => {
    const these = rows.filter((row) => row.emoji === emoji);
    if (these.length === 0) return [];
    return [
      {
        emoji,
        count: these.length,
        mine: these.some((row) => row.mine),
        names: these.filter((row) => !row.mine).map((row) => row.name).slice(0, REACTION_NAMES_SENT),
      },
    ];
  });
}

/** "You, Maya and 3 others reacted with ❤️", for a chip's label. */
export function reactionLabel(reaction: CommentReaction): string {
  const named = reaction.mine ? ["You", ...reaction.names] : reaction.names;
  const shown = named.slice(0, 2);
  const rest = reaction.count - shown.length;
  let who: string;
  if (shown.length === 0) who = reaction.count === 1 ? "1 person" : `${reaction.count} people`;
  else if (rest <= 0) who = shown.join(" and ");
  else who = `${shown.join(", ")} and ${rest} ${rest === 1 ? "other" : "others"}`;
  return `${who} reacted with ${reaction.emoji}`;
}

/**
 * The comment's reactions with the viewer's own emoji added or taken away,
 * to show a tap before the server answers.
 */
export function toggleReaction(reactions: CommentReaction[], emoji: CommentReactionEmoji): CommentReaction[] {
  const current = reactions.find((r) => r.emoji === emoji);
  const next: CommentReaction[] = current
    ? reactions.map((r) => (r.emoji === emoji ? { ...r, mine: !r.mine, count: r.count + (r.mine ? -1 : 1) } : r))
    : [...reactions, { emoji, count: 1, mine: true, names: [] }];
  return next
    .filter((r) => r.count > 0)
    .sort((a, b) => COMMENT_REACTIONS.indexOf(a.emoji) - COMMENT_REACTIONS.indexOf(b.emoji));
}
