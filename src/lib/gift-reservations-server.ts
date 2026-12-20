// Server-only: emails about a guest's gift, and the hourly job that reminds
// guests about open reservations and releases the ones that ran out. Every
// query here is filtered by a purchase id or item id, or by reservation status
// for the hourly job. See src/lib/gifts.ts for how reservations work.

import { supabaseAdmin } from "@/lib/supabase-admin";
import { buildBuyerRegistryUrl } from "@/lib/buyer-link";
import { giftHoldHours, giftLinkUrl, isOpenReservation, reminderDue } from "@/lib/gifts";
import { loadGiftSight } from "@/lib/gift-sight-server";
import { listsForItems } from "@/lib/list-items";
import { isUuid } from "@/lib/extension";
import { honoreeDisplayName } from "@/lib/registry-copy";
import { classifyStoreLink, parseRetailerRegistries, registryStoreFor } from "@/lib/retailers";
import { welcomeBoxUnlockedBy } from "@/lib/store-perks-server";
import { takenAllowance, visitorEmailAllowance, type EmailAllowance } from "@/lib/email-budget";
import {
  confirmItemCovered,
  confirmItemGiven,
  confirmItemReserved,
  getRegistryInfoForBuyer,
  notifyItemCovered,
  notifyItemGiven,
  notifyItemReservationEnded,
  notifyItemReservationCancelled,
  remindItemReservation,
  sendGiftRemovedEmail,
} from "@/lib/email";

const HOUR_MS = 60 * 60 * 1000;

/**
 * The longest a reminder goes out before a reservation ends (reminderLeadMs
 * in src/lib/gifts.ts). The job only looks at reservations ending this soon.
 */
const LONGEST_REMINDER_LEAD_MS = 24 * HOUR_MS;

/**
 * The list a gift on this item counts as given through, for the guest's
 * address, links and emails. An item can be on several of its owner's lists.
 * It's the one the guest was on (`listId`), when the item is on it and guests
 * can open it. Otherwise it's the item's home list, or if that's private, the
 * next list guests can open, so a private list's name and link stay private.
 * Null when the item is gone.
 */
export async function giftListId(itemId: string, listId?: string | null): Promise<string | null> {
  const lists = (await listsForItems([itemId])).get(itemId) ?? [];
  if (lists.length < 2) return lists[0] ?? null;
  const { data, error } = await supabaseAdmin.from("registries").select("id, is_private").in("id", lists);
  if (error) throw error;
  const open = new Set((data ?? []).filter((list) => !list.is_private).map((list) => list.id as string));
  if (listId && open.has(listId)) return listId;
  return lists.find((id) => open.has(id)) ?? lists[0];
}

/**
 * Keeps the list a guest gave a gift through, for the emails that go out
 * later (giftListId). A failure only means those name the item's home list.
 */
export async function recordGiftList(purchaseId: string, listId: string): Promise<void> {
  const { error } = await supabaseAdmin.from("purchases").update({ given_on_list: listId }).eq("id", purchaseId);
  if (error) console.error("[gifts] Failed to record the list a gift was given through:", error);
}

/**
 * How many hours a new reservation on this item holds it: the choice of the
 * list the guest reserved it from, when the item is on that list, and
 * otherwise of the item's home list. An item can sit on several of the
 * owner's lists, and each can pick its own hold.
 */
export async function giftHoldHoursFor(itemId: string, listId?: string | null): Promise<number> {
  const { data: item } = await supabaseAdmin.from("registry_items").select("registry_id").eq("id", itemId).maybeSingle();
  let registryId = (item?.registry_id as string | undefined) ?? null;
  if (listId && isUuid(listId) && listId !== registryId) {
    const { data: placement } = await supabaseAdmin
      .from("registry_item_placements")
      .select("registry_id")
      .eq("item_id", itemId)
      .eq("registry_id", listId)
      .maybeSingle();
    if (placement) registryId = listId;
  }
  if (!registryId) return giftHoldHours(null);
  const { data: registry } = await supabaseAdmin.from("registries").select("settings").eq("id", registryId).maybeSingle();
  return giftHoldHours(registry?.settings);
}

function siteUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
}

