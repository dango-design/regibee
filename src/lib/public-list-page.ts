// What a list's public page loads, for the website's page (/r/<slug>) and the
// phone app's list screen (through /api/app/data). Both show the same thing
// to the same person.
//
// Registry data is read with the service-role client, always filtered by the
// slug in the link. Anonymous database clients have no read access to these
// tables (see supabase/migrations/009_restrict_registry_reads.sql), so the
// full list of registries can't be pulled with the public anon key. The
// result holds only what the page shows: not the owner's id or email, the
// store registry links or the settings, and never a gift idea.
//
// The loader reads no cookies. The website's page reads the guest's gifts
// and the event guest from its cookies and passes them in. The app passes
// the purchase ids it keeps on the phone, and the event and RSVP token of the
// invitation it came from.

import { isSuspended } from "@/lib/suspensions-server";
import { cache } from "react";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { sameEmail } from "@/lib/email-address";
import type { EventGuestContext } from "@/lib/event-guest-cookie";
import {
  canManageRegistry,
  eventGuestFromToken,
  eventIncludesRegistry,
  getGiftExchange,
  revealedGiftsOnFunds,
  revealedGiftsOnItems,
  type RevealedGift,
} from "@/lib/events-server";
import { exchangeKind } from "@/lib/events";
import { isUuid } from "@/lib/extension";
import { loadListSights, loadMyGiftSights } from "@/lib/gift-sight-server";
import { verifyBuyerLink } from "@/lib/buyer-link";
import { renamedList } from "@/lib/list-links";
import type { PaymentMethods, RegistrySettings, RegistryType } from "@/lib/types";
import { copyForRegistry, giftProfileNameFor, honoreeDisplayName, LIST_OWNER } from "@/lib/registry-copy";
import { headerChoice } from "@/lib/list-headers";
import { listDesign, storeListDesign } from "@/lib/list-design";
import { listIcon } from "@/lib/list-look";
import { listKindLabel } from "@/lib/occasions";
import { displayName, profilePath } from "@/lib/profile-link";
import { getViewer, getViewerRelation } from "@/lib/viewer";
import { viewerToday } from "@/lib/viewer-today";
import { visibleListGiftProfile } from "@/lib/list-gift-profile-server";
import { parseRetailerRegistries, type StoreId } from "@/lib/retailers";
import {
  coveredQuantity,
  fundAsRevealed,
  fundsPosition,
  giftHoldHours,
  isExpiredReservation,
  isOpenReservation,
  itemAsRevealed,
  listProgress,
  hiddenByRegibee,
  giftStatusHiddenFrom,
  giftVisibility,
  reservationsHiddenFrom,
  toMyItemGift,
  withStoreBought,
  type MyItemGift,
} from "@/lib/gifts";
import { isItemOnList, itemsHiddenFromOwner, loadListItems } from "@/lib/list-items";
import { canShareItems } from "@/lib/item-share";
import { listVisibility } from "@/lib/list-access";
import { loadStoreCounts } from "@/lib/store-purchases-server";
import { givenOnElfster, withElfsterGifts } from "@/lib/elfster-sync-server";
import { myGroupGiftsOnItems } from "@/lib/group-gifts-server";
import { accountForEvents, listEventsOnListForViewer } from "@/lib/shared-events-server";
import type { ListEventForViewer } from "@/lib/shared-events";
import type {
  GuestGifts,
  PublicListCategory,
  PublicListFund,
  PublicListItem,
  PublicListPageData,
  PublicListPrefill,
} from "@/lib/public-list-page-types";

const PURCHASE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const noReveals = Promise.resolve(new Map<string, RevealedGift[]>());

/** What the list loader needs besides the page's own columns. */
interface ListItemColumns {
  registry_id: string;
  sort_order: number;
  created_at: string;
}

/**
 * The list with this slug, or the list that had it before a rename
 * (src/lib/list-links.ts), so its `slug` can differ from the one asked for.
 * Cached, so the page's metadata and the page share one read.
 */
export const getPublicRegistry = cache(async (slug: string) => {
  const { data } = await supabaseAdmin.from("registries").select("*").eq("slug", slug).maybeSingle();
  if (data) return data;
  const renamed = await renamedList(slug);
  if (!renamed) return null;
  return (await supabaseAdmin.from("registries").select("*").eq("id", renamed.id).maybeSingle()).data;
});

/**
 * The name and photo of a shared item, for its link's preview in a text or a
 * post, or null when the item isn't on this list. The caller checks that the
 * list isn't private first.
 */
