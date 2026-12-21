import { withoutSuspended } from "@/lib/suspensions-server";
import { cache } from "react";
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { FeedFriendRow, FeedListRow } from "@/lib/friends-feed";
import { profileAudience, seesOnProfile } from "@/lib/list-access";
import { profilePhotoUrl } from "@/lib/profile-photos";
import { LISTED_REGISTRY_COLUMNS, PROFILE_AUDIENCE_COLUMNS, listedFor, type ListedRegistry, type ProfileAudienceRow } from "@/lib/registry-listing";

// Server-side reads of `follows`, which the API roles can't reach (see
// 012_follows.sql). These take raw user ids, so only call them from server
// components with an id you got from auth, and never export them from a
// "use server" file, where the browser could call them with any id.

export type FollowStatus = "pending" | "approved";

export interface PersonSummary {
  public_id: string;
  full_name: string | null;
  /** Their profile photo's URL, checked with profilePhotoUrl, or null. Missing on someone the account blocked. */
  photoUrl?: string | null;
}

export interface FollowPerson extends PersonSummary {
  status: FollowStatus;
  /**
   * They follow the account back, and both follows are approved. Only the
   * Following page's list sets it. The Account page works it out from the
   * followers list, since that changes as the account approves and removes.
   */
  mutual?: boolean;
}

export interface FeedRegistry extends ListedRegistry {
  owner: PersonSummary;
}

export async function getFollowStatus(
  followerId: string,
  followeeId: string,
): Promise<FollowStatus | null> {
  const { data } = await supabaseAdmin
    .from("follows")
    .select("status")
    .eq("follower_id", followerId)
    .eq("followee_id", followeeId)
    .maybeSingle();
  return (data?.status as FollowStatus | undefined) ?? null;
}

// Whether either person has blocked the other.
export async function getBlockState(userId: string, otherId: string) {
  const { data } = await supabaseAdmin
    .from("user_blocks")
    .select("blocker_id")
    .or(
      `and(blocker_id.eq.${userId},blocked_id.eq.${otherId}),and(blocker_id.eq.${otherId},blocked_id.eq.${userId})`,
    );
  const rows = data || [];
  return {
    blockedOther: rows.some((row) => row.blocker_id === userId),
    blockedByOther: rows.some((row) => row.blocker_id === otherId),
  };
}

// The top bar and the dashboard both show this count, so it's cached for the
// request and counted once.
export const countFollowRequests = cache(async (userId: string): Promise<number> => {
  const { count } = await supabaseAdmin
    .from("follows")
    .select("follower_id", { count: "exact", head: true })
    .eq("followee_id", userId)
    .eq("status", "pending");
  return count ?? 0;
});

/** A profile's columns for a list of people: PROFILE_COLUMNS. */
type ProfileRow = { public_id: string; full_name: string | null; avatar_url?: string | null };
const PROFILE_COLUMNS = "public_id, full_name, avatar_url";
type JoinedProfile = ProfileRow | null;

/** avatar_url itself never goes to a page: only a photo in the person's own folder counts. */
function toSummary(row: ProfileRow) {
  return { public_id: row.public_id, full_name: row.full_name, photoUrl: profilePhotoUrl(row) };
}

function toPeople(
  rows: { status: string; person: JoinedProfile }[] | null,
): FollowPerson[] {
  return (rows || [])
    .filter((row) => row.person)
    .map((row) => ({
      ...toSummary(row.person!),
      status: row.status as FollowStatus,
    }));
}