/** An item photo's full URL, since mail apps can't load "/hero/x.svg". Null when there's none. */
export function absoluteUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  return url.startsWith("/") ? `${siteUrl()}${url}` : null;
}

/** "Amazon" for a known store, else the link's host, like "etsy.com". */
function storeNameFor(url: string | null): string | undefined {
  if (!url) return undefined;
  const known = classifyStoreLink(url)?.store.name;
  if (known) return known;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return undefined;
  }
}

async function loadGift(purchaseId: string) {
  const { data: purchase } = await supabaseAdmin
    .from("purchases")
    .select(
      "id, registry_item_id, buyer_name, buyer_email, quantity, message, status, reserved_until, reminders_sent, hide_giver, created_at, given_on_list, event_guest_id"
    )
    .eq("id", purchaseId)
    .single();
  if (!purchase?.registry_item_id) return null;

  // A Secret Santa's row says "Secret Santa" with no email, so the list's
  // owners can't read who it was. Their real name and email are kept apart,
  // and every email this file sends to the giver needs them.
  if (purchase.hide_giver) {
    const { data: secret } = await supabaseAdmin
      .from("secret_givers")
      .select("buyer_name, buyer_email")
      .eq("purchase_id", purchaseId)
      .maybeSingle();
    if (secret) {
      purchase.buyer_name = secret.buyer_name;
      purchase.buyer_email = secret.buyer_email;
    }
  }

  const { data: item } = await supabaseAdmin
    .from("registry_items")
    .select("id, title, external_url, registry_id, price, image_url")
    .eq("id", purchase.registry_item_id)
    .single();
  if (!item) return null;

  // Every email to the guest names the list they were on.
  const listId = (await giftListId(item.id as string, purchase.given_on_list as string | null)) ?? (item.registry_id as string);
  const [registry, { data: settingsRow }] = await Promise.all([
    getRegistryInfoForBuyer({ listId }),
    supabaseAdmin.from("registries").select("owner_id, registry_type, settings").eq("id", listId).single(),
  ]);
  if (!registry) return null;

  // An item on the owners' own store registry: the store has their address,
  // so the emails leave it out and point to the store. Baby registries only,
  // as on the registry page.
  const registryStoreName =
    settingsRow?.registry_type === "baby"
      ? registryStoreFor(
          item.external_url,
          parseRetailerRegistries(settingsRow.settings).map((r) => r.store)
        )?.name
      : undefined;

  const links = {
    confirmUrl: giftLinkUrl({ siteUrl: siteUrl(), slug: registry.slug, purchaseId, step: "confirm" }),
    releaseUrl: giftLinkUrl({ siteUrl: siteUrl(), slug: registry.slug, purchaseId, step: "release" }),
    registryUrl: purchase.buyer_email
      ? buildBuyerRegistryUrl({ siteUrl: siteUrl(), slug: registry.slug, buyerEmail: purchase.buyer_email })
      : `${siteUrl()}/r/${registry.slug}`,
  };
  return {
    purchase,
    item,
    // For the item card in the emails. Mail apps need a full URL.
    itemImageUrl: absoluteUrl(item.image_url as string | null),
    itemPrice: item.price != null ? Number(item.price) : null,
    registry,
    links,
    registryStoreName,
    storeName: registryStoreName || storeNameFor(item.external_url),
    // Emails a visitor sets off here count against the item's home list,
    // whose owner's level sets the limit.
    visitorAllowance: visitorEmailAllowance(
      { pageId: item.registry_id as string, ownerId: (settingsRow?.owner_id as string | undefined) ?? null },
      "gift",
    ),
  };
}

/**
 * Takes the guest's own confirmation from the list's visitor email limit
 * before the action answers, so the dialog can say when none is coming.
 * `allow` goes to the sender below. Call it after recordEventGuestOnGift,
 * which keeps a Secret Santa's email apart.
 */
