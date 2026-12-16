// The What's new feed on the Friends tab, for the website
// (src/components/following-feed.tsx) and the phone app. The server reads the
// rows (src/lib/friends-feed-server.ts) and this turns them into posts.
// Shared with the app through @shared/*, so only relative imports of shared
// files.

import { friendsGoingLine } from "./event-guest-list.ts";
import type { UpcomingBirthday } from "./gift-profile.ts";
import type { TextPart } from "./home-feed.ts";
import { listNounFor } from "./occasions.ts";
import type { FollowPerson, FriendsPost, FriendsPostItem, PersonSummary } from "./people-page-types.ts";
import { displayName } from "./profile-link.ts";
import type { ListedRegistry } from "./registry-listing.ts";

/** How far back the feed goes. */
export const FEED_DAYS = 30;
/** The most posts the feed holds. */
export const FEED_POSTS = 30;
/** How many of a post's items are sent. A phone shows the first three. */
export const POST_ITEMS = 5;
/** How many days a person's photo keeps its "new" ring after they post. */
export const RING_DAYS = 7;
/** How many days ahead a birthday joins the feed. "Birthdays coming up" looks further. */
export const FEED_BIRTHDAY_DAYS = 14;

const DAY_MS = 86_400_000;
/** Items added less than this apart go in one post. */
const SAME_POST_MS = DAY_MS;

// ── Posts ────────────────────────────────────────────────────────────────

/** A list the viewer may see on its owner's profile. The server has already checked. */
export interface FeedListRow {
  id: string;
  owner: PersonSummary;
  registry: ListedRegistry;
  created_at: string;
}

export interface FeedItemRow {
  id: string;
  registry_id: string;
  title: string;
  image_url: string | null;
  gift_art?: string | null;
  price: number | null;
  created_at: string;
}

/** Someone who follows the viewer back, and when the second of the two follows was approved. */
export interface FeedFriendRow {
  person: PersonSummary;
  at: string;
}

function postItems(rows: FeedItemRow[]): FriendsPostItem[] {
  return rows
    .slice(0, POST_ITEMS)
    .map((row) => ({
      id: row.id,
      title: row.title,
      imageUrl: row.image_url,
      giftArt: row.gift_art ?? null,
      price: row.price,
    }));
}

/** Newest first, cut wherever a day or more passed with nothing added. */
function batches(rows: FeedItemRow[]): FeedItemRow[][] {
  const groups: FeedItemRow[][] = [];
  for (const row of rows) {
    const group = groups[groups.length - 1];
    const last = group?.[group.length - 1];
    if (last && Date.parse(last.created_at) - Date.parse(row.created_at) < SAME_POST_MS) group.push(row);
    else groups.push([row]);
  }
  return groups;
}

/**
 * The feed's posts, newest first. A new list is one post with the items added
 * in its first day. Items added later are posts of their own, one for each
 * stretch of adding, so ten items in an evening don't fill the feed.
 */
export function buildFriendsFeed({
  lists,
  items,
  friends,
  since,
}: {
  lists: FeedListRow[];
  items: FeedItemRow[];
  friends: FeedFriendRow[];
  /** ISO time. Nothing from before it is shown. */
  since: string;
}): FriendsPost[] {
  const from = Date.parse(since);
  const recent = (iso: string) => Date.parse(iso) >= from;
  const posts: FriendsPost[] = [];

  for (const list of lists) {
    const added = items
      .filter((item) => item.registry_id === list.id && recent(item.created_at))
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    let later = added;
    if (recent(list.created_at)) {
      const firstDay = Date.parse(list.created_at) + SAME_POST_MS;
      const first = added.filter((item) => Date.parse(item.created_at) < firstDay);
      later = added.filter((item) => Date.parse(item.created_at) >= firstDay);
      posts.push({
        id: `list:${list.id}`,
        kind: "list",
        person: list.owner,
        registry: list.registry,
        count: first.length,
        items: postItems(first),
        at: list.created_at,
      });
    }
    for (const batch of batches(later)) {
      posts.push({
        id: `items:${batch[0].id}`,
        kind: "items",
        person: list.owner,
        registry: list.registry,
        count: batch.length,
        items: postItems(batch),
        at: batch[0].created_at,
      });
    }
  }

  for (const friend of friends) {
    if (!recent(friend.at)) continue;
    posts.push({ id: `friends:${friend.person.public_id}`, kind: "friends", person: friend.person, at: friend.at });
  }

  return posts.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, FEED_POSTS);
}

/** A post's sentence: "Maya Chen added 3 items to Birthday wishlist". */
export function postText(post: FriendsPost): TextPart[] {
  const name = { text: displayName(post.person), strong: true };
  switch (post.kind) {
    case "items":
      return [
        name,
        { text: ` added ${post.count === 1 ? "an item" : `${post.count} items`} to ` },
        { text: post.registry.title, strong: true },
      ];
    case "list":
      // Its title is on the card under the sentence.
      return [name, { text: ` started a ${listNounFor(post.registry.registry_type, post.registry.event_type)}` }];
    case "friends":
      return [{ text: "You and " }, name, { text: " are friends now" }];
  }
}

