// Reads for "Friends with Glinda and Oz" on a profile. The rules for who sees
// it and who it names are in src/lib/friends-in-common.ts.
//
// Server-only. These read with the service-role client and take raw account
// ids, so call them only with the viewer's id from auth and the id of the
// profile being shown. Who follows whom, blocks, account ids and people's
// choices stay here: the page gets names, profile ids and photos.

import { suspendedAmong } from "@/lib/suspensions-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { mutualFollowIds, type PersonSummary } from "@/lib/follows";
import { friendsInCommon } from "@/lib/friends-in-common";
import { profilePhotoUrl } from "@/lib/profile-photos";

/** Keeps each `in` filter's URL short. */
const CHUNK = 100;

function inChunks(ids: string[]): string[][] {
  return Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, i) => ids.slice(i * CHUNK, (i + 1) * CHUNK));
}

/** Everyone who follows `userId` and is followed back, both approved. */
async function friendIds(userId: string): Promise<string[]> {
  const [following, followers] = await Promise.all([
    supabaseAdmin.from("follows").select("followee_id").eq("follower_id", userId).eq("status", "approved"),
    supabaseAdmin.from("follows").select("follower_id").eq("followee_id", userId).eq("status", "approved"),
  ]);
  if (following.error) throw following.error;
  if (followers.error) throw followers.error;
  const followBack = new Set(followers.data.map((row) => row.follower_id as string));
  return following.data.map((row) => row.followee_id as string).filter((id) => followBack.has(id));
}

/**
 * The people who are friends with both the viewer and the profile's person,
 * by name. Empty unless the two are friends themselves.
 *
 * Empty too when anything can't be read, since someone's choice or a block
 * would then be missed. That includes a database where
 * 20261214023336_friends_in_common.sql hasn't run: nobody could turn it off.
 */
export async function loadFriendsInCommon(viewerId: string, personId: string): Promise<PersonSummary[]> {
  if (viewerId === personId) return [];
  try {
    const [mine, person] = await Promise.all([
      friendIds(viewerId),
      supabaseAdmin.from("profiles").select("id, show_friends_in_common").eq("id", personId).maybeSingle(),
    ]);
    if (person.error) throw person.error;
    if (!person.data || !mine.includes(personId)) return [];

    const personFriendIds = new Set(
      (await Promise.all(inChunks(mine).map((ids) => mutualFollowIds(personId, ids)))).flatMap((ids) => [...ids]),
    );
    personFriendIds.delete(viewerId);
    // Suspended accounts are never named (see "Support actions" in .claude/rules/support-view.md).
    for (const id of await suspendedAmong(personFriendIds)) personFriendIds.delete(id);
    if (personFriendIds.size === 0) return [];

    const chunks = inChunks([...personFriendIds]);
    const both = [viewerId, personId];
    const [profiles, blocked, blockedBy] = await Promise.all([
      Promise.all(
        chunks.map((ids) =>
          supabaseAdmin
            .from("profiles")
            .select("id, public_id, full_name, avatar_url, show_friends_in_common")
            .in("id", ids),
        ),
      ),
      Promise.all(
        chunks.map((ids) =>
          supabaseAdmin.from("user_blocks").select("blocker_id, blocked_id").in("blocker_id", both).in("blocked_id", ids),
        ),
      ),
      Promise.all(
        chunks.map((ids) =>
          supabaseAdmin.from("user_blocks").select("blocker_id, blocked_id").in("blocker_id", ids).in("blocked_id", both),
        ),
      ),
    ]);
    const error = [...profiles, ...blocked, ...blockedBy].find((result) => result.error)?.error;
    if (error) throw error;

    return friendsInCommon({
      viewerId,
      person: person.data,
      viewerFriends: profiles.flatMap((result) => result.data ?? []),
      personFriendIds,
      blocks: [...blocked, ...blockedBy].flatMap((result) => result.data ?? []),
    }).map((friend) => ({
      public_id: friend.public_id,
      full_name: friend.full_name,
      photoUrl: profilePhotoUrl(friend),
    }));
  } catch (error) {
    console.error("[friends-in-common] Failed to read friends in common:", error);
    return [];
  }
}