export async function takeGiftConfirmation(purchaseId: string): Promise<{ allow: EmailAllowance; skipped: boolean }> {
  try {
    const { data: purchase } = await supabaseAdmin
      .from("purchases")
      .select("buyer_email, hide_giver, registry_item_id")
      .eq("id", purchaseId)
      .single();
    const [{ data: secret }, { data: item }] = await Promise.all([
      purchase?.hide_giver
        ? supabaseAdmin.from("secret_givers").select("buyer_email").eq("purchase_id", purchaseId).maybeSingle()
        : Promise.resolve({ data: null }),
      supabaseAdmin.from("registry_items").select("registry_id").eq("id", purchase?.registry_item_id).single(),
    ]);
    const email = (secret?.buyer_email ?? purchase?.buyer_email) as string | null | undefined;
    if (!email || !item) return { allow: takenAllowance(false), skipped: false };
    const { data: list } = await supabaseAdmin.from("registries").select("owner_id").eq("id", item.registry_id).single();
    const allow = visitorEmailAllowance({ pageId: item.registry_id as string, ownerId: list?.owner_id ?? null }, "gift");
    const granted = (await allow(1, email)) > 0;
    return { allow: takenAllowance(granted), skipped: !granted };
  } catch (err) {
    console.error("[gifts] Failed to check the limit for a guest's email:", err);
    return { allow: takenAllowance(false), skipped: true };
  }
}

/** Sent right after a guest reserves an item. `confirmation` is from takeGiftConfirmation. */
export async function sendReservationEmail(purchaseId: string, confirmation: EmailAllowance) {
  const gift = await loadGift(purchaseId);
  if (!gift?.purchase.buyer_email) return;
  const { purchase, item, registry, links } = gift;

  await confirmItemReserved({
    allow: confirmation,
    buyerEmail: purchase.buyer_email,
    buyerName: purchase.buyer_name,
    itemTitle: item.title,
    quantity: purchase.quantity,
    parentName: registry.parentName,
    registryTitle: registry.registryTitle,
    // How long this one was held for, which the list chose when it was made.
    holdHours: purchase.reserved_until
      ? Math.max(1, Math.round((Date.parse(purchase.reserved_until) - Date.parse(purchase.created_at)) / HOUR_MS))
      : giftHoldHours(null),
    shippingAddress: gift.registryStoreName ? undefined : registry.shippingAddress,
    registryStoreName: gift.registryStoreName,
    shopUrl: item.external_url || undefined,
    storeName: gift.storeName,
    itemImageUrl: gift.itemImageUrl,
    itemPrice: gift.itemPrice,
    confirmUrl: links.confirmUrl,
    releaseUrl: links.releaseUrl,
  });
}

/** What the owner sees of a gift on an item, whichever of their lists it's on. */
async function sightOf({ purchase, item }: GiftForEmail) {
  return loadGiftSight({
    listIds: (await listsForItems([item.id as string])).get(item.id as string) ?? [item.registry_id as string],
    eventGuestId: purchase.event_guest_id as string | null,
    secret: !!purchase.hide_giver,
    given: { purchaseId: purchase.id as string, itemId: item.id as string },
  });
}

/**
 * Sent once a guest says they bought the item: to the owners, and to the
 * guest. For a Secret Santa's gift, the owners' email says "Secret Santa"
 * instead of the giver's name. The guest's own email is unchanged.
 *
 * `by` is who said so. A visitor's count against the list's visitor email
 * limit. A group gift's organizer is signed in and emails nobody they typed
 * in, so theirs don't. A visitor's own email comes with `confirmation`, from
 * takeGiftConfirmation.
 */
