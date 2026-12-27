// What the My registries tab shows (src/app/(protected)/dashboard/(tabs)/(overview)/page.tsx).
// The website's page and the phone app (src/app/api/app/data) both load it
// here, so the cards count the same items and gifts.
//
// Server-only: it reads with the service-role client for the signed-in user.

import type { User } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/server";
import { loadOpenAddressRequests } from "@/lib/address-requests-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { emailFilter } from "@/lib/email-address";
import { countFollowRequests } from "@/lib/follows";
import { formatEventTime, formatShortEventDate, summarizeRsvps } from "@/lib/events";
import {
  eventRevealsFor,
  getEventsForReveal,
  getGiftsRevealedThrough,
  listEventsForUser,
  listHostInvitesForUser,
  listInvitedEventsForUser,
  loadItemReveals,
  listLinkedEventsForUser,
  type EventListEntry,
} from "@/lib/events-server";
import { loadDetailReviews, loadFollowingUpdates, loadFollowRequests, loadSoonBirthdays, loadUpdates } from "@/lib/home-feed-server";
import { dueCheckIns } from "@/lib/gift-checkin-server";
import { historyViewer } from "@/lib/gift-history-server";
import { homeRoundup } from "@/lib/gift-roundup-server";
import { UPDATE_DAYS } from "@/lib/home-feed";
import { eventCardLook } from "@/lib/event-design";
import { rsvpClosedReason } from "@/lib/event-rsvp-rules";
import { eventProgress } from "@/lib/event-times";
import { dateIn } from "@/lib/event-updates";
import { pickUpcomingEvents, waitingForReply, type UpcomingEventCandidate } from "@/lib/upcoming-events";
import { getSessionUser } from "@/lib/viewer";
import { viewerTimeZone } from "@/lib/viewer-today";
import { getSupportViewer } from "@/lib/support";
import {
  cardGiftCounts,
  giftActivityAction,
  giftStatusHiddenFrom,
  giverNameForOwner,
  itemsHiddenOnCard,
  reservationsHiddenFrom,
  type CardReveals,
  type StoreBought,
} from "@/lib/gifts";
import { loadStoreCounts } from "@/lib/store-purchases-server";
import { itemsHiddenFromOwner, loadPlacements, type Placement } from "@/lib/list-items";
import { orderLists } from "@/lib/list-order";
import { revealedThroughForItem } from "@/lib/reveal";
import { displayName } from "@/lib/profile-link";
import { profilePhotoUrl } from "@/lib/profile-photos";
import type {
  DashboardCard,
  DashboardData,
  DashboardHostInvite,
  DashboardManager,
} from "@/lib/dashboard-page-types";

export type * from "@/lib/dashboard-page-types";

type CardPurchase = {
  id: string;
  status: string;
  created_at: string;
  buyer_name: string;
  hide_giver?: boolean | null;
  quantity?: number | null;
  event_guest_id?: string | null;
  recorded_by?: string | null;
};
type CardItem = {
  id: string;
  quantity_needed: number;
  quantity_fulfilled: number;
  is_parent_purchased: boolean;
  guests_can_cover?: boolean;
  marked_gifted?: boolean;
  store_bought?: StoreBought | null;
  price: number | null;
  purchases: CardPurchase[] | null;
};

// Purchases that still count: everything except cancelled reservations.
function activePurchases(registry: any): CardPurchase[] {
  return ((registry.registry_items as CardItem[] | null) || [])
    .flatMap((item) => item.purchases || [])
    .filter((p) => p.status !== "cancelled");
}

