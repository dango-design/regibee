import { supabaseAdmin } from "@/lib/supabase-admin";
import { emailFilter, sameEmail } from "@/lib/email-address";
import { getViewer } from "@/lib/viewer";
import { loadGiftThanks } from "@/lib/gift-thanks-server";
import { itemSharePath } from "@/lib/item-share";
import { isRegistry } from "@/lib/occasions";
import {
  isGiftGivenBy,
  sortGivenLists,
  type GiftsGivenData,
  type GivenGift,
  type GivenList,
  type GivenPurchaseRow,
} from "@/lib/gifts-given";

export type { GiftsGivenData };

// Saved → Given (src/lib/gifts-given.ts). Gifts have no account id, so this
// reads with the service-role client and keeps only the rows given with the
// viewer's confirmed email, or group gifts their account started or chipped
// in to while signed in.

interface PurchaseRow extends GivenPurchaseRow {
  event_guest_id: string | null;
  quantity: number;
  amount: number | string | null;
  message: string | null;
  created_at: string;
  registry_item_id: string | null;
  cash_fund_id: string | null;
}

interface GroupGiftRow {
  id: string;
  token: string;
  registry_id: string;
  item_id: string | null;
  purchase_id: string | null;
  created_at: string;
}

interface PledgeRow {
  token: string;
  amount: number | string;
  created_at: string;
  group_gift_id: string;
  user_id: string | null;
  email: string | null;
}

const LIMIT = 500;

/** The signed-in account's gifts, by list. Null for someone signed out. */
export async function loadGiftsGiven(): Promise<GiftsGivenData | null> {
  const viewer = await getViewer();
  if (!viewer) return null;
  const email = viewer.email_confirmed_at && viewer.email ? viewer.email : null;
  const { lists } = await readGiftsGiven({ id: viewer.id, email });
  return { email, lists };
}

/** What a page doesn't get about the gifts given, but the gift history needs. */
export interface GiftsGiven {
  lists: GivenList[];
  /** By list id. */
  owners: Map<string, { ownerId: string; isRegistry: boolean }>;
  /** The gifts that were really given: bought, not only reserved. */
  bought: Set<string>;
  /** The guest a gift was given as, for one from an event's invitation, by gift id. */
  eventGuests: Map<string, string>;
}

/**
 * The gifts this account gave. `email` is its confirmed address, or null. For
 * the server only: it says who owns each list.
 */