export async function sendGiftConfirmedEmails(
  purchaseId: string,
  ...[by, confirmation]: [by: "organizer", confirmation?: undefined] | [by: "visitor", confirmation: EmailAllowance]
) {
  const gift = await loadGift(purchaseId);
  if (!gift) return;
  const { purchase, item, registry, links } = gift;
  const allow = by === "visitor" ? gift.visitorAllowance : undefined;

  // A first gift from a store registry can unlock that store's welcome box.
  const welcomeBox = await welcomeBoxUnlockedBy(item.id).catch((err) => {
    console.error("[perks] Failed to check welcome box:", err);
    return null;
  });

  const sight = purchase.buyer_email ? await sightOf(gift) : null;

  await Promise.all([
    notifyItemGiven({
      allow,
      itemId: item.id,
      purchaseId,
      itemTitle: item.title,
      buyerName: purchase.buyer_name,
      hideGiver: !!purchase.hide_giver,
      quantity: purchase.quantity,
      itemImageUrl: gift.itemImageUrl,
      itemPrice: gift.itemPrice,
      message: purchase.message,
      welcomeBox,
    }),
    purchase.buyer_email
      ? confirmItemGiven({
          allow: confirmation,
          buyerEmail: purchase.buyer_email,
          buyerName: purchase.buyer_name,
          itemTitle: item.title,
          quantity: purchase.quantity,
          parentName: registry.parentName,
          sight,
          registryTitle: registry.registryTitle,
          itemImageUrl: gift.itemImageUrl,
          registryUrl: links.registryUrl,
          undoUrl: links.releaseUrl,
        })
      : Promise.resolve(),
  ]);
}

/**
 * Tells a guest their reservation ran out and the item went back on the list.
 * Counts against the list's visitor email limit, like the reminder, since a
 * visitor typed the address. Otherwise reservations saved after the limit
 * would still email every address on them.
 */
async function sendReservationEndedEmail(purchaseId: string) {
  const gift = await loadGift(purchaseId);
  if (!gift?.purchase.buyer_email) return;
  await notifyItemReservationEnded({
    allow: gift.visitorAllowance,
    buyerEmail: gift.purchase.buyer_email,
    buyerName: gift.purchase.buyer_name,
    itemTitle: gift.item.title,
    registryTitle: gift.registry.registryTitle,
    registryUrl: `${siteUrl()}/r/${gift.registry.slug}`,
  });
}

/**
 * A guest's open reservation, read before a manager cancels it, for the email
 * that tells them. Null for a gift already bought, a gift fund's gift, a group
 * gift's reservation (its own page and emails cover it), or a guest with no
 * email address.
 */
export async function reservationToCancel(purchaseId: string): Promise<GiftForEmail | null> {
  try {
    const { data: row } = await supabaseAdmin
      .from("purchases")
      .select("id, status, reserved_until")
      .eq("id", purchaseId)
      .maybeSingle();
    if (!row || !isOpenReservation(row)) return null;
    const { data: groupGift } = await supabaseAdmin
      .from("group_gifts")
      .select("id")
      .eq("purchase_id", purchaseId)
      .maybeSingle();
    if (groupGift) return null;
    const gift = await loadGift(purchaseId);
    return gift?.purchase.buyer_email ? gift : null;
  } catch (err) {
    console.error("[gifts] Failed to read a reservation before cancelling it:", err);
    return null;
  }
}

type GiftForEmail = NonNullable<Awaited<ReturnType<typeof loadGift>>>;

/**
 * Tells a guest a manager cancelled their reservation. The email goes only to
 * the guest, so it tells an owner who hides what's been reserved nothing.
 * Counts against the list's visitor email limit, like the other reservation
 * emails, since a visitor typed the address.
 */
export async function sendReservationCancelledEmail(gift: GiftForEmail) {
  await notifyItemReservationCancelled({
    allow: gift.visitorAllowance,
    buyerEmail: gift.purchase.buyer_email!,
    buyerName: gift.purchase.buyer_name,
    itemTitle: gift.item.title,
    parentName: gift.registry.parentName,
    registryTitle: gift.registry.registryTitle,
    registryUrl: `${siteUrl()}/r/${gift.registry.slug}`,
  });
}

/**
 * Sent when a guest sends the owners money for an item they bought
 * themselves: to the owners, and to the guest with a link to undo it. For a
 * Secret Santa's gift, the owners' email says "Secret Santa" instead of the
 * giver's name. Counts against the list's visitor email limit;
 * `confirmation` is the guest's own, from takeGiftConfirmation.
 */
