// Home's sections that go past the user's own list cards: follow requests,
// details to review, what happened on their lists and events, and what
// people they follow added. src/lib/dashboard-page.ts calls these, and the
// words are in src/lib/home-feed.ts.
//
// Server-only: these read with the service-role client, for a user id from
// auth and lists that user manages. Each one returns nothing on an error, so
// a failing section never fails Home.

import { suspendedAmong, withoutSuspended } from "@/lib/suspensions-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { listUpcomingBirthdays } from "@/lib/birthdays-server";
import { giverNameForOwner, reservationsHiddenFrom } from "@/lib/gifts";
import { parseDetailChanges, shownSide } from "@/lib/item-details";
import { profileAudience, seesOnProfile } from "@/lib/list-access";
import { displayName } from "@/lib/profile-link";
import { profilePhotoUrl } from "@/lib/profile-photos";
import { birthdayIsSoon, FOLLOW_REQUESTS_SHOWN, FOLLOWING_UPDATES_SHOWN, UPDATES_SHOWN } from "@/lib/home-feed";
import type { UpcomingBirthday } from "@/lib/gift-profile";
import type {
  DashboardDetailReview,
  DashboardFollowingUpdate,
  DashboardFollowRequest,
  DashboardUpdate,
} from "@/lib/dashboard-page-types";

function logged<T>(what: string, fallback: T) {
  return (error: unknown): T => {
    console.error(`[home] Failed to load ${what}:`, error);
    return fallback;
  };
}

