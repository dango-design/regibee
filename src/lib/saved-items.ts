import { supabaseAdmin } from "@/lib/supabase-admin";
import { loadStoreCounts } from "@/lib/store-purchases-server";
import { itemsHiddenFromOwner, loadItemsForLists } from "@/lib/list-items";
import { hidesGiftStatus, isOwnWishlist, itemAsRevealed, readReservationPrivacy, takenQuantity } from "@/lib/gifts";
import { revealedGiftsOnItems } from "@/lib/events-server";
import { listLook } from "@/lib/list-look";
import { orderSavedLists } from "@/lib/list-order";
import { listKindLabel } from "@/lib/occasions";
import type { PersonalEventType, RegistryType } from "@/lib/types";
import type { SavedItem, SavedItemsData, SavedList } from "@/lib/saved-items-types";

export type * from "@/lib/saved-items-types";

// The Saved tab: every item on every list someone owns, once each, with the
// lists it's on. Reads with the service-role client, so only call it from
// server code with the id of the signed-in account.

interface ListRow {
  id: string;
  title: string;
  registry_type: RegistryType | null;
  event_type: PersonalEventType | null;
  honoree_names: string | null;
  settings: unknown;
  photo_url: string | null;
  created_at: string;
}

interface ItemRow {
  id: string;
  registry_id: string;
  category_id: string | null;
  sort_order: number;
  created_at: string;
  title: string;
  image_url: string | null;
  external_url: string | null;
  price: number | null;
  quantity_needed: number;
  quantity_fulfilled: number;
  is_parent_purchased: boolean;
  gift_art: string | null;
}

const ITEM_COLUMNS =
  "id, registry_id, category_id, sort_order, created_at, title, image_url, external_url, price, quantity_needed, quantity_fulfilled, is_parent_purchased, gift_art";

function toSavedList(row: ListRow, categories: { id: string; name: string }[]): SavedList {
  const registryType = row.registry_type ?? "baby";
  const forChild = readReservationPrivacy(row.settings).for_child ? row.honoree_names?.trim() || null : null;
  return {
    id: row.id,
    title: row.title,
    registryType,
    eventType: row.event_type ?? null,
    kindLabel: listKindLabel(registryType, row.event_type ?? null),
    forChild,
    isOwnWishlist: isOwnWishlist(row),
    hidesReservations: hidesGiftStatus(row.settings),
    categories,
    look: listLook(row),
  };
}

/**
 * The order of the person's lists on their Gift lists tab, and whether they
 * closed the "Start your wishlist" prompt (dismissWishlistPrompt). A failed
 * read shows the prompt, with the lists newest first.
 */
async function savedPreferences(userId: string): Promise<{ wishlistPromptClosed: boolean; listOrder: string[] | null }> {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("wishlist_prompt_dismissed_at, list_order")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    console.error("[saved] Failed to read the wishlist prompt setting and list order:", error);
    return { wishlistPromptClosed: false, listOrder: null };
  }
  return {
    wishlistPromptClosed: Boolean(data?.wishlist_prompt_dismissed_at),
    listOrder: (data?.list_order as string[] | null | undefined) ?? null,
  };
}

export async function loadSavedItems(userId: string): Promise<SavedItemsData> {
  const [{ data: registries, error }, { wishlistPromptClosed, listOrder }] = await Promise.all([
    supabaseAdmin
      .from("registries")
      .select("id, title, registry_type, event_type, honoree_names, settings, photo_url, created_at")
      .eq("owner_id", userId)
      .order("created_at", { ascending: false }),
    savedPreferences(userId),
  ]);
  if (error) throw error;

  // Your own wishlists first, each part in your order from the Gift lists tab.
  const rows = orderSavedLists((registries ?? []) as ListRow[], listOrder, isOwnWishlist);
  if (rows.length === 0) return { lists: [], items: [], wishlistPromptClosed };

  const ids = rows.map((r) => r.id);
  const [itemsByList, { data: categories }] = await Promise.all([
    loadItemsForLists<ItemRow>(ids, ITEM_COLUMNS),
    supabaseAdmin.from("categories").select("id, name, registry_id").in("registry_id", ids).order("sort_order"),
  ]);

  const lists = rows.map((row) =>
    toSavedList(
      row,
      (categories ?? [])
        .filter((c) => c.registry_id === row.id)
        .map((c) => ({ id: c.id as string, name: c.name as string })),
    ),
  );

  // Gifts belong to the item, so an item on a list that hides what's been
  // reserved looks still wanted, however many lists it's on, until its gifts
  // are revealed to the owner.
  const allItems = [...itemsByList.values()].flat();
  const hidden = await itemsHiddenFromOwner([...new Set(allItems.map((item) => item.id))], userId, "status");
  const maybeGifted = allItems.filter(
    (item) => hidden.has(item.id) && !item.is_parent_purchased && item.quantity_fulfilled > 0,
  );
  const [revealed, storeCounts] = await Promise.all([
    revealedGiftsOnItems(maybeGifted.map((item) => item.id), userId),
    // What was bought from the owner's Amazon registry, for the items that don't hide it.
    loadStoreCounts(allItems.map((item) => item.id)),
  ]);

  const items = new Map<string, SavedItem>();
  for (const list of lists) {
    for (const row of itemsByList.get(list.id) ?? []) {
      const existing = items.get(row.id);
      if (existing) {
        if (existing.listIds.includes(list.id)) continue;
        if (row.home_registry_id === list.id) existing.listIds.unshift(list.id);
        else existing.listIds.push(list.id);
        continue;
      }
      const item = hidden.has(row.id) ? itemAsRevealed(row, revealed.get(row.id) ?? []) : { ...row, store_bought: storeCounts.bought.get(row.id) };
      items.set(row.id, {
        id: row.id,
        title: row.title,
        imageUrl: row.image_url,
        giftArt: row.gift_art ?? null,
        externalUrl: row.external_url,
        price: row.price,
        createdAt: row.created_at,
        listIds: [list.id],
        status: item.is_parent_purchased
          ? "have"
          : takenQuantity(item) >= item.quantity_needed
            ? "gifted"
            : "wanted",
      });
    }
  }

  return {
    lists,
    items: [...items.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    wishlistPromptClosed,
  };
}