export async function listFollows(userId: string) {
  const [{ data: incoming }, { data: outgoing }, { data: blockedRows }] = await Promise.all([
    supabaseAdmin
      .from("follows")
      .select(`status, person:profiles!follows_follower_id_fkey(id, ${PROFILE_COLUMNS})`)
      .eq("followee_id", userId)
      .order("created_at", { ascending: false }),
    supabaseAdmin
      .from("follows")
      .select(`status, person:profiles!follows_followee_id_fkey(id, ${PROFILE_COLUMNS})`)
      .eq("follower_id", userId)
      .order("created_at", { ascending: false }),
    supabaseAdmin
      .from("user_blocks")
      .select("person:profiles!user_blocks_blocked_id_fkey(public_id, full_name)")
      .eq("blocker_id", userId)
      .order("created_at", { ascending: false }),
  ]);

  // Suspended accounts are left out (see "Support actions" in
  // .claude/rules/support-view.md). Blocked ones stay, so they can be unblocked.
  type IdRow = { status: string; person: (ProfileRow & { id: string }) | null };
  const [incomingShown, outgoingShown] = await Promise.all([
    withoutSuspended((incoming || []) as unknown as IdRow[], (row) => row.person?.id),
    withoutSuspended((outgoing || []) as unknown as IdRow[], (row) => row.person?.id),
  ]);
  const people = toPeople(incomingShown);
  const blocked: PersonSummary[] = ((blockedRows || []) as unknown as { person: JoinedProfile }[])
    .filter((row) => row.person)
    .map((row) => ({ public_id: row.person!.public_id, full_name: row.person!.full_name }));
  return {
    requests: people.filter((p) => p.status === "pending"),
    followers: people.filter((p) => p.status === "approved"),
    following: toPeople(outgoingShown),
    blocked,
  };
}

/**
 * Everyone the user follows, plus the registries listed by the people who've
 * approved them: the same lists the user sees on each of their profiles. A
 * list its owner shows only to friends is left out unless the owner follows
 * the user back.
 *
 * `feedLists` and `friends` are for the What's new feed
 * (src/lib/friends-feed-server.ts), and `friendAccounts` is for "Coming up
 * together" (src/lib/shared-events-server.ts). They hold list ids, dates and
 * account ids, so they stay on the server.
 */
export async function listFollowingFeed(userId: string): Promise<{
  people: FollowPerson[];
  registries: FeedRegistry[];
  feedLists: FeedListRow[];
  friends: FeedFriendRow[];
  friendAccounts: { id: string; person: PersonSummary }[];
}> {
  const [{ data: rows }, { data: followerRows }] = await Promise.all([
    supabaseAdmin
      .from("follows")
      .select(`status, approved_at, person:profiles!follows_followee_id_fkey(id, ${PROFILE_COLUMNS})`)
      .eq("follower_id", userId)
      .order("created_at", { ascending: false }),
    // Approved followers, to mark the people who follow the user back.
    supabaseAdmin.from("follows").select("follower_id, approved_at").eq("followee_id", userId).eq("status", "approved"),
  ]);

  type Row = {
    status: FollowStatus;
    approved_at: string | null;
    person: (ProfileRow & { id: string }) | null;
  };
  // Suspended accounts are left out of the whole tab (see "Support actions" in
  // .claude/rules/support-view.md).
  const followed = await withoutSuspended(
    ((rows || []) as unknown as Row[]).filter((row) => row.person),
    (row) => row.person!.id,
  );
  const followedBackAt = new Map(
    (followerRows || []).map((row) => [row.follower_id as string, row.approved_at as string | null]),
  );

  const people: FollowPerson[] = followed.map((row) => ({
    ...toSummary(row.person!),
    status: row.status,
    mutual: row.status === "approved" && followedBackAt.has(row.person!.id),
  }));

  const approved = followed.filter((row) => row.status === "approved");
  // They became friends when the second of the two follows was approved.
  const friends: FeedFriendRow[] = approved.flatMap((row) => {
    const theirs = followedBackAt.get(row.person!.id);
    if (!theirs || !row.approved_at) return [];
    const at = Date.parse(theirs) > Date.parse(row.approved_at) ? theirs : row.approved_at;
    return [{ person: toSummary(row.person!), at }];
  });

  const friendAccounts = approved
    .filter((row) => followedBackAt.has(row.person!.id))
    .map((row) => ({ id: row.person!.id, person: toSummary(row.person!) }));

  const owners = new Map(approved.map((row) => [row.person!.id, toSummary(row.person!)]));
  if (owners.size === 0) return { people, registries: [], feedLists: [], friends, friendAccounts };

  const { data: listed } = await supabaseAdmin
    .from("registries")
    .select(`id, created_at, ${LISTED_REGISTRY_COLUMNS}, ${PROFILE_AUDIENCE_COLUMNS}, owner_id`)
    .in("owner_id", [...owners.keys()])
    .eq("listed_on_profile", true);

  // owner_id and the audience columns are only used to choose and match
  // lists here; they aren't passed on.
  type ListRow = ListedRegistry & ProfileAudienceRow & { id: string; created_at: string; owner_id: string };
  const feedLists: FeedListRow[] = ((listed || []) as unknown as ListRow[])
    .filter((list) => seesOnProfile(profileAudience(list), followedBackAt.has(list.owner_id) ? "friend" : "follower"))
    .map(({ id, created_at, owner_id, is_private, listed_on_profile, profile_audience, ...registry }) => ({
      id,
      created_at,
      owner: owners.get(owner_id)!,
      registry: {
        ...registry,
        listed_for: listedFor(profileAudience({ ...registry, is_private, listed_on_profile, profile_audience })),
      },
    }));

  return {
    people,
    registries: feedLists.map(({ registry, owner }) => ({
      ...registry,
      owner: { public_id: owner.public_id, full_name: owner.full_name },
    })),
    feedLists,
    friends,
    friendAccounts,
  };
}