function toCard(
  registry: any,
  viewerId: string,
  hiddenItems: HiddenItems,
  reveals: CardReveals | undefined,
  hiddenItemReveals: CardReveals,
  role: DashboardCard["role"],
  weekAgo: number,
  managers: DashboardManager[],
): DashboardCard {
  // An owner at "Hidden" sees only the gifts revealed to them, as on the
  // list's page. At "What's been gifted" they see what's taken, but no gifts,
  // since those name who gave them, except on an item that's also on a list
  // at "Hidden" (itemsHiddenOnCard).
  // A co-manager sees nothing while an event holds the list (heldFromManagers).
  const hidden = giftStatusHiddenFrom(registry, viewerId, true);
  const detailsHidden = reservationsHiddenFrom(registry, viewerId, true);
  const allItems = (registry.registry_items as CardItem[] | null) || [];
  const visiblePurchases = detailsHidden
    ? []
    : activePurchases({ registry_items: allItems.filter((item) => !hiddenItems.hidden.has(item.id)) });
  const { progress, revealedGifts } = cardGiftCounts(allItems, {
    reveals: hidden ? (reveals ?? { ownerId: viewerId, throughByItem: new Map(), eventReveals: new Map() }) : null,
    hiddenItemIds: itemsHiddenOnCard(registry, viewerId, hiddenItems, true),
    hiddenItemReveals,
  });
  const recentPurchases = [...visiblePurchases].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 3);

  return {
    id: registry.id,
    owner_id: registry.owner_id,
    title: registry.title,
    slug: registry.slug,
    event_date: registry.event_date ?? null,
    is_public: Boolean(registry.is_public),
    is_private: Boolean(registry.is_private),
    listed_on_profile: Boolean(registry.listed_on_profile),
    photo_url: registry.photo_url ?? null,
    registry_type: registry.registry_type || "baby",
    event_type: registry.event_type ?? null,
    honoree_names: registry.honoree_names ?? null,
    settings: registry.settings ?? null,
    created_at: registry.created_at,
    role,
    totalItems: allItems.length,
    fulfilledItems: progress.gifted,
    progress,
    totalValue: allItems.reduce((sum, item) => sum + (item.price || 0), 0),
    recentActivity: recentPurchases.map((p) => ({ id: p.id, name: giverNameForOwner(p), action: giftActivityAction(p) })),
    giftsThisWeek: visiblePurchases.filter((p) => Date.parse(p.created_at) >= weekAgo).length,
    reservationsHidden: hidden,
    revealedGifts,
    managers,
  };
}

/** Items on several lists that a list hides from this person (withPlacedItems). */
type HiddenItems = { hidden: Set<string>; statusHidden: Set<string> };

// The person's own session, or the service-role client for the support team's copy.
type ServerClient = Awaited<ReturnType<typeof createClient>> | typeof supabaseAdmin;

// The title is for Home's updates ("Ana is giving Rain jacket"). A gift's
// event_guest_id and recorded_by decide when it's revealed, and go no further.
const CARD_ITEM_FIELDS =
  "id, title, quantity_needed, quantity_fulfilled, is_parent_purchased, guests_can_cover, marked_gifted, price, purchases(id, status, reserved_until, created_at, buyer_name, hide_giver, quantity, event_guest_id, recorded_by)";

/**
 * Adds the items placed on each list from its owner's other lists
 * (src/lib/list-items.ts), so the cards count every item on the list. Also
 * returns the items whose gifts are hidden from this person because another
 * list they're on hides them from its owner: who gave what (`hidden`), and
 * what's taken (`statusHidden`). And the placements, or null when they
 * couldn't be read.
 */
