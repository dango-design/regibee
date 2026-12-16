// The What's new feed in the demo: what the people Remi & Max follow "did"
// lately, for the website's demo and the app's (src/lib/demo-app-loaders.ts).
// The demo's lists and items have no dates of their own, so they're here.

import { demoEventsTogether } from "@/lib/demo-events";
import { DEMO_FOLLOWS, DEMO_GLINDA, findDemoPerson } from "@/lib/demo-people";
import { demoFeedRegistries, findDemoRegistry } from "@/lib/demo-registries";
import { buildFriendsFeed, FEED_DAYS } from "@/lib/friends-feed";
import { addDays } from "@/lib/gift-profile";
import type { FriendsPost } from "@/lib/people-page-types";
import type { EventWithFriends } from "@/lib/shared-events";

/** Items friends "added" lately: by list id, the item ids newest first, and how many days ago. */
export const DEMO_FRIEND_ADDITIONS: { listId: string; itemIds: string[]; daysAgo: number }[] = [
  { listId: "glinda-wedding", itemIds: ["g-item-5", "g-item-4"], daysAgo: 2 },
  { listId: "oz-christmas", itemIds: ["o-item-4"], daysAgo: 5 },
];

/** When friends "started" their lists. Any other is older than the feed goes back. */
const DEMO_LIST_STARTED: Record<string, number> = { "oz-christmas": 16 };

/** When Glinda "followed back". */
const DEMO_FRIENDS_SINCE_DAYS = 12;

/** The posts on the demo's Friends tab, counted back from the demo's today. */
export function demoFriendsPosts(today: string): FriendsPost[] {
  const at = (days: number) => `${addDays(today, -days)}T17:00:00Z`;
  const approvedIds = DEMO_FOLLOWS.following.filter((p) => p.status === "approved").map((p) => p.public_id);
  const lists = demoFeedRegistries(today, approvedIds).map(({ owner, ...registry }) => {
    const id = findDemoRegistry(today, { slug: registry.slug })!.id;
    return { id, owner, registry, created_at: at(DEMO_LIST_STARTED[id] ?? 365) };
  });
  const items = DEMO_FRIEND_ADDITIONS.flatMap(({ listId, itemIds, daysAgo }) =>
    (findDemoRegistry(today, { id: listId })?.items ?? [])
      .filter((item) => itemIds.includes(item.id))
      .map((item) => ({
        id: item.id,
        registry_id: listId,
        title: item.title,
        image_url: item.image_url,
        price: item.price,
        created_at: at(daysAgo),
      })),
  );
  return buildFriendsFeed({
    lists,
    items,
    friends: [
      {
        person: { public_id: DEMO_GLINDA.public_id, full_name: DEMO_GLINDA.full_name },
        at: at(DEMO_FRIENDS_SINCE_DAYS),
      },
    ],
    since: at(FEED_DAYS),
  });
}

/** The next event Remi & Max have with each friend: the people they follow who follow them back. */
export function demoFriendEvents(today: string): EventWithFriends[] {
  const followers = new Set(DEMO_FOLLOWS.followers.map((p) => p.public_id));
  const friends = DEMO_FOLLOWS.following
    .filter((p) => p.status === "approved" && followers.has(p.public_id))
    .map((p) => findDemoPerson(p.public_id)!);
  return demoEventsTogether(today, friends);
}