/**
 * Of `ids`, the accounts `userId` follows that also follow `userId`, both
 * approved. A host sees the email of a guest invited from a follow only when
 * the two follow each other (src/lib/guest-emails.ts).
 */
export async function mutualFollowIds(userId: string, ids: (string | null | undefined)[]): Promise<Set<string>> {
  const others = [...new Set(ids.filter((id): id is string => Boolean(id) && id !== userId))];
  if (others.length === 0) return new Set();
  const [{ data: following }, { data: followers }] = await Promise.all([
    supabaseAdmin
      .from("follows")
      .select("followee_id")
      .eq("follower_id", userId)
      .eq("status", "approved")
      .in("followee_id", others),
    supabaseAdmin
      .from("follows")
      .select("follower_id")
      .eq("followee_id", userId)
      .eq("status", "approved")
      .in("follower_id", others),
  ]);
  const followBack = new Set((followers || []).map((row) => row.follower_id as string));
  return new Set((following || []).map((row) => row.followee_id as string).filter((id) => followBack.has(id)));
}

/** Someone the user follows, with approval, who they can invite to an event. */
export interface FollowedAccount {
  /** Their profile id. Stays on the server. */
  id: string;
  public_id: string;
  full_name: string | null;
  /** Checked with profilePhotoUrl. */
  photoUrl: string | null;
  /** They follow the user back, approved. */
  mutual: boolean;
}

/** Everyone who approved the user's follow, by name. */
export async function listFollowedAccounts(userId: string): Promise<FollowedAccount[]> {
  const { data } = await supabaseAdmin
    .from("follows")
    .select(`person:profiles!follows_followee_id_fkey(id, ${PROFILE_COLUMNS})`)
    .eq("follower_id", userId)
    .eq("status", "approved");
  const people = ((data || []) as unknown as { person: (ProfileRow & { id: string }) | null }[])
    .map((row) => row.person)
    .filter((person): person is NonNullable<typeof person> => Boolean(person));
  if (people.length === 0) return [];
  const shown = await withoutSuspended(people, (person) => person.id);
  if (shown.length === 0) return [];
  const mutual = await mutualFollowIds(
    userId,
    shown.map((person) => person.id),
  );
  return shown
    .map((person) => ({ id: person.id, ...toSummary(person), mutual: mutual.has(person.id) }))
    .sort((a, b) => (a.full_name ?? "").localeCompare(b.full_name ?? ""));
}