async function withPlacedItems(
  registries: any[],
  viewerId: string,
): Promise<{ hiddenItems: HiddenItems; placements: Placement[] | null }> {
  const placements = await loadPlacements(registries.map((r) => r.id as string)).catch(() => null);
  if (!placements || placements.length === 0) {
    return { hiddenItems: { hidden: new Set(), statusHidden: new Set() }, placements };
  }

  const ids = [...new Set(placements.map((p) => p.item_id))];
  const [{ data: placedItems }, hidden, statusHidden] = await Promise.all([
    supabaseAdmin.from("registry_items").select(`registry_id, ${CARD_ITEM_FIELDS}`).in("id", ids),
    itemsHiddenFromOwner(ids, viewerId).catch(() => new Set<string>()),
    // When this can't be read, hide what's taken too, as the details are.
    itemsHiddenFromOwner(ids, viewerId, "status").catch(() => null),
  ]);
  const byId = new Map((placedItems ?? []).map((item: any) => [item.id as string, item]));
  const byList = new Map(registries.map((r) => [r.id as string, r]));
  for (const p of placements) {
    const registry = byList.get(p.registry_id);
    const item = byId.get(p.item_id);
    if (!registry || !item || item.registry_id === p.registry_id) continue;
    registry.registry_items = [...(registry.registry_items ?? []), item];
  }
  return { hiddenItems: { hidden, statusHidden: statusHidden ?? hidden }, placements };
}

/** Adds what the store says was bought to each list's items. */
async function addStoreBought(registries: any[]): Promise<void> {
  const items = registries.flatMap((registry) => (registry.registry_items as CardItem[] | null) ?? []);
  const { bought } = await loadStoreCounts(items.map((item) => item.id));
  for (const item of items) item.store_bought = bought.get(item.id) ?? null;
}

/**
 * What decides which gifts show on the cards of lists that hide what's taken
 * from this owner, by list id. A list that's missing reveals nothing. Without
 * the placements none are here, since an item could be on another list whose
 * event is still coming.
 */
async function loadCardReveals(
  registries: any[],
  placements: Placement[] | null,
  viewerId: string,
): Promise<Map<string, CardReveals>> {
  const hiding = registries.filter((registry) => giftStatusHiddenFrom(registry, viewerId));
  if (hiding.length === 0 || !placements) return new Map();

  // The lists each item is on that hide who gave what. All of an item's
  // lists have one owner, so every one of them is here.
  const listsByItem = new Map<string, Set<string>>();
  const addList = (itemId: string, listId: string) =>
    listsByItem.set(itemId, (listsByItem.get(itemId) ?? new Set<string>()).add(listId));
  const hidingIds = new Set<string>();
  for (const registry of registries) {
    if (!reservationsHiddenFrom(registry, viewerId)) continue;
    hidingIds.add(registry.id);
    for (const item of (registry.registry_items as CardItem[] | null) ?? []) addList(item.id, registry.id);
  }
  for (const placement of placements) {
    if (hidingIds.has(placement.registry_id)) addList(placement.item_id, placement.registry_id);
  }
  const sharing = [...new Set([...listsByItem.values()].filter((lists) => lists.size > 1).flatMap((lists) => [...lists]))];

  try {
    const [throughs, events, eventReveals] = await Promise.all([
      Promise.all(hiding.map((registry) => getGiftsRevealedThrough(registry.id))),
      Promise.all(sharing.map(async (id) => [id, await getEventsForReveal(id)] as const)),
      eventRevealsFor(hiding.flatMap(activePurchases)),
    ]);
    const eventsByList = new Map(events);
    return new Map(
      hiding.map((registry, index) => {
        const throughByItem = new Map<string, string | null>();
        for (const item of (registry.registry_items as CardItem[] | null) ?? []) {
          const others = [...(listsByItem.get(item.id) ?? [])].filter((id) => id !== registry.id);
          throughByItem.set(
            item.id,
            revealedThroughForItem(throughs[index], others.flatMap((id) => eventsByList.get(id) ?? [])),
          );
        }
        return [registry.id as string, { ownerId: viewerId, throughByItem, eventReveals }];
      }),
    );
  } catch (error) {
    console.error("[dashboard] Failed to load revealed gifts:", error);
    return new Map();
  }
}

// What each registry card needs: the registry, its items, and their purchases.
// The items are the ones whose registry_id is this registry. Naming that link
// matters: registry_item_placements also joins registries and items, and
// without the name Supabase refuses the query as ambiguous (PGRST201).
const REGISTRY_CARD_FIELDS = `
  *,
  registry_items!registry_items_registry_id_fkey(${CARD_ITEM_FIELDS})
`;