export async function sendCoverGiftEmails(purchaseId: string, confirmation: EmailAllowance) {
  const gift = await loadGift(purchaseId);
  if (!gift) return;
  const { purchase, item, registry, links } = gift;
  const amount = item.price != null ? Number(item.price) * purchase.quantity : null;

  const sight = purchase.buyer_email ? await sightOf(gift) : null;

  await Promise.all([
    notifyItemCovered({
      allow: gift.visitorAllowance,
      itemId: item.id,
      purchaseId,
      itemTitle: item.title,
      buyerName: purchase.buyer_name,
      hideGiver: !!purchase.hide_giver,
      quantity: purchase.quantity,
      amount,
      itemImageUrl: gift.itemImageUrl,
      message: purchase.message,
    }),
    purchase.buyer_email
      ? confirmItemCovered({
          allow: confirmation,
          buyerEmail: purchase.buyer_email,
          buyerName: purchase.buyer_name,
          itemTitle: item.title,
          quantity: purchase.quantity,
          amount,
          parentName: registry.parentName,
          sight,
          registryTitle: registry.registryTitle,
          itemImageUrl: gift.itemImageUrl,
          registryUrl: links.registryUrl,
          undoUrl: links.releaseUrl,
        })
      : Promise.resolve(),
  ]);
}

/**
 * Releases reservations on one item whose time ran out, so another guest can
 * reserve it without waiting for the hourly job. Returns the released purchase
 * ids, whose guests still need the "ended" email.
 */
export async function releaseExpiredOnItem(itemId: string): Promise<string[]> {
  const { data: expired } = await supabaseAdmin
    .from("purchases")
    .select("id")
    .eq("registry_item_id", itemId)
    .eq("status", "reserved")
    .not("reserved_until", "is", null)
    .lte("reserved_until", new Date().toISOString());

  const released: string[] = [];
  for (const row of expired ?? []) {
    const { data: changed, error } = await supabaseAdmin.rpc("release_registry_gift", {
      p_purchase_id: row.id,
    });
    if (error) console.error("[gifts] Failed to release an expired reservation:", error);
    else if (changed) released.push(row.id);
  }
  return released;
}

/** Emails the guests whose reservations releaseExpiredOnItem released. */
export async function sendReservationEndedEmails(purchaseIds: string[]) {
  for (const id of purchaseIds) await sendReservationEndedEmail(id);
}

/**
 * Run every hour by /api/cron/gift-holds, and once a day by
 * /api/cron/gift-reservations in case the hourly job isn't set up. Releases
 * reservations that ran out and emails their guests, then sends a reminder
 * for the ones ending soon. Running twice at once is safe: a release or a
 * reminder is claimed before its email goes.
 */
export async function processGiftReservations(now = new Date()) {
  let released = 0;
  let reminded = 0;

  const { data: releasedIds, error: releaseError } = await supabaseAdmin.rpc(
    "release_expired_registry_gifts"
  );
  if (releaseError) throw releaseError;

  for (const purchaseId of (releasedIds ?? []) as string[]) {
    released++;
    await sendReservationEndedEmail(purchaseId);
  }

  const { data: open, error: openError } = await supabaseAdmin
    .from("purchases")
    .select("id, reserved_until, reminders_sent, created_at")
    .eq("status", "reserved")
    .not("reserved_until", "is", null)
    .not("registry_item_id", "is", null)
    .eq("reminders_sent", 0)
    .gt("reserved_until", now.toISOString())
    .lte("reserved_until", new Date(now.getTime() + LONGEST_REMINDER_LEAD_MS).toISOString());
  if (openError) throw openError;

  for (const row of open ?? []) {
    const hoursLeft = reminderDue(
      {
        reservedAt: row.created_at as string,
        reservedUntil: row.reserved_until as string,
        remindersSent: row.reminders_sent ?? 0,
      },
      now,
    );
    if (hoursLeft === null) continue;

    // Claim the reminder before sending, so two runs can't both send it.
    const { data: claimed } = await supabaseAdmin
      .from("purchases")
      .update({ reminders_sent: 1 })
      .eq("id", row.id)
      .eq("status", "reserved")
      .eq("reminders_sent", 0)
      .select("id");
    if (!claimed || claimed.length === 0) continue;

    const gift = await loadGift(row.id);
    if (!gift?.purchase.buyer_email) continue;
    await remindItemReservation({
      allow: gift.visitorAllowance,
      buyerEmail: gift.purchase.buyer_email,
      buyerName: gift.purchase.buyer_name,
      itemTitle: gift.item.title,
      parentName: gift.registry.parentName,
      registryTitle: gift.registry.registryTitle,
      hoursLeft,
      shippingAddress: gift.registryStoreName ? undefined : gift.registry.shippingAddress,
      registryStoreName: gift.registryStoreName,
      shopUrl: gift.item.external_url || undefined,
      storeName: gift.storeName,
      itemImageUrl: gift.itemImageUrl,
      itemPrice: gift.itemPrice,
      confirmUrl: gift.links.confirmUrl,
      releaseUrl: gift.links.releaseUrl,
    });
    reminded++;
  }

  return { released, reminded };
}

