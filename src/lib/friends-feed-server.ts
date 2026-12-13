// The rows behind the Friends tab's What's new feed (src/lib/friends-feed.ts).
//
// Server-only: this reads with the service-role client. It takes the lists
// listFollowingFeed (src/lib/follows.ts) found the viewer may see on their
// owners' profiles, so a private list, or one shown to fewer people than the
// viewer, never reaches it. Nothing here says what's been reserved or given.

import { supabaseAdmin } from "@/lib/supabase-admin";
import { buildFriendsFeed, FEED_DAYS, type FeedFriendRow, type FeedItemRow, type FeedListRow } from "@/lib/friends-feed";
import type { FriendsPost } from "@/lib/people-page-types";

/** The posts, newest first. Without the items when they can't be read, so the tab still shows. */
export async function loadFriendsPosts(
  lists: FeedListRow[],
  friends: FeedFriendRow[],
  now = new Date(),
): Promise<FriendsPost[]> {
  const since = new Date(now.getTime() - FEED_DAYS * 86_400_000).toISOString();
  let items: FeedItemRow[] = [];
  if (lists.length > 0) {
    const { data, error } = await supabaseAdmin
      .from("registry_items")
      .select("id, registry_id, title, image_url, gift_art, price, created_at")
      .in(
        "registry_id",
        lists.map((list) => list.id),
      )
      .gte("created_at", since)
      .order("created_at", { ascending: false });
    if (error) console.error("[friends] Failed to load added items:", error);
    items = (data ?? []) as FeedItemRow[];
  }
  return buildFriendsFeed({ lists, items, friends, since });
}