// Registries the user helps manage but doesn't own. On the person's own
// visit, pending email invites are accepted first, so a registry from a new
// invite shows up on this visit. The support team's copy accepts nothing.
async function loadSharedRegistries(supabase: ServerClient, user: User, acceptInvites: boolean) {
  if (acceptInvites && user.email) {
    const { data: pendingInvites } = await supabaseAdmin
      .from("registry_invites")
      .select("token")
      .filter("email", ...emailFilter(user.email))
      .gt("expires_at", new Date().toISOString());

    // With the user's own session: the function adds auth.uid() and ignores
    // p_user_id, so the service-role client would add nobody.
    for (const invite of pendingInvites || []) {
      await supabase.rpc("accept_registry_invite", {
        p_token: invite.token,
        p_user_id: user.id,
      });
      // Errors (already a manager, fully used, etc.) are ignored
    }
  }

  const { data: managedEntries } = await supabaseAdmin
    .from("registry_managers")
    .select("registry_id")
    .eq("user_id", user.id)
    .eq("role", "manager");

  const managedRegistryIds = (managedEntries || []).map((e) => e.registry_id);
  if (managedRegistryIds.length === 0) return [];

  const { data } = await supabase
    .from("registries")
    .select(REGISTRY_CARD_FIELDS)
    .in("id", managedRegistryIds)
    .order("created_at", { ascending: false });
  return (data || []).filter((registry) => registry.owner_id !== user.id);
}

/**
 * Everyone else who manages each list, owner first, then co-managers in the
 * order they joined. A list only the viewer manages gets none. A failure
 * leaves every list with none, rather than failing the tab.
 */
async function loadOtherManagers(registryIds: string[], viewerId: string): Promise<Map<string, DashboardManager[]>> {
  const byList = new Map<string, DashboardManager[]>();
  if (registryIds.length === 0) return byList;
  const { data: rows, error } = await supabaseAdmin
    .from("registry_managers")
    .select("registry_id, user_id, role, created_at")
    .in("registry_id", registryIds)
    .neq("user_id", viewerId)
    .order("created_at");
  if (error || !rows || rows.length === 0) return byList;

  const userIds = [...new Set(rows.map((row) => row.user_id as string))];
  const { data: profiles } = await supabaseAdmin
    .from("profiles")
    .select("id, public_id, full_name, avatar_url")
    .in("id", userIds);
  const people = new Map(
    (profiles ?? []).map((profile) => [
      profile.id as string,
      { name: displayName(profile), photoUrl: profilePhotoUrl(profile) } satisfies DashboardManager,
    ]),
  );

  const sorted = [...rows].sort((a, b) => Number(b.role === "owner") - Number(a.role === "owner"));
  for (const row of sorted) {
    const person = people.get(row.user_id as string) ?? { name: displayName({ full_name: null }), photoUrl: null };
    byList.set(row.registry_id as string, [...(byList.get(row.registry_id as string) ?? []), person]);
  }
  return byList;
}

/** The order the person chose for their lists, or null. Null too until 20261128085244_list_order.sql has run. */
async function loadListOrder(supabase: ServerClient, userId: string): Promise<string[] | null> {
  const { data, error } = await supabase.from("profiles").select("list_order").eq("id", userId).maybeSingle();
  return error ? null : ((data?.list_order as string[] | null) ?? null);
}

/**
 * "Coming up": the soonest events the user hosts or co-hosts, other people's
 * events they're invited to, and other people's events that link their lists,
 * as the Events tab lists them. An event that's in more than one keeps its
 * first entry, so one you're invited to that links your list shows your
 * reply, as on the Events tab. Cancelled events are only on the Events tab.
 *
 * The invitations they haven't answered come apart, for "Needs you". They
 * don't use up the places in "Coming up", and are in it too only for older
 * app builds, which have no other place for them.
 */