export async function sharedItemPreview(
  registryId: string,
  itemId: string,
): Promise<{ title: string; image_url: string | null } | null> {
  if (!isUuid(itemId) || !(await isItemOnList(itemId, registryId))) return null;
  const { data } = await supabaseAdmin.from("registry_items").select("title, image_url").eq("id", itemId).maybeSingle();
  return data ? { title: data.title as string, image_url: (data.image_url as string | null) ?? null } : null;
}

/**
 * A private list opens only for its owner and co-managers. Everyone else gets
 * the not-found page, even with its link or a gift email's signed link. So
 * does a list whose owner is suspended (see "Support actions" in
 * .claude/rules/support-view.md): its co-managers still open it.
 */
export async function listHiddenFromViewer(registry: { id: string; is_private: boolean; owner_id: string }) {
  if (!registry.is_private && !(await isSuspended(registry.owner_id))) return false;
  const viewer = await getViewer();
  return !(viewer && (await canManageRegistry(viewer.id, registry.id)));
}

/** Who the guest is, as far as the page can tell. */
export interface PublicListGuest {
  /**
   * The guest's own gifts: on the website, what the `regibee_my_gifts` cookie
   * holds; in the app, the purchase ids it keeps on the phone. A purchase id
   * counts only when it matches a live gift on that item.
   */
  gifts?: GuestGifts | null;
  /** The email and signature from a signed buyer link in a guest's gift email. */
  buyer?: { email: string; sig: string } | null;
  /** The guest from an event's gift link, from the website's signed cookie. */
  eventGuest?: EventGuestContext | null;
  /** The same from the app: the event's slug and the guest's RSVP token, checked here. */
  eventLink?: { event: string; token: string } | null;
}

// The events this list is on that the signed-in visitor and the list's owner
// are both invited to, where neither said no. None for the owner, who sees
// every event on their list's dashboard page.
async function loadListEvents(
  registry: { id: string; owner_id: string },
  viewer: { id: string; email?: string | null; email_confirmed_at?: string | null } | null,
): Promise<ListEventForViewer[]> {
  if (!viewer || viewer.id === registry.owner_id) return [];
  try {
    const owner = await accountForEvents(registry.owner_id);
    if (!owner) return [];
    const today = await viewerToday();
    return await listEventsOnListForViewer(
      registry.id,
      { id: viewer.id, email: viewer.email_confirmed_at ? (viewer.email ?? null) : null },
      owner,
      today,
    );
  } catch (err) {
    console.error("[registry] Failed to load the list's events:", err);
    return [];
  }
}

// Who shared the registry and how the viewer relates to them. The owner stays
// hidden from a viewer they've blocked.
async function loadOwner(listedOnProfile: boolean, ownerId: string) {
  if (!listedOnProfile) return { owner: null, ownerRelation: null };
  const { data: ownerProfile } = await supabaseAdmin
    .from("profiles")
    .select("id, public_id, full_name")
    .eq("id", ownerId)
    .single();
  if (!ownerProfile) return { owner: null, ownerRelation: null };
  const ownerRelation = await getViewerRelation(ownerProfile.id);
  if (ownerRelation.hidden) return { owner: null, ownerRelation };
  return {
    owner: {
      publicId: ownerProfile.public_id as string,
      path: profilePath(ownerProfile),
      name: displayName(ownerProfile),
    },
    ownerRelation,
  };
}