/** The newest few people waiting for the user to approve their follow. */
export async function loadFollowRequests(userId: string): Promise<DashboardFollowRequest[]> {
  const { data, error } = await supabaseAdmin
    .from("follows")
    .select("person:profiles!follows_follower_id_fkey(id, public_id, full_name, avatar_url)")
    .eq("followee_id", userId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(FOLLOW_REQUESTS_SHOWN);
  if (error) return logged("follow requests", [])(error);
  type Row = { person: { id: string; public_id: string; full_name: string | null; avatar_url: string | null } | null };
  // Suspended accounts are left out (see "Support actions" in .claude/rules/support-view.md).
  return (await withoutSuspended((data ?? []) as unknown as Row[], (row) => row.person?.id))
    .filter((row) => row.person)
    .map(({ person }) => ({
      publicId: person!.public_id,
      name: displayName(person!),
      photoUrl: profilePhotoUrl(person!),
    }));
}

/** A list the user manages, as the dashboard loaded it. */
interface ManagedList {
  id: string;
  title: string;
  owner_id: string;
  settings?: unknown;
  registry_items?: ManagedItem[] | null;
}

interface ManagedItem {
  id: string;
  registry_id?: string;
  title?: string;
  purchases?: { id: string; status: string; created_at: string; buyer_name: string; hide_giver?: boolean | null }[] | null;
}

/**
 * Lists with details the extension read that nobody has reviewed: the same
 * ones each list's page offers in DetailReview (src/lib/item-details-server.ts),
 * counted by each item's own list.
 */
export async function loadDetailReviews(lists: ManagedList[]): Promise<DashboardDetailReview[]> {
  const listOf = new Map<string, ManagedList>();
  for (const list of lists) {
    for (const item of list.registry_items ?? []) {
      // Placed items are counted on their own list, if the user manages it.
      if ((item.registry_id ?? list.id) === list.id) listOf.set(item.id, list);
    }
  }
  if (listOf.size === 0) return [];

  const { data: reads, error } = await supabaseAdmin
    .from("item_detail_reads")
    .select("item_id, changes")
    .is("reviewed_at", null)
    .in("item_id", [...listOf.keys()]);
  // The table is missing until its migration runs.
  if (error || !reads || reads.length === 0) return [];

  const { data: items } = await supabaseAdmin
    .from("registry_items")
    .select("id, title, price, image_url, is_parent_purchased")
    .in(
      "id",
      reads.map((read) => read.item_id as string),
    );
  const byId = new Map((items ?? []).map((item) => [item.id as string, item]));

  const byList = new Map<string, DashboardDetailReview>();
  for (const read of reads) {
    const item = byId.get(read.item_id as string);
    const list = listOf.get(read.item_id as string);
    if (!item || !list) continue;
    // A change someone has edited over since isn't shown on the list's page either.
    const changes = parseDetailChanges(read.changes).filter((change) => shownSide(change, item as never));
    if (changes.length === 0) continue;
    const entry = byList.get(list.id) ?? { listId: list.id, listTitle: list.title, items: 0, pricesOnly: true };
    entry.items += 1;
    entry.pricesOnly &&= changes.every((change) => change.field === "price" && change.before !== null);
    byList.set(list.id, entry);
  }
  return [...byList.values()];
}

/** An event the user hosts, as listEventsForUser returns it. */
interface HostedEvent {
  id: string;
  title: string;
  event_date: string | null;
  cancelled_at?: string | null;
}

/**
 * What happened since `since` on the lists the user manages and the events
 * they host, newest first: gifts, items a co-manager added, suggestions and
 * RSVPs. Each list or event gives at most one update of each kind.
 */
export async function loadUpdates({
  lists,
  hostedEvents,
  viewerId,
  hiddenItemIds,
  since,
  today,
}: {
  lists: ManagedList[];
  hostedEvents: HostedEvent[];
  viewerId: string;
  /** Items whose gifts are hidden from this owner because another list they're on hides them. */
  hiddenItemIds: Set<string>;
  since: string;
  today: string;
}): Promise<DashboardUpdate[]> {
  const listIds = lists.map((list) => list.id);
  const titles = new Map(lists.map((list) => [list.id, list.title]));
  const updates: DashboardUpdate[] = [];

  // Gifts, from the purchases the cards already loaded. A gift on an item
  // that's on several lists counts once, on the first list it's on. Nothing
  // from a list whose owner hides what's been reserved from themselves.
  const seen = new Set<string>();
  for (const list of lists) {
    if (reservationsHiddenFrom(list, viewerId, true)) continue;
    const gifts = (list.registry_items ?? []).flatMap((item) =>
      hiddenItemIds.has(item.id)
        ? []
        : (item.purchases ?? [])
            .filter((p) => p.status !== "cancelled" && p.created_at >= since && !seen.has(p.id))
            .map((p) => ({ ...p, itemTitle: item.title ?? null })),
    );
    if (gifts.length === 0) continue;
    for (const gift of gifts) seen.add(gift.id);
    gifts.sort((a, b) => b.created_at.localeCompare(a.created_at));
    const one = gifts.length === 1;
    updates.push({
      id: `gifts:${list.id}`,
      kind: "gifts",
      targetId: list.id,
      targetTitle: list.title,
      count: gifts.length,
      itemTitle: one ? gifts[0].itemTitle : null,
      name: one ? giverNameForOwner(gifts[0]) : null,
      photoUrl: null,
      yes: 0,
      at: gifts[0].created_at,
    });
  }

  const upcoming = hostedEvents.filter((event) => !event.cancelled_at && event.event_date && event.event_date >= today);
  const [items, suggestions, rsvps] = await Promise.all([
    listIds.length > 0 ? itemsAddedByOthers(listIds, viewerId, since) : [],
    listIds.length > 0
      ? supabaseAdmin
          .from("suggestions")
          .select("registry_id, title, suggested_by_name, created_at")
          .in("registry_id", listIds)
          .eq("status", "pending")
          .gte("created_at", since)
          .order("created_at", { ascending: false })
          .then(({ data }) => data ?? [], logged("suggestions", []))
      : [],
    upcoming.length > 0
      ? supabaseAdmin
          .from("event_guests")
          .select("event_id, name, rsvp_status, responded_at")
          .in(
            "event_id",
            upcoming.map((event) => event.id),
          )
          .in("rsvp_status", ["yes", "maybe", "no"])
          .gte("responded_at", since)
          .order("responded_at", { ascending: false })
          .then(({ data }) => data ?? [], logged("RSVPs", []))
      : [],
  ]);

  // Items, one update per list and person.
  const itemGroups = new Map<string, typeof items>();
  for (const item of items) {
    const key = `${item.registry_id}:${item.added_by}`;
    itemGroups.set(key, [...(itemGroups.get(key) ?? []), item]);
  }
  for (const [key, group] of itemGroups) {
    const first = group[0];
    updates.push({
      id: `items:${key}`,
      kind: "items",
      targetId: first.registry_id,
      targetTitle: titles.get(first.registry_id) ?? "",
      count: group.length,
      itemTitle: group.length === 1 ? first.title : null,
      name: first.name,
      photoUrl: first.photoUrl,
      yes: 0,
      at: first.created_at,
    });
  }

  // Suggestions, one update per list.
  const suggestionGroups = new Map<string, typeof suggestions>();
  for (const s of suggestions) {
    suggestionGroups.set(s.registry_id, [...(suggestionGroups.get(s.registry_id) ?? []), s]);
  }
  for (const [listId, group] of suggestionGroups) {
    const one = group.length === 1;
    updates.push({
      id: `suggestions:${listId}`,
      kind: "suggestions",
      targetId: listId,
      targetTitle: titles.get(listId) ?? "",
      count: group.length,
      itemTitle: one ? group[0].title : null,
      name: one ? group[0].suggested_by_name?.trim() || null : null,
      photoUrl: null,
      yes: 0,
      at: group[0].created_at,
    });
  }

  // RSVPs, one update per event. A guest on the waitlist said yes but isn't
  // in yet, so they don't count as a yes.
  const eventTitles = new Map(upcoming.map((event) => [event.id, event.title]));
  const rsvpGroups = new Map<string, typeof rsvps>();
  for (const r of rsvps) {
    rsvpGroups.set(r.event_id, [...(rsvpGroups.get(r.event_id) ?? []), r]);
  }
  for (const [eventId, group] of rsvpGroups) {
    const one = group.length === 1;
    updates.push({
      id: `rsvps:${eventId}`,
      kind: "rsvps",
      targetId: eventId,
      targetTitle: eventTitles.get(eventId) ?? "",
      count: group.length,
      itemTitle: null,
      name: one ? group[0].name : null,
      photoUrl: null,
      yes: group.filter((r) => r.rsvp_status === "yes").length,
      at: group[0].responded_at as string,
    });
  }

  return updates.sort((a, b) => b.at.localeCompare(a.at)).slice(0, UPDATES_SHOWN);
}

/**
 * Items added since `since` to these lists by someone other than the user,
 * newest first, with who added them. Empty until
 * 20261130100000_item_added_by.sql has run.
 */
async function itemsAddedByOthers(listIds: string[], viewerId: string, since: string) {
  const { data, error } = await supabaseAdmin
    .from("registry_items")
    .select("registry_id, title, created_at, added_by")
    .in("registry_id", listIds)
    .gte("created_at", since)
    .not("added_by", "is", null)
    .neq("added_by", viewerId)
    .order("created_at", { ascending: false });
  if (error) {
    // 42703: the column isn't there yet.
    if (error.code !== "42703") console.error("[home] Failed to load added items:", error);
    return [];
  }
  const rows = (data ?? []) as { registry_id: string; title: string; created_at: string; added_by: string }[];
  if (rows.length === 0) return [];
  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, public_id, full_name, avatar_url")
    .in("id", [...new Set(rows.map((row) => row.added_by))]);
  const people = new Map((profiles ?? []).map((p) => [p.id as string, p]));
  return rows.map((row) => {
    const person = people.get(row.added_by);
    return {
      ...row,
      name: displayName(person ?? { full_name: null }),
      photoUrl: person ? profilePhotoUrl(person) : null,
    };
  });
}

/**
 * Items added since `since` to the lists the user sees on the profiles of
 * people they follow: the same lists the Following page shows
 * (listFollowingFeed in src/lib/follows.ts). Never a private list, and never
 * one its owner shows to fewer people than the user. Newest first.
 */
export async function loadFollowingUpdates(userId: string, since: string): Promise<DashboardFollowingUpdate[]> {
  const [{ data: follows, error }, { data: followerRows }] = await Promise.all([
    supabaseAdmin
      .from("follows")
      .select("person:profiles!follows_followee_id_fkey(id, public_id, full_name, avatar_url)")
      .eq("follower_id", userId)
      .eq("status", "approved"),
    supabaseAdmin.from("follows").select("follower_id").eq("followee_id", userId).eq("status", "approved"),
  ]);
  if (error) return logged("followed people", [])(error);
  type Person = { id: string; public_id: string; full_name: string | null; avatar_url: string | null };
  const owners = new Map(
    ((follows ?? []) as unknown as { person: Person | null }[])
      .filter((row) => row.person)
      .map(({ person }) => [person!.id, person!]),
  );
  for (const id of await suspendedAmong(owners.keys())) owners.delete(id);
  if (owners.size === 0) return [];
  const friends = new Set((followerRows ?? []).map((row) => row.follower_id as string));

  const { data: listed } = await supabaseAdmin
    .from("registries")
    .select("id, slug, title, owner_id, is_public, is_private, listed_on_profile, profile_audience")
    .in("owner_id", [...owners.keys()])
    .eq("listed_on_profile", true);
  // profileAudience leaves out private lists.
  const lists = (listed ?? []).filter((list) =>
    seesOnProfile(profileAudience(list), friends.has(list.owner_id as string) ? "friend" : "follower"),
  );
  if (lists.length === 0) return [];

  const { data: items } = await supabaseAdmin
    .from("registry_items")
    .select("id, registry_id, title, image_url, created_at")
    .in(
      "registry_id",
      lists.map((list) => list.id as string),
    )
    .gte("created_at", since)
    .order("created_at", { ascending: false });

  const byList = new Map<string, NonNullable<typeof items>>();
  for (const item of items ?? []) {
    byList.set(item.registry_id as string, [...(byList.get(item.registry_id as string) ?? []), item]);
  }
  const updates: DashboardFollowingUpdate[] = [];
  for (const list of lists) {
    const added = byList.get(list.id as string);
    if (!added || added.length === 0) continue;
    const owner = owners.get(list.owner_id as string)!;
    updates.push({
      id: list.id as string,
      slug: list.slug as string,
      listTitle: list.title as string,
      ownerName: displayName(owner),
      ownerPhotoUrl: profilePhotoUrl(owner),
      count: added.length,
      items: added.slice(0, 3).map((item) => ({
        id: item.id as string,
        title: item.title as string,
        imageUrl: (item.image_url as string | null) ?? null,
      })),
      at: added[0].created_at as string,
    });
  }
  return updates.sort((a, b) => b.at.localeCompare(a.at)).slice(0, FOLLOWING_UPDATES_SHOWN);
}

/** Birthdays of people the user follows in the next two weeks, soonest first. */
export async function loadSoonBirthdays(userId: string, today: string): Promise<UpcomingBirthday[]> {
  const birthdays = await listUpcomingBirthdays(userId, today).catch(logged("birthdays", [] as UpcomingBirthday[]));
  return birthdays.filter((birthday) => birthdayIsSoon(birthday.date, today)).slice(0, 2);
}