async function loadUpcomingEvents(
  user: User,
  { now, zone }: { now: Date; zone: string | null },
  hosted: EventListEntry[],
): Promise<Pick<DashboardData, "upcomingEvents" | "rsvpRequests">> {
  const [allInvited, linked] = await Promise.all([
    // Invitations to the account's email count only once it's confirmed.
    listInvitedEventsForUser({ id: user.id, email: user.email_confirmed_at ? (user.email ?? null) : null }),
    listLinkedEventsForUser(user.id),
  ]);
  const invited = allInvited.filter((event) => !event.cancelled_at);
  const today = dateIn(zone, now);
  // An event stays until it ends, not until its day does.
  const progress = (event: Parameters<typeof eventProgress>[0]) => {
    const is = eventProgress(event, now, zone);
    return { over: is === "over", ...(is === "on" ? { onNow: true } : {}) };
  };

  const rsvpRequests = waitingForReply(
    invited.map((event) => ({
      id: event.id,
      slug: event.slug,
      title: event.title,
      eventType: event.event_type,
      eventDate: event.event_date,
      time: formatEventTime(event),
      imageUrl: event.image_url,
      ...eventCardLook(event),
      ...progress(event),
      hostedBy: event.hosted_by,
      replyBy: event.rsvp_by,
      guestToken: event.guest_token,
      rsvp: event.rsvp_status,
      closed: rsvpClosedReason(event, dateIn(event.time_zone), false) !== null,
    })),
    today,
  );

  const candidates: UpcomingEventCandidate[] = [
    ...hosted
      .filter((event) => !event.cancelled_at)
      .map((event) => {
        const { guests, attending, maybe, pending } = summarizeRsvps(event.event_guests);
        return {
          id: event.id,
          slug: event.slug,
          title: event.title,
          eventType: event.event_type,
          eventDate: event.event_date,
          time: formatEventTime(event),
          imageUrl: event.image_url,
          ...eventCardLook(event),
          ...progress(event),
          role: "host" as const,
          summary: { guests, attending, maybe, pending },
        };
      }),
    ...invited.map((event) => ({
      id: event.id,
      slug: event.slug,
      title: event.title,
      eventType: event.event_type,
      eventDate: event.event_date,
      time: formatEventTime(event),
      imageUrl: event.image_url,
      ...eventCardLook(event),
      ...progress(event),
      role: "guest" as const,
      summary: null,
      rsvp: event.rsvp_status,
      guestToken: event.guest_token,
    })),
    ...linked
      .filter((event) => !event.cancelled_at)
      .map((event) => ({
        id: event.id,
        slug: event.slug,
        title: event.title,
        eventType: event.event_type,
        eventDate: event.event_date,
        // The tab's "Celebrating you" list shows only the date.
        time: null,
        imageUrl: event.image_url,
        ...eventCardLook(event),
        ...progress(event),
        role: "celebrating" as const,
        summary: null,
      })),
  ];
  const waiting = new Set(rsvpRequests.map((request) => request.id));
  const answered = pickUpcomingEvents(
    candidates.filter((event) => !waiting.has(event.id)),
    today,
  );
  const unanswered = pickUpcomingEvents(
    candidates.filter((event) => waiting.has(event.id)),
    today,
  );
  return {
    upcomingEvents: pickUpcomingEvents(
      [...answered, ...unanswered].map((event) => ({ ...event, over: false })),
      today,
      answered.length + unanswered.length,
    ),
    rsvpRequests,
  };
}

/**
 * Co-host invitations waiting for the user's answer, for "Needs you". They
 * match the account's email only once it's confirmed, as on the Events tab.
 * A failure leaves them out rather than failing Home.
 */
async function loadHostInvites(user: User, today: string): Promise<DashboardHostInvite[]> {
  try {
    const invites = await listHostInvitesForUser(
      { id: user.id, email: user.email_confirmed_at ? (user.email ?? null) : null },
      today,
    );
    return invites.map((invite) => ({
      id: invite.id,
      token: invite.token,
      title: invite.eventTitle,
      dateText: invite.eventDate ? formatShortEventDate(invite.eventDate) : null,
      inviterName: invite.inviterName,
    }));
  } catch (error) {
    console.error("[dashboard] Failed to load co-host invitations:", error);
    return [];
  }
}