// A guest who came from a gift link on their event invitation. When their
// event includes this registry, or they're the Secret Santa of its owner, the
// gift forms start with their name and email. A Secret Santa also sees a
// notice that the owners won't see their name.
async function loadGuestPrefill(
  registry: { id: string },
  { eventGuest, eventLink }: Pick<PublicListGuest, "eventGuest" | "eventLink">,
): Promise<{
  prefill: PublicListPrefill | null;
  santaFor: string | null;
  eventTitle: string | null;
  /** The guest, when this list is part of their event. */
  guest: EventGuestContext | null;
  /** Their row on the event's guest list, which a gift they give here is saved with. */
  guestId: string | null;
  /** The guest's own invitation, to link back to. */
  fromEvent: { title: string; href: string } | null;
}> {
  const none = { prefill: null, santaFor: null, eventTitle: null, guest: null, guestId: null, fromEvent: null };
  try {
    const guest = eventLink
      ? await eventGuestFromToken(eventLink.event, eventLink.token, [registry.id])
      : (eventGuest ?? null);
    if (!guest) return none;
    const isSanta = guest.santa?.registryId === registry.id;
    // The event, when it includes this list: it links the list, or the list
    // is a guest's wishlist and everyone gives everyone. A group gift started
    // here shows on its invitation, by the same check
    // (eventFromInvitation in src/lib/actions/group-gifts.ts).
    let eventTitle: string | null = null;
    let included = false;
    let fromEvent: { title: string; href: string } | null = null;
    if (isUuid(guest.eventId) && isUuid(guest.guestId)) {
      const [includes, { data: event }, { data: me }] = await Promise.all([
        eventIncludesRegistry(guest.eventId, registry.id),
        supabaseAdmin.from("events").select("title, slug").eq("id", guest.eventId).maybeSingle(),
        supabaseAdmin
          .from("event_guests")
          .select("token")
          .eq("id", guest.guestId)
          .eq("event_id", guest.eventId)
          .not("rsvp_status", "in", "(requested,declined)")
          .maybeSingle(),
      ]);
      included = includes;
      eventTitle = included ? ((event?.title as string | undefined) ?? null) : null;
      // Back to their own invitation, where their RSVP shows. Only this
      // guest's cookie gets here, and their invitation already holds the
      // token. Off the guest list now, there's no link.
      if (event?.slug && me?.token) {
        fromEvent = {
          title: event.title as string,
          href: `/e/${event.slug}?g=${encodeURIComponent(me.token as string)}`,
        };
      }
    }
    if (!included && !isSanta) {
      return none;
    }
    return {
      // "Maria's guest" isn't a name to fill in.
      prefill: { name: guest.unnamed ? "" : guest.name, email: guest.email, secretGiver: isSanta },
      santaFor: isSanta ? guest.santa?.gifteeName || null : null,
      eventTitle,
      guest: isSanta ? null : guest,
      guestId: guest.guestId,
      fromEvent,
    };
  } catch (err) {
    console.error("[registry] Failed to read the event guest:", err);
    return none;
  }
}

/**
 * The signed-in account's name and email, for the gift forms. A guest from an
 * event's gift link keeps the details they gave the event.
 */
async function withAccountPrefill(
  prefill: PublicListPrefill | null,
  viewer: { id: string; email?: string | null } | null,
): Promise<PublicListPrefill | null> {
  if (prefill || !viewer) return prefill;
  const { data } = await supabaseAdmin.from("profiles").select("full_name").eq("id", viewer.id).maybeSingle();
  const name = (data?.full_name as string | null)?.trim() || "";
  const email = viewer.email ?? null;
  return name || email ? { name, email } : null;
}

/**
 * Who's getting what, for a guest of an everyone-gives-everyone event: the
 * names of the event's guests who reserved or gave each item here, so nobody doubles
 * up. Only guests of the same event see them, and only names of guests of
 * that event: a gift is matched to a guest when they reserved it from their
 * invitation, or gave the email on the guest list (purchases.event_guest_id). Never on the guest's own list, and
 * never a Secret Santa's name. Null when the viewer gets none.
 */