// ── Birthdays ────────────────────────────────────────────────────────────

function daysFrom(today: string, date: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS);
}

/** The birthdays close enough for the top of the feed, soonest first. */
export function feedBirthdays(birthdays: UpcomingBirthday[], today: string): UpcomingBirthday[] {
  return birthdays
    .filter((birthday) => daysFrom(today, birthday.date) <= FEED_BIRTHDAY_DAYS)
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

/** "Sam's birthday is in 6 days". */
export function birthdayText(birthday: UpcomingBirthday, today: string): TextPart[] {
  const days = daysFrom(today, birthday.date);
  const when = days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
  return [{ text: `${birthday.name}'s birthday`, strong: true }, { text: ` is ${when}` }];
}

// ── Coming up together ───────────────────────────────────────────────────

/** How many events "Coming up together" lists in the website's right-hand column before "Show all". */
export const TOGETHER_SHOWN = 3;
/** How many friends' photos an event shows. */
export const TOGETHER_FACES = 3;

/** "Glinda Upland and Oz Diggs are going", in the invitation's words. */
export function togetherLine(friends: PersonSummary[]): string {
  return friendsGoingLine(friends.map((friend) => ({ name: displayName(friend) })));
}

// ── The row of faces ─────────────────────────────────────────────────────

/** Why someone's photo has a ring: a birthday soon, or something new this week. */
export type FaceRing = "birthday" | "new";

export interface FriendFace {
  person: FollowPerson;
  ring: FaceRing | null;
}

/**
 * The people the viewer follows, for the row at the top: birthdays soon
 * first, then whoever posted last, then everyone else as they came, and
 * people who haven't approved the viewer's follow at the end.
 */
export function friendFaces({
  people,
  posts,
  birthdays,
  today,
  now,
}: {
  people: FollowPerson[];
  posts: FriendsPost[];
  birthdays: UpcomingBirthday[];
  today: string;
  now: Date;
}): FriendFace[] {
  const soon = new Map<string, string>();
  for (const birthday of feedBirthdays(birthdays, today)) {
    if (birthday.publicId && !soon.has(birthday.publicId)) soon.set(birthday.publicId, birthday.date);
  }
  const ringFrom = now.getTime() - RING_DAYS * DAY_MS;
  const posted = new Map<string, number>();
  for (const post of posts) {
    const at = Date.parse(post.at);
    // Becoming friends is news about the two of you, not something new to see.
    if (post.kind === "friends" || at < ringFrom) continue;
    posted.set(post.person.public_id, Math.max(at, posted.get(post.person.public_id) ?? 0));
  }

  const rank = (person: FollowPerson) =>
    person.status === "pending" ? 3 : soon.has(person.public_id) ? 0 : posted.has(person.public_id) ? 1 : 2;
  return [...people]
    .sort((a, b) => {
      const byRank = rank(a) - rank(b);
      if (byRank !== 0) return byRank;
      if (rank(a) === 0) return soon.get(a.public_id)!.localeCompare(soon.get(b.public_id)!);
      if (rank(a) === 1) return posted.get(b.public_id)! - posted.get(a.public_id)!;
      return 0;
    })
    .map((person) => {
      const at = rank(person);
      return { person, ring: at === 0 ? "birthday" : at === 1 ? "new" : null };
    });
}

/** What a screen reader says for a face: "Maya Chen, friends, birthday soon". */
export function faceLabel({ person, ring }: FriendFace): string {
  return [
    displayName(person),
    person.status === "pending" ? "waiting for approval" : person.mutual ? "friends" : null,
    ring === "birthday" ? "birthday soon" : ring === "new" ? "something new" : null,
  ]
    .filter(Boolean)
    .join(", ");
}

// ── Filters ──────────────────────────────────────────────────────────────

export const FEED_FILTERS = ["all", "items", "birthdays", "lists"] as const;
export type FeedFilter = (typeof FEED_FILTERS)[number];

export const FEED_FILTER_LABELS: Record<FeedFilter, string> = {
  all: "Everything",
  items: "New items",
  birthdays: "Birthdays",
  lists: "Lists",
};

/** Whether a post shows under New items. */
export function hasNewItems(post: FriendsPost): boolean {
  return post.kind !== "friends" && post.count > 0;
}

/**
 * The filters that would show something. None on a quiet page, where the
 * lists show straight away and there's nothing to choose between.
 */
export function feedFilters({
  posts,
  birthdays,
  hasLists,
  today,
}: {
  posts: FriendsPost[];
  birthdays: UpcomingBirthday[];
  hasLists: boolean;
  today: string;
}): FeedFilter[] {
  if (posts.length === 0 && feedBirthdays(birthdays, today).length === 0) return [];
  return FEED_FILTERS.filter((filter) => {
    if (filter === "items") return posts.some(hasNewItems);
    if (filter === "birthdays") return birthdays.length > 0;
    if (filter === "lists") return hasLists;
    return true;
  });
}

/** The filter in the address (`?show=lists`), or Everything. */
export function readFeedFilter(value: string | null | undefined, offered: FeedFilter[]): FeedFilter {
  return offered.find((filter) => filter === value) ?? "all";
}