/**
 * Loads Home for the signed-in user. Null when signed out. The Gift lists tab
 * passes `feed: false`: it shows only the lists, so it skips Home's sections.
 */
export async function loadDashboard({ feed = true }: { feed?: boolean } = {}): Promise<DashboardData | null> {
  // The top bar and the tabs look up the same user, and the lookup is cached
  // per request.
  const [supabase, user] = await Promise.all([createClient(), getSessionUser()]);
  if (!user) return null;
  return buildDashboard(supabase, user, { feed, ownVisit: true });
}

/**
 * Someone's Home as they see it, for the support team
 * (/support/users/[userId]/home). Read with the service-role client, and it
 * accepts none of their pending co-manager invites, so opening it changes
 * nothing. Null for anyone not on the support team, and for a guest's
 * anonymous session. See "Support view" in CLAUDE.md.
 */
export async function loadDashboardForSupport(userId: string): Promise<DashboardData | null> {
  if (!(await getSupportViewer())) return null;
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return null;
  const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
  const user = data?.user;
  if (!user || user.is_anonymous) return null;
  return buildDashboard(supabaseAdmin, user, { feed: true, ownVisit: false });
}

/**
 * Home for one account, with a client allowed to read its lists. `ownVisit` is
 * false for the support team's copy: it accepts no invites, and leaves out the
 * gift history, which only its owner sees.
 */