async function loadFellowGuestClaims(
  registry: { id: string; owner_id: string },
  guest: EventGuestContext | null,
  viewerId: string | null,
  itemIds: string[]
): Promise<{
  claims: Record<string, string[]>;
  /** The names in `claims` that haven't said they bought it yet. */
  reservedClaims: Record<string, string[]>;
  eventTitle: string;
  eventSlug: string;
  /** The guest whose wishlist this is, when it's a guest's. */
  listOwner: string | null;
  /** The event the guest came from. */
  eventId: string;
} | null> {
  if (!guest || !isUuid(guest.guestId) || viewerId === registry.owner_id) return null;
  try {
    const [{ data: me }, { data: event }, exchange, { data: listOwners }] = await Promise.all([
      supabaseAdmin
        .from("event_guests")
        .select("id, email, wishlist_registry_id")
        .eq("id", guest.guestId)
        .eq("event_id", guest.eventId)
        .maybeSingle(),
      supabaseAdmin.from("events").select("title, slug").eq("id", guest.eventId).maybeSingle(),
      getGiftExchange(guest.eventId),
      supabaseAdmin
        .from("event_guests")
        .select("name")
        .eq("event_id", guest.eventId)
        .eq("wishlist_registry_id", registry.id)
        .limit(1),
    ]);
    // Off the guest list now, or not an everyone-gives-everyone event.
    if (!me || !event || exchangeKind(exchange) !== "everyone") return null;
    if (me.wishlist_registry_id === registry.id) return null;
    // Or another list they added to the event themselves, like their child's.
    const { data: ownMore } = await supabaseAdmin
      .from("event_guest_lists")
      .select("registry_id")
      .eq("guest_id", me.id)
      .eq("registry_id", registry.id)
      .limit(1);
    if ((ownMore?.length ?? 0) > 0) return null;
    if (me.email) {
      const { data: owner } = await supabaseAdmin.auth.admin.getUserById(registry.owner_id);
      if (sameEmail(owner.user?.email, me.email)) return null;
    }

    const claims: Record<string, string[]> = {};
    const reservedClaims: Record<string, string[]> = {};
    const result = {
      claims,
      reservedClaims,
      eventTitle: event.title as string,
      eventSlug: event.slug as string,
      listOwner: (listOwners?.[0]?.name as string | undefined) ?? null,
      eventId: guest.eventId,
    };
    if (itemIds.length === 0) return result;
    const { data: purchases } = await supabaseAdmin
      .from("purchases")
      .select("registry_item_id, event_guest_id, hide_giver, status, reserved_until")
      .in("registry_item_id", itemIds)
      .not("event_guest_id", "is", null)
      .neq("status", "cancelled");
    const live = (purchases || []).filter(
      (p) => !p.hide_giver && !isExpiredReservation(p as { status: string; reserved_until: string | null })
    );
    const guestIds = [...new Set(live.map((p) => p.event_guest_id as string))];
    if (guestIds.length === 0) return result;
    const { data: givers } = await supabaseAdmin
      .from("event_guests")
      .select("id, name")
      .eq("event_id", guest.eventId)
      .in("id", guestIds);
    const names = new Map((givers || []).map((g) => [g.id as string, g.name as string]));
    const reserved: Record<string, Set<string>> = {};
    const given: Record<string, Set<string>> = {};
    for (const p of live) {
      // The guest's own gifts already say "Reserved for you".
      if (p.event_guest_id === me.id) continue;
      const name = names.get(p.event_guest_id as string);
      if (!name || !p.registry_item_id) continue;
      const list = (claims[p.registry_item_id] ??= []);
      if (!list.includes(name)) list.push(name);
      if (isOpenReservation(p as { status: string; reserved_until: string | null })) (reserved[p.registry_item_id] ??= new Set()).add(name);
      else (given[p.registry_item_id] ??= new Set()).add(name);
    }
    // Someone who bought one and holds another counts as having given it.
    for (const [itemId, holders] of Object.entries(reserved)) {
      reservedClaims[itemId] = [...holders].filter((name) => !given[itemId]?.has(name));
    }
    return result;
  } catch (err) {
    console.error("[registry] Failed to load what other guests reserved:", err);
    return null;
  }
}

/**
 * Everything the list's public page shows, or null when the viewer can't
 * open it: there's no list with this slug, or it's private and they don't
 * manage it.
 */