/** A guest's gift on an item that's about to be deleted, read before the delete takes it. */
export interface GiftOnDeletedItem {
  buyerName: string;
  buyerEmail: string;
  bought: boolean;
  itemTitle: string;
  parentName: string;
  registryTitle: string;
  /** The list's link, or null for a private list. */
  listUrl: string | null;
}

/**
 * The open gifts with an email address on these items: reservations and
 * gifts guests said they bought. Call it before deleting the items, since a
 * database trigger deletes their gifts with them. A gift a manager recorded
 * themselves is left out: its giver never gave Regibee their address.
 */
export async function giftsOnItems(itemIds: string[]): Promise<GiftOnDeletedItem[]> {
  if (itemIds.length === 0) return [];
  const { data: purchases } = await supabaseAdmin
    .from("purchases")
    .select("id, registry_item_id, buyer_name, buyer_email, status, hide_giver")
    .in("registry_item_id", itemIds)
    .in("status", ["reserved", "purchased"])
    .is("recorded_by", null);
  if (!purchases || purchases.length === 0) return [];

  // A hidden giver's real name and address are kept apart (secret_givers).
  const hidden = purchases.filter((p) => p.hide_giver).map((p) => p.id);
  const secrets = new Map<string, { buyer_name: string; buyer_email: string | null }>();
  if (hidden.length > 0) {
    const { data } = await supabaseAdmin.from("secret_givers").select("purchase_id, buyer_name, buyer_email").in("purchase_id", hidden);
    for (const row of data ?? []) secrets.set(row.purchase_id as string, row as { buyer_name: string; buyer_email: string | null });
  }

  const { data: items } = await supabaseAdmin
    .from("registry_items")
    .select("id, title, registry_id")
    .in("id", [...new Set(purchases.map((p) => p.registry_item_id as string))]);
  const itemById = new Map((items ?? []).map((i) => [i.id as string, i]));
  const registryIds = [...new Set((items ?? []).map((i) => i.registry_id as string))];
  const { data: registries } = await supabaseAdmin
    .from("registries")
    .select("id, title, slug, is_private, honoree_names, parent_names")
    .in("id", registryIds);
  const registryById = new Map((registries ?? []).map((r) => [r.id as string, r]));

  const gifts: GiftOnDeletedItem[] = [];
  for (const p of purchases) {
    const secret = secrets.get(p.id as string);
    const email = (secret?.buyer_email ?? p.buyer_email) as string | null;
    const item = itemById.get(p.registry_item_id as string);
    const registry = item ? registryById.get(item.registry_id as string) : undefined;
    if (!email || !item || !registry) continue;
    gifts.push({
      buyerName: (secret?.buyer_name ?? p.buyer_name) as string,
      buyerEmail: email,
      bought: p.status === "purchased",
      itemTitle: item.title as string,
      parentName: honoreeDisplayName({
        honoree_names: registry.honoree_names as string | null,
        parent_names: registry.parent_names as string | null,
      }),
      registryTitle: registry.title as string,
      listUrl: registry.is_private ? null : `${siteUrl()}/r/${registry.slug}`,
    });
  }
  return gifts;
}

/**
 * Tells each guest their gift went with a deleted item. `listGone` leaves the
 * link out, for when the whole list was deleted.
 */
export async function sendGiftRemovedEmails(gifts: GiftOnDeletedItem[], { listGone = false } = {}) {
  for (const gift of gifts) {
    await sendGiftRemovedEmail({ ...gift, listUrl: listGone ? null : gift.listUrl });
  }
}
