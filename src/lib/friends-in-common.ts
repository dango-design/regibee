// "Friends with Glinda and Oz" on a profile: the people who are friends with
// both the signed-in viewer and the profile's person. Friends are two
// accounts that follow each other, both approved.
//
// It tells people who follows whom, so it stays narrow. Only a friend of the
// profile's person sees it, and it names only people who are friends with
// both of them. Nothing says that anyone was left out. An account can turn it
// off, which hides it on their own profile and stops them being named on
// anyone else's.
//
// The reads are in src/lib/friends-in-common-server.ts.

import { displayName } from "./profile-link.ts";

/**
 * Whether an account that never chose is part of friends in common. This is
 * the only place that says so. The choice is in
 * profiles.show_friends_in_common, which is null until someone makes one.
 */
export const SHOW_BY_DEFAULT = true;

/** What an account's saved choice means. */
export function showsFriendsInCommon(saved: boolean | null | undefined): boolean {
  return saved ?? SHOW_BY_DEFAULT;
}

/** The most names the line shows at once. With more, it shows one fewer and "2 others", which opens the rest. */
export const NAMES_SHOWN = 3;

interface Account {
  id: string;
  full_name: string | null;
  /** Their saved choice. */
  show_friends_in_common: boolean | null;
}

/** Who to name on `person`'s profile when `viewer` opens it, by name. */
export function friendsInCommon<T extends Account>({
  viewerId,
  person,
  viewerFriends,
  personFriendIds,
  blocks,
}: {
  viewerId: string;
  person: Omit<Account, "full_name">;
  /** The viewer's friends. */
  viewerFriends: T[];
  /** The person's friends. */
  personFriendIds: ReadonlySet<string>;
  /** Every block between these accounts and the viewer or the person, either way round. */
  blocks: { blocker_id: string; blocked_id: string }[];
}): T[] {
  if (person.id === viewerId || !showsFriendsInCommon(person.show_friends_in_common)) return [];
  const blocked = new Set(blocks.flatMap((block) => [block.blocker_id, block.blocked_id]));
  return viewerFriends
    .filter(
      (friend) =>
        friend.id !== viewerId &&
        friend.id !== person.id &&
        personFriendIds.has(friend.id) &&
        showsFriendsInCommon(friend.show_friends_in_common) &&
        !blocked.has(friend.id),
    )
    .sort((a, b) => displayName(a).localeCompare(displayName(b)));
}

/** The names to show, and how many more there are: "Glinda, Oz and 2 others". Never "1 other". */
export function shownFriends<T>(friends: T[]): { shown: T[]; more: number } {
  if (friends.length <= NAMES_SHOWN) return { shown: friends, more: 0 };
  return { shown: friends.slice(0, NAMES_SHOWN - 1), more: friends.length - (NAMES_SHOWN - 1) };
}