async function buildDashboard(
  supabase: ServerClient,
  user: User,
  { feed, ownVisit }: { feed: boolean; ownVisit: boolean },
): Promise<DashboardData> {
  const now = new Date();
  const zone = await viewerTimeZone();
  const today = dateIn(zone, now);

  // None of these needs another's result, so they run at the same time.
  // The page waits for the slowest one, not for all of them in a row.
  // Guests (anonymous sessions) can't plan events, follow anyone or be followed.
  const account = !user.is_anonymous;
  const withFeed = feed && account;
  const hosted = account
    ? listEventsForUser(user.id).catch((error) => {
        console.error("[dashboard] Failed to load hosted events:", error);
        return [] as EventListEntry[];
      })
    : Promise.resolve([] as EventListEntry[]);
  const since = new Date(now.getTime() - UPDATE_DAYS * 24 * 60 * 60 * 1000).toISOString();

  const [
    { data: registries },
    sharedRegistries,
    followRequestCount,
    { upcomingEvents, rsvpRequests },
    listOrder,
    followRequests,
    followingUpdates,
    birthdays,
    hostInvites,
    addressRequests,
    giftRoundup,
  ] = await Promise.all([
    supabase
      .from("registries")
      .select(REGISTRY_CARD_FIELDS)
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false }),
    loadSharedRegistries(supabase, user, ownVisit),
    user.is_anonymous ? 0 : countFollowRequests(user.id),
    // Guests (anonymous sessions) can't plan events. A failure here leaves
    // "Coming up" and the invitations out rather than the whole tab.
    account
      ? hosted
          .then((events) => loadUpcomingEvents(user, { now, zone }, events))
          .catch((error) => {
            console.error("[dashboard] Failed to load upcoming events:", error);
            return { upcomingEvents: [], rsvpRequests: [] };
          })
      : { upcomingEvents: [], rsvpRequests: [] },
    loadListOrder(supabase, user.id),
    withFeed ? loadFollowRequests(user.id) : [],
    withFeed ? loadFollowingUpdates(user.id, since).catch(() => []) : [],
    withFeed ? loadSoonBirthdays(user.id, today) : [],
    withFeed ? loadHostInvites(user, today) : [],
    withFeed ? loadOpenAddressRequests(user.id) : [],
    withFeed && ownVisit
      ? // By the server's day in UTC, as the Gifts pages go (homeAsksAboutChristmas).
        homeRoundup(historyViewer(user), now.toISOString().slice(0, 10)).catch((error) => {
          console.error("[dashboard] Failed to load the gift round-up:", error);
          return null;
        })
      : null,
  ]);

  const owned = registries || [];
  const [{ hiddenItems: hiddenOnLists, placements }, managers] = await Promise.all([
    withPlacedItems([...owned, ...sharedRegistries], user.id),
    loadOtherManagers(
      [...owned, ...sharedRegistries].map((registry) => registry.id as string),
      user.id,
    ),
  ]);

  // What was bought from each owner's Amazon registry. cardGiftCounts leaves
  // it out where the gifts are hidden.
  await addStoreBought([...owned, ...sharedRegistries]);

  const hiddenItemIds = hiddenOnLists.hidden;
  const weekAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  // An item on several lists counts its gifts once.
  const giftsThisWeek = new Set(
    [...owned, ...sharedRegistries]
      .flatMap((registry) =>
        reservationsHiddenFrom(registry, user.id, true)
          ? []
          : activePurchases({
              registry_items: ((registry.registry_items as CardItem[] | null) || []).filter(
                (item) => !hiddenItemIds.has(item.id),
              ),
            }),
      )
      .filter((p) => Date.parse(p.created_at) >= weekAgo)
      .map((p) => p.id),
  ).size;

  const managed = [...owned, ...sharedRegistries];
  const cardReveals = loadCardReveals(owned, placements, user.id);
  // Items on a list that shows gifts and on another that hides them. Their
  // cards count the gifts already revealed, as the lists' pages do.
  const hiddenItems = owned
    .filter((registry) => !giftStatusHiddenFrom(registry, user.id))
    .flatMap((registry) => (registry.registry_items as CardItem[] | null) ?? [])
    .filter((item) => hiddenItemIds.has(item.id));
  const itemReveals = loadItemReveals(
    hiddenItems.map((item) => item.id),
    activePurchases({ registry_items: hiddenItems }),
    user.id,
  );
  const [detailReviews, updates, giftCheckIns] = withFeed
    ? await Promise.all([
        loadDetailReviews(managed).catch(() => []),
        loadUpdates({
          lists: managed,
          hostedEvents: await hosted,
          viewerId: user.id,
          hiddenItemIds,
          since,
          today,
        }).catch((error) => {
          console.error("[dashboard] Failed to load updates:", error);
          return [];
        }),
        dueCheckIns(owned as never, user.id, now).catch((error) => {
          console.error("[dashboard] Failed to load gift check-ins:", error);
          return [];
        }),
      ])
    : [[], [], []];

  const [reveals, hiddenItemReveals] = await Promise.all([cardReveals, itemReveals]);
  const card = (registry: any, role: DashboardCard["role"]) =>
    toCard(registry, user.id, hiddenOnLists, reveals.get(registry.id), hiddenItemReveals, role, weekAgo, managers.get(registry.id) ?? []);
  const ownedCards = owned.map((registry) => card(registry, "owner"));
  const sharedCards = sharedRegistries.map((registry) => card(registry, "manager"));

  return {
    owned: ownedCards,
    shared: sharedCards,
    // Newest first, until the person puts them in their own order.
    lists: orderLists(
      [...ownedCards, ...sharedCards].sort((a, b) => b.created_at.localeCompare(a.created_at)),
      listOrder,
    ),
    giftsThisWeek,
    followRequestCount,
    // Until one of their registries is on their profile, the profile link has
    // nothing on it to share.
    showProfilePrompt: !user.is_anonymous && owned.length > 0 && !owned.some((registry) => registry.listed_on_profile),
    upcomingEvents,
    today,
    rsvpRequests,
    followRequests,
    hostInvites,
    addressRequests,
    detailReviews,
    giftCheckIns,
    updates,
    followingUpdates,
    birthdays,
    giftRoundup,
  };
}