export async function loadPublicList(slug: string, guestInput: PublicListGuest = {}): Promise<PublicListPageData | null> {
  const [registry, viewer] = await Promise.all([getPublicRegistry(slug), getViewer()]);
  if (!registry) return null;
  if (await listHiddenFromViewer(registry)) return null;

  // Only registries the owner chose to show on their profile say who owns them,
  // so unlisted ones never point to a profile. The owner lookups don't depend
  // on the items, so both run at the same time.
  const [
    { owner, ownerRelation },
    { data: categories },
    { data: items },
    { data: cashFunds },
    { prefill: guestPrefill, santaFor, eventTitle: guestEventTitle, guest: eventGuest, guestId: eventGuestId, fromEvent },
    viewerManages,
    giftProfile,
    listEvents,
  ] = await Promise.all([
    loadOwner(Boolean(registry.listed_on_profile), registry.owner_id),
    supabaseAdmin
      .from("categories")
      .select("*")
      .eq("registry_id", registry.id)
      .order("sort_order"),
    // Its own items and the ones its owner placed on it from their other
    // lists, each in its category here (src/lib/list-items.ts).
    loadListItems<PublicListItem & ListItemColumns>(registry.id).then((data) => ({ data })),
    supabaseAdmin
      .from("cash_funds")
      .select("*")
      .eq("registry_id", registry.id),
    loadGuestPrefill(registry, guestInput).then(async (guest) => ({
      ...guest,
      prefill: await withAccountPrefill(guest.prefill, viewer).catch(() => guest.prefill),
    })),
    viewer ? canManageRegistry(viewer.id, registry.id) : Promise.resolve(false),
    // The owner's relation to the viewer is cached per request, so this and
    // loadOwner look it up once.
    visibleListGiftProfile(registry, viewer?.id ?? null),
    loadListEvents(registry, viewer),
  ]);

  const showBirthday = Boolean(giftProfile?.birthday);

  // The owner can hide what's been reserved from themselves (src/lib/gifts.ts).
  // When they open their own list's page, it shows only the gifts already
  // revealed to them, the same as their dashboard. So does a co-manager while
  // an event holds the list (heldFromManagers). Everyone else sees what's
  // taken.
  const hideReservations = reservationsHiddenFrom(registry, viewer?.id, viewerManages);
  // At "What's been gifted", the owner sees what's taken, just not who gave it.
  const hideStatus = giftStatusHiddenFrom(registry, viewer?.id, viewerManages);

  // Only the page's own columns go out, not the list loader's extras.
  const allItems: PublicListItem[] = (items || []).map((i) => ({
    id: i.id,
    title: i.title,
    external_url: i.external_url,
    image_url: i.image_url,
    price: i.price,
    quantity_needed: i.quantity_needed,
    quantity_fulfilled: i.quantity_fulfilled,
    is_essential: i.is_essential,
    is_parent_purchased: i.is_parent_purchased,
    guests_can_cover: i.guests_can_cover ?? true,
    marked_gifted: i.marked_gifted ?? false,
    is_open_to_used: i.is_open_to_used,
    minimum_condition: i.minimum_condition,
    notes: i.notes,
    category_id: i.category_id,
    gift_art: i.gift_art ?? null,
  }));

  // Group gifts (src/lib/group-gifts.ts): anyone but the list's managers can
  // start one, and sees the ones they organize or chipped in on. Managers
  // only ever see an ordinary reservation.
  const myGroupGifts =
    viewer && !viewerManages
      ? await myGroupGiftsOnItems(
          allItems.map((i) => i.id),
          viewer.id,
        ).catch((err) => {
          console.error("[registry] Failed to load group gifts:", err);
          return {};
        })
      : {};
  // A gift belongs to the item, and an item can be on several of the owner's
  // lists. If another of them hides what's been reserved, the owner doesn't
  // see this item's gifts here either.
  const hiddenItemIds =
    viewer && viewer.id === registry.owner_id && !hideStatus
      ? await itemsHiddenFromOwner(allItems.map((i) => i.id), viewer.id, "status").catch(() => new Set<string>())
      : new Set<string>();
  const hidesItem = (id: string) => hideStatus || hiddenItemIds.has(id);
  // The gifts revealed to the owner show as taken, without who gave them.
  const [revealedOnItems, revealedOnFunds] = await Promise.all([
    viewer ? revealedGiftsOnItems(allItems.filter((i) => hidesItem(i.id)).map((i) => i.id), viewer.id) : noReveals,
    viewer && hideStatus ? revealedGiftsOnFunds((cashFunds || []).map((f) => f.id as string), registry.id, viewer.id) : noReveals,
  ]);
  // A list kept in sync with an Elfster wishlist: what's been bought or
  // received there counts as taken, for guests only (src/lib/wishlist-import.ts).
  // Elfster never shows owners what's been bought for them, so neither do we.
  // What was bought straight from the owner's Amazon registry counts for
  // everyone, except on items whose gifts are hidden from the viewer.
  const [elfsterGiven, storeCounts] = await Promise.all([
    viewerManages ? new Map<string, number>() : givenOnElfster(allItems.map((i) => i.id)),
    loadStoreCounts(allItems.map((i) => i.id)),
  ]);
  const allCategories: PublicListCategory[] = ((categories || []) as PublicListCategory[]).map((c) => ({
    id: c.id,
    name: c.name,
    sort_order: c.sort_order,
  }));
  const allFunds: PublicListFund[] = ((cashFunds || []) as PublicListFund[]).map((fund) => {
    const shown: PublicListFund = {
      id: fund.id,
      title: fund.title,
      description: fund.description,
      goal_amount: fund.goal_amount,
      current_amount: fund.current_amount,
    };
    return hideStatus ? fundAsRevealed(shown, revealedOnFunds.get(fund.id) ?? []) : shown;
  });
  // A list with no name for its owner uses the owner's name when the page
  // already shows it, and "The list's owner" otherwise.
  const parentName = honoreeDisplayName(registry, owner?.name ?? LIST_OWNER);
  const copy = copyForRegistry(registry);
  const registryType = (registry.registry_type as RegistryType | undefined) || "baby";
  const isBabyRegistry = registryType === "baby";

  const paymentMethods = ((registry.settings as RegistrySettings | null)?.payment_methods as PaymentMethods | undefined) ?? null;

  // Only the store ids go to the browser. The owner's store registry links
  // stay on the server.
  const linkedStores: StoreId[] = isBabyRegistry
    ? parseRetailerRegistries(registry.settings).map((r) => r.store)
    : [];

  // The shipping address is only shown by the reserve dialog, after a guest
  // reserves a regular item, so it's only sent to visitors we can tie to a live
  // reservation here. The gifts cookie is readable and editable in the browser,
  // so it counts only when it holds the purchase id of that reservation; item
  // ids are public, purchase ids aren't. A verified buyer link also counts.
  const reservableItemIds = new Set(
    allItems.filter((i) => !i.is_parent_purchased).map((i) => i.id)
  );
  const allItemIds = new Set(allItems.map((i) => i.id));
  const allFundIds = new Set(allFunds.map((f) => f.id));

  // The guest's gifts on this list. Entries for other lists' items and funds
  // stay out: the page never looks them up.
  const myGifts: GuestGifts = {};
  for (const [itemId, value] of Object.entries(guestInput.gifts?.items ?? {})) {
    if (allItemIds.has(itemId) && typeof value === "string") (myGifts.items ??= {})[itemId] = value;
  }
  for (const [fundId, value] of Object.entries(guestInput.gifts?.funds ?? {})) {
    if (allFundIds.has(fundId) && typeof value === "number") (myGifts.funds ??= {})[fundId] = value;
  }

  // This visitor's own gifts, by item id. Covers of items the owners bought
  // are here too, so the guest can see and undo them, but they never reveal
  // the address: nothing ships.
  const myItemGifts: Record<string, MyItemGift> = {};

  const claimedItemByPurchase = new Map<string, string>();
  for (const [itemId, purchaseId] of Object.entries(myGifts.items ?? {})) {
    if (PURCHASE_ID_PATTERN.test(purchaseId)) claimedItemByPurchase.set(purchaseId, itemId);
  }

  // A visitor who arrived via a signed buyer link sees their purchases for
  // this registry highlighted, along with the ones in their cookie.
  const buyer = guestInput.buyer ?? null;
  let isVerifiedBuyer = false;
  if (buyer) {
    try {
      isVerifiedBuyer = verifyBuyerLink(buyer.email, slug, buyer.sig);
    } catch {
      // Invalid signature — ignore silently
    }
  }

  type PurchaseRow = {
    id: string;
    registry_item_id: string | null;
    cash_fund_id?: string | null;
    quantity?: number | null;
    amount?: number | string | null;
    status: string;
    reserved_until?: string | null;
  };
  type CoverRow = { registry_item_id: string | null; quantity: number | null };
  const noRows = Promise.resolve({ data: [] as PurchaseRow[] });
  // Emails are saved as the guest typed them, so match that and lowercase.
  const buyerEmails = isVerifiedBuyer && buyer ? [...new Set([buyer.email, buyer.email.toLowerCase()])] : null;
  // A Secret Santa's gift row holds no email, so the list's owners can't read
  // it (recordEventGuestOnGift in src/lib/actions/registry.ts). Their email is
  // in secret_givers, which only the server reads.
  const secretPurchaseIds: Promise<string[]> = buyerEmails
    ? Promise.resolve(
        supabaseAdmin.from("secret_givers").select("purchase_id").in("buyer_email", buyerEmails),
      ).then(({ data }) => (data || []).map((row) => row.purchase_id as string))
    : Promise.resolve([]);
  const buyerPurchases = async (
    column: "registry_item_id" | "cash_fund_id",
    ids: string[],
  ): Promise<{ data: PurchaseRow[] | null }> => {
    if (!buyerEmails || ids.length === 0) return { data: [] };
    const columns = "id, registry_item_id, cash_fund_id, amount, status, reserved_until, quantity";
    const secretIds = await secretPurchaseIds;
    const [byEmail, bySecretGiver] = await Promise.all([
      supabaseAdmin
        .from("purchases")
        .select(columns)
        .in("buyer_email", buyerEmails)
        .neq("status", "cancelled")
        .in(column, ids),
      secretIds.length > 0
        ? supabaseAdmin.from("purchases").select(columns).in("id", secretIds).neq("status", "cancelled").in(column, ids)
        : noRows,
    ]);
    return { data: [...((byEmail.data as PurchaseRow[] | null) || []), ...((bySecretGiver.data as PurchaseRow[] | null) || [])] };
  };

  // These lookups only need the items, so they run at the same time.
  const parentPurchasedIds = allItems.filter((i) => i.is_parent_purchased).map((i) => i.id);
  const reservableIds = [...reservableItemIds];
  const [
    { data: coverPurchases },
    { data: claimedPurchases },
    { data: buyerItemPurchases },
    { data: buyerFundPurchases },
    { data: openReservations },
    fellowGuests,
    sights,
  ] = await Promise.all([
    // How many times each parent-purchased item has been covered
    parentPurchasedIds.length > 0
      ? supabaseAdmin
          .from("purchases")
          .select("registry_item_id, quantity")
          .in("registry_item_id", parentPurchasedIds)
          .neq("status", "cancelled")
      : noRows,
    claimedItemByPurchase.size > 0
      ? supabaseAdmin
          .from("purchases")
          .select("id, registry_item_id, status, reserved_until, quantity")
          .in("id", [...claimedItemByPurchase.keys()])
          .neq("status", "cancelled")
      : noRows,
    buyerPurchases("registry_item_id", allItems.map((i) => i.id)),
    buyerPurchases("cash_fund_id", allFunds.map((f) => f.id)),
    // Reservations still on hold, for the counts below
    reservableIds.length > 0
      ? supabaseAdmin
          .from("purchases")
          .select("id, registry_item_id, quantity, status, reserved_until")
          .in("registry_item_id", reservableIds)
          .eq("status", "reserved")
          .not("reserved_until", "is", null)
      : noRows,
    loadFellowGuestClaims(registry, eventGuest, viewer?.id ?? null, allItems.map((i) => i.id)),
    loadListSights({
      list: registry,
      itemIds: allItems.map((i) => i.id),
      eventGuestId,
      secret: Boolean(guestPrefill?.secretGiver),
    }),
  ]);

  const coverCounts: Record<string, number> = {};
  for (const p of (coverPurchases || []) as CoverRow[]) {
    if (p.registry_item_id) {
      coverCounts[p.registry_item_id] = (coverCounts[p.registry_item_id] || 0) + (p.quantity || 1);
    }
  }

  let hasReservation = false;
  for (const p of (claimedPurchases || []) as PurchaseRow[]) {
    if (p.registry_item_id && claimedItemByPurchase.get(p.id) === p.registry_item_id) {
      if (reservableItemIds.has(p.registry_item_id)) hasReservation = true;
      myItemGifts[p.registry_item_id] = toMyItemGift(p);
    }
  }

  for (const p of [...(buyerItemPurchases || []), ...(buyerFundPurchases || [])] as PurchaseRow[]) {
    if (p.registry_item_id) {
      (myGifts.items ??= {})[p.registry_item_id] = "reserved";
      if (reservableItemIds.has(p.registry_item_id)) hasReservation = true;
      // The signed link proves this visitor is the buyer, so their
      // purchase ids can go to the page for them to finish or release.
      if (!myItemGifts[p.registry_item_id]) myItemGifts[p.registry_item_id] = toMyItemGift(p);
    }
    if (p.cash_fund_id && p.amount) {
      const funds = (myGifts.funds ??= {});
      funds[p.cash_fund_id] = (funds[p.cash_fund_id] || 0) + Number(p.amount);
    }
  }

  // How many of each item are only reserved so far, not bought, so other
  // guests see "Reserved by a guest" rather than "Gifted". A reservation that
  // ran out stays in the database until the daily job releases it, so until
  // then it's taken off the item's count here, and reserving the item
  // releases it (reserveItem). Its own guest still sees it as theirs, so they
  // can say they bought it.
  const reservedCounts: Record<string, number> = {};
  const expiredCounts: Record<string, number> = {};
  const myPurchaseIds = new Set(Object.values(myItemGifts).map((g) => g.purchaseId));
  const now = Date.now();
  for (const p of (openReservations || []) as PurchaseRow[]) {
    if (!p.registry_item_id || !isOpenReservation(p)) continue;
    const counts = isExpiredReservation(p, now) && !myPurchaseIds.has(p.id) ? expiredCounts : reservedCounts;
    counts[p.registry_item_id] = (counts[p.registry_item_id] || 0) + (p.quantity || 1);
  }
  // An item whose gifts are hidden counts only the revealed ones. One whose
  // reservation ran out is open again, as it is for guests.
  const revealedOn = (id: string) => (revealedOnItems.get(id) ?? []).filter((p) => !isExpiredReservation(p, now));
  const shownItems = allItems.map((i) =>
    hidesItem(i.id)
      ? itemAsRevealed(i, revealedOn(i.id))
      : withStoreBought(
          withElfsterGifts(
            expiredCounts[i.id] ? { ...i, quantity_fulfilled: Math.max(0, i.quantity_fulfilled - expiredCounts[i.id]) } : i,
            elfsterGiven,
          ),
          storeCounts.bought.get(i.id),
        )
  );
  for (const item of allItems) {
    if (!hidesItem(item.id)) continue;
    delete reservedCounts[item.id];
    delete coverCounts[item.id];
    const revealed = revealedOn(item.id);
    if (item.is_parent_purchased) {
      if (revealed.length > 0) coverCounts[item.id] = coveredQuantity(revealed);
      continue;
    }
    const open = revealed.filter((p) => isOpenReservation(p));
    if (open.length > 0) reservedCounts[item.id] = coveredQuantity(open);
  }
  // What the owner sees of the guest's own gifts, which may have been revealed
  // since.
  const myGiftSights = await loadMyGiftSights(
    Object.fromEntries(Object.entries(myItemGifts).map(([itemId, gift]) => [itemId, gift.purchaseId])),
  );
  const giftsRevealed = [...revealedOnItems.values(), ...revealedOnFunds.values()].some((gifts) => gifts.length > 0);

  const savedDesign = listDesign(registry.settings);
  const savedShippingAddress = (registry.settings as RegistrySettings | null)?.shipping_address ?? null;
  const hasShippingAddress = Boolean(savedShippingAddress?.trim());
  const shippingAddress = hasReservation ? savedShippingAddress : null;

  return {
    registry: {
      id: registry.id,
      slug: registry.slug,
      title: registry.title,
      description: registry.description ?? null,
      photo_url: registry.photo_url ?? null,
      event_date: registry.event_date ?? null,
      honoree_names: registry.honoree_names ?? null,
      parent_names: registry.parent_names ?? null,
      registry_type: registryType,
    },
    kindLabel: listKindLabel(registryType, registry.event_type),
    header: headerChoice(registry.settings),
    design: savedDesign ? storeListDesign(savedDesign) : null,
    icon: listIcon(registryType, registry.event_type, headerChoice(registry.settings)?.pattern),
    owner,
    ownerRelation: owner && ownerRelation
      ? { state: ownerRelation.state, isOwner: ownerRelation.isOwner, followsYou: ownerRelation.followsYou }
      : null,
    signedIn: Boolean(viewer),
    viewerManages,
    // Each item can be sent with its own link (src/lib/item-share.ts), except
    // on a private list, whose link opens only for its managers.
    shareable: canShareItems(listVisibility(registry)),
    parentName,
    giftProfileName: giftProfileNameFor(registry, owner?.name),
    selfPurchasedLabel: copy.selfPurchasedLabel,
    coverFlavor: copy.coverItemFlavor(parentName),
    coverAction: copy.coverItemAction,
    giftProfile,
    showBirthday,
    hideReservations,
    hiddenByExchange: hiddenByRegibee(registry.settings) === "exchange",
    hiddenByEvent: hiddenByRegibee(registry.settings) === "event",
    giftVisibility: giftVisibility(registry.settings),
    giftSight: sights.list,
    itemSights: { ...sights.items, ...myGiftSights },
    giftsRevealed: hideStatus && giftsRevealed,
    categories: allCategories,
    items: shownItems,
    cashFunds: allFunds,
    fundsPosition: fundsPosition(registry.settings),
    giftHoldHours: giftHoldHours(registry.settings),
    paymentMethods,
    shippingAddress,
    hasShippingAddress,
    canAskForAddress: !hasShippingAddress && !viewerManages && !registry.is_private,
    linkedStores,
    showStoreRegistries: isBabyRegistry,
    myGifts,
    myItemGifts,
    reservedCounts,
    coverCounts,
    fellowGuests: fellowGuests
      ? {
          claims: fellowGuests.claims,
          reservedClaims: fellowGuests.reservedClaims,
          eventTitle: fellowGuests.eventTitle,
          eventSlug: fellowGuests.eventSlug,
          ownerName:
            fellowGuests.listOwner ?? (registry.honoree_names?.trim() || registry.parent_names?.trim() || null),
        }
      : null,
    // The fellow guests' notice already names the event this guest came from.
    listEvents: fellowGuests ? listEvents.filter((e) => e.id !== fellowGuests.eventId) : listEvents,
    santaFor,
    guestPrefill,
    fromEvent: viewerManages ? null : fromEvent,
    groupGifts: viewerManages ? null : { mine: myGroupGifts, eventTitle: guestEventTitle },
    fulfilledItems: listProgress(shownItems, (i) => coverCounts[i.id] || 0).gifted,
    totalItems: shownItems.length,
  };
}