export async function readGiftsGiven(viewer: { id: string; email: string | null }): Promise<GiftsGiven> {
  const { email } = viewer;
  if (!email) return { lists: [], owners: new Map(), bought: new Set(), eventGuests: new Map() };
  const filter = emailFilter(email, "as typed");
  const now = Date.now();

  const [purchasesRead, organizedRead, pledgesByAccount, pledgesByEmail] = await Promise.all([
    supabaseAdmin
      .from("purchases")
      .select("id, buyer_email, status, reserved_until, recorded_by, quantity, amount, message, created_at, registry_item_id, cash_fund_id, event_guest_id")
      .filter("buyer_email", ...filter)
      .is("recorded_by", null)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(LIMIT),
    supabaseAdmin
      .from("group_gifts")
      .select("id, token, registry_id, item_id, purchase_id, created_at")
      .eq("organizer_id", viewer.id)
      .limit(LIMIT),
    supabaseAdmin
      .from("group_gift_pledges")
      .select("token, amount, created_at, group_gift_id, user_id, email")
      .eq("user_id", viewer.id)
      .limit(LIMIT),
    supabaseAdmin
      .from("group_gift_pledges")
      .select("token, amount, created_at, group_gift_id, user_id, email")
      .filter("email", ...filter)
      .limit(LIMIT),
  ]);
  for (const read of [purchasesRead, organizedRead, pledgesByAccount, pledgesByEmail]) {
    if (read.error) throw read.error;
  }

  // The filter can match a little more than the email (emailFilter).
  const purchases = ((purchasesRead.data ?? []) as PurchaseRow[]).filter((row) => isGiftGivenBy(row, email, now));
  const organized = (organizedRead.data ?? []) as GroupGiftRow[];
  const pledges = new Map<string, PledgeRow>();
  for (const pledge of [...(pledgesByAccount.data ?? []), ...(pledgesByEmail.data ?? [])] as PledgeRow[]) {
    if (pledge.user_id !== viewer.id && !sameEmail(pledge.email, email)) continue;
    if (!pledges.has(pledge.group_gift_id)) pledges.set(pledge.group_gift_id, pledge);
  }

  // The group gifts the viewer chipped in to, besides the ones they started.
  const organizedIds = new Set(organized.map((g) => g.id));
  const pledgedIds = [...pledges.keys()].filter((id) => !organizedIds.has(id));
  const pledgedRead = pledgedIds.length
    ? await supabaseAdmin.from("group_gifts").select("id, token, registry_id, item_id, purchase_id, created_at").in("id", pledgedIds)
    : { data: [], error: null };
  if (pledgedRead.error) throw pledgedRead.error;
  const groupGifts = [...organized, ...((pledgedRead.data ?? []) as GroupGiftRow[])];

  // A group gift holds its item with a reservation in the organizer's name.
  // It shows once, as the group gift, and only while that reservation is live.
  const groupPurchaseIds = groupGifts.map((g) => g.purchase_id).filter((id): id is string => Boolean(id));
  const groupPurchasesRead = groupPurchaseIds.length
    ? await supabaseAdmin.from("purchases").select("id, status, reserved_until").in("id", groupPurchaseIds)
    : { data: [], error: null };
  if (groupPurchasesRead.error) throw groupPurchasesRead.error;
  const liveGroupPurchases = new Set(
    ((groupPurchasesRead.data ?? []) as { id: string; status: string; reserved_until: string | null }[])
      .filter((p) => p.status !== "cancelled" && !(p.status === "reserved" && p.reserved_until && Date.parse(p.reserved_until) <= now))
      .map((p) => p.id),
  );
  const boughtGroupPurchases = new Set(
    ((groupPurchasesRead.data ?? []) as { id: string; status: string }[]).filter((p) => p.status === "purchased").map((p) => p.id),
  );
  const groupPurchaseSet = new Set(groupPurchaseIds);
  const ownPurchases = purchases.filter((p) => !groupPurchaseSet.has(p.id));
  const liveGroupGifts = groupGifts.filter((g) => g.purchase_id && liveGroupPurchases.has(g.purchase_id) && g.item_id);

  const itemIds = [
    ...new Set([
      ...ownPurchases.map((p) => p.registry_item_id),
      ...liveGroupGifts.map((g) => g.item_id),
    ].filter((id): id is string => Boolean(id))),
  ];
  const fundIds = [...new Set(ownPurchases.map((p) => p.cash_fund_id).filter((id): id is string => Boolean(id)))];

  const [itemsRead, fundsRead, thanks] = await Promise.all([
    itemIds.length
      ? supabaseAdmin.from("registry_items").select("id, title, image_url, registry_id, is_parent_purchased").in("id", itemIds)
      : Promise.resolve({ data: [], error: null }),
    fundIds.length
      ? supabaseAdmin.from("cash_funds").select("id, title, registry_id").in("id", fundIds)
      : Promise.resolve({ data: [], error: null }),
    loadGiftThanks([...ownPurchases.map((p) => p.id), ...liveGroupGifts.map((g) => g.purchase_id!)], viewer.id),
  ]);
  if (itemsRead.error) throw itemsRead.error;
  if (fundsRead.error) throw fundsRead.error;
  type ItemRow = { id: string; title: string; image_url: string | null; registry_id: string; is_parent_purchased: boolean | null };
  type FundRow = { id: string; title: string; registry_id: string };
  const items = new Map(((itemsRead.data ?? []) as ItemRow[]).map((i) => [i.id, i]));
  const funds = new Map(((fundsRead.data ?? []) as FundRow[]).map((f) => [f.id, f]));

  // Each gift goes under its item's home list, or its fund's list. A group
  // gift goes under the list it was started on.
  const entries: { registryId: string; itemId?: string; gift: GivenGift }[] = [];
  for (const p of ownPurchases) {
    const reservedUntil = p.status === "reserved" && p.reserved_until ? p.reserved_until : null;
    const item = p.registry_item_id ? items.get(p.registry_item_id) : undefined;
    if (item) {
      entries.push({
        registryId: item.registry_id,
        itemId: item.id,
        gift: {
          id: p.id,
          kind: "item",
          title: item.title,
          imageUrl: item.image_url,
          quantity: p.quantity,
          amount: null,
          reservedUntil,
          covered: Boolean(item.is_parent_purchased),
          groupRole: null,
          href: null,
          createdAt: p.created_at,
          message: p.message,
          thanks: thanks.get(p.id) ?? null,
        },
      });
      continue;
    }
    const fund = p.cash_fund_id ? funds.get(p.cash_fund_id) : undefined;
    if (fund) {
      entries.push({
        registryId: fund.registry_id,
        gift: {
          id: p.id,
          kind: "fund",
          title: fund.title,
          imageUrl: null,
          quantity: 1,
          amount: p.amount == null ? null : Number(p.amount),
          reservedUntil: null,
          covered: false,
          groupRole: null,
          href: null,
          createdAt: p.created_at,
          message: p.message,
          thanks: thanks.get(p.id) ?? null,
        },
      });
    }
  }
  for (const g of liveGroupGifts) {
    const item = items.get(g.item_id!);
    if (!item) continue;
    const organizer = organizedIds.has(g.id);
    const pledge = pledges.get(g.id);
    // The organizer's link opens their page for it. A chip-in's link names
    // their pledge, as the link in their email does.
    const href = organizer || !pledge ? `/group-gift/${g.token}` : `/group-gift/${g.token}?p=${encodeURIComponent(pledge.token)}`;
    entries.push({
      registryId: g.registry_id,
      gift: {
        id: g.id,
        kind: "group",
        title: item.title,
        imageUrl: item.image_url,
        quantity: 1,
        amount: organizer || !pledge ? null : Number(pledge.amount),
        reservedUntil: null,
        covered: false,
        groupRole: organizer ? "organizer" : "pledger",
        href,
        createdAt: organizer ? g.created_at : (pledge?.created_at ?? g.created_at),
        thanks: thanks.get(g.purchase_id!) ?? null,
      },
    });
  }

  const registryIds = [...new Set(entries.map((e) => e.registryId))];
  const registriesRead = registryIds.length
    ? await supabaseAdmin.from("registries").select("id, title, slug, is_private, owner_id, registry_type, event_type").in("id", registryIds)
    : { data: [], error: null };
  if (registriesRead.error) throw registriesRead.error;
  type RegistryRow = {
    id: string;
    title: string;
    slug: string;
    is_private: boolean | null;
    owner_id: string;
    registry_type: string | null;
    event_type: string | null;
  };
  const registries = new Map(((registriesRead.data ?? []) as RegistryRow[]).map((r) => [r.id, r]));

  const lists = new Map<string, GivenList>();
  for (const { registryId, itemId, gift } of entries) {
    const registry = registries.get(registryId);
    if (!registry) continue;
    let list = lists.get(registryId);
    if (!list) {
      // A private list opens only for its managers, so it gets no link.
      list = { id: registry.id, title: registry.title, href: registry.is_private ? null : `/r/${registry.slug}`, gifts: [] };
      lists.set(registryId, list);
    }
    // A gift opens its item on the list (src/lib/item-share.ts), or the list.
    if (!gift.href && list.href) gift.href = itemId ? itemSharePath(registry.slug, itemId) : list.href;
    list.gifts.push(gift);
  }

  return {
    lists: sortGivenLists([...lists.values()]),
    owners: new Map(
      [...registries.values()].map((r) => [r.id, { ownerId: r.owner_id, isRegistry: isRegistry(r.registry_type, r.event_type) }]),
    ),
    bought: new Set([
      ...ownPurchases.filter((p) => p.status === "purchased").map((p) => p.id),
      ...liveGroupGifts.filter((g) => boughtGroupPurchases.has(g.purchase_id!)).map((g) => g.id),
    ]),
    eventGuests: new Map(ownPurchases.flatMap((p) => (p.event_guest_id ? [[p.id, p.event_guest_id] as const] : []))),
  };
}
