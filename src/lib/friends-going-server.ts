// Reads for the friends line on an invitation's guest list ("Glinda and Oz are
// going"). The rules for who sees it and who it names are in
// src/lib/event-guest-list.ts.
//
// Server-only. These read with the service-role client and take a raw account
// id, so call them only with the viewer's id from auth, and only when
// seesFriendsGoing says the viewer may see the names. Guests' emails and
// account ids, and who follows whom, stay here: the page gets only the names
// the guest list already shows, and photos.

import { suspendedAmong } from "@/lib/suspensions-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { friendsAmong, guestsWhoMayBeFriends, type FriendGoing } from "@/lib/event-guest-list";
import { mutualFollowIds } from "@/lib/follows";
import { accountsByEmail } from "@/lib/guest-follows";
import { profilePhotoUrl } from "@/lib/profile-photos";

/** An event's guest, as the invitation's loader reads them. */
interface GuestRow {
  id: string;
  name: string;
  rsvp_status: string;
  unnamed?: boolean | null;
  email: string | null;
  profile_id: string | null;
}

/** Keeps each `in` filter's URL short. A guest list holds up to 300. */
const CHUNK = 100;

/**
 * The viewer's friends who are going, in the guest list's order. `you` is the
 * guest whose link is open. A guest is an account's when the row is linked to
 * it, or has its confirmed email address and no other account
 * (listSharedEvents matches guests the same way).
 */
export async function loadFriendsGoing(viewerId: string, guests: GuestRow[], you: string | null): Promise<FriendGoing[]> {
  const going = guestsWhoMayBeFriends(guests, you);
  const emailOf = (g: GuestRow) => (g.profile_id ? null : g.email?.trim().toLowerCase() || null);
  const byEmail = await accountsByEmail([...new Set(going.flatMap((g) => emailOf(g) ?? []))]);
  const accountOf = new Map(
    going.flatMap((g): [string, string][] => {
      const email = emailOf(g);
      const accountId = g.profile_id ?? (email ? byEmail.get(email) : undefined);
      return accountId ? [[g.id, accountId]] : [];
    }),
  );
  if (accountOf.size === 0) return [];

  const accountIds = [...new Set(accountOf.values())];
  const chunks = Array.from({ length: Math.ceil(accountIds.length / CHUNK) }, (_, i) =>
    accountIds.slice(i * CHUNK, (i + 1) * CHUNK),
  );
  const [friendChunks, blocks, suspended] = await Promise.all([
    Promise.all(chunks.map((ids) => mutualFollowIds(viewerId, ids))),
    supabaseAdmin
      .from("user_blocks")
      .select("blocker_id, blocked_id")
      .or(`blocker_id.eq.${viewerId},blocked_id.eq.${viewerId}`),
    // Suspended accounts are never named (see "Support actions" in .claude/rules/support-view.md).
    suspendedAmong(accountIds),
  ]);
  // Without the blocks, nobody can be ruled out, so name nobody.
  if (blocks.error) throw blocks.error;

  const friends = friendsAmong(going, {
    viewerId,
    accountOf,
    friendIds: new Set(friendChunks.flatMap((ids) => [...ids])),
    blockedIds: new Set([
      ...(blocks.data || []).map((b) => (b.blocker_id === viewerId ? b.blocked_id : b.blocker_id) as string),
      ...suspended,
    ]),
  });
  if (friends.length === 0) return [];

  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, public_id, avatar_url")
    .in("id", friends.map((f) => f.accountId).slice(0, CHUNK));
  const photos = new Map(
    ((profiles || []) as { id: string; public_id: string; avatar_url: string | null }[]).map((p) => [
      p.id,
      profilePhotoUrl(p),
    ]),
  );
  return friends.map(({ guest, accountId }) => ({ name: guest.name, photoUrl: photos.get(accountId) ?? null }));
}
