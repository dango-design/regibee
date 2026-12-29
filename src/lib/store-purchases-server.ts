// Saves and reads what's been bought from the owner's registry at a store
// (src/lib/store-purchases.ts has the rules). store_bought_counts has no
// access rules for any API role, so only this file touches it, with the
// service-role client.
//
// The counts aren't filtered by who's looking. A caller that shows them to a
// list's managers must leave out the items whose gifts are hidden from them,
// as itemAsRevealed (src/lib/gifts.ts) does.

import { supabaseAdmin } from "@/lib/supabase-admin";
import type { StoreBought } from "@/lib/gifts";
import { LINK_COLUMNS, loadListItems, type LinkRow } from "@/lib/list-items";
import { amazonRegistryLink, matchStorePurchases, type StorePurchase } from "@/lib/store-purchases";

// Ids go in the request's address, so a long list is read in parts.
const IDS_PER_READ = 200;

/** Saves the counts for the list's items. The caller has checked that the person manages the list. */
export async function saveStorePurchases(
  registryId: string,
  storeRegistryId: string,
  purchases: StorePurchase[],
): Promise<void> {
  const rows = await loadListItems<LinkRow>(registryId, LINK_COLUMNS);
  const matched = matchStorePurchases(rows, storeRegistryId, purchases);
  const syncedAt = new Date().toISOString();
  if (matched.length > 0) {
    const { error } = await supabaseAdmin.from("store_bought_counts").upsert(
      matched.map(({ itemId, bought }) => ({
        item_id: itemId,
        store: "amazon",
        store_registry_id: storeRegistryId,
        bought,
        synced_at: syncedAt,
      })),
      { onConflict: "item_id" },
    );
    if (error) throw new Error(`Couldn't save the store's counts: ${error.message}`);
  }

  // An item whose link was changed isn't the product that was counted.
  const relinked = rows.filter((row) => amazonRegistryLink(row.external_url)?.registryId !== storeRegistryId).map((row) => row.id);
  for (let at = 0; at < relinked.length; at += IDS_PER_READ) {
    const { error } = await supabaseAdmin
      .from("store_bought_counts")
      .delete()
      .eq("store_registry_id", storeRegistryId)
      .in("item_id", relinked.slice(at, at + IDS_PER_READ));
    if (error) throw new Error(`Couldn't clear old counts: ${error.message}`);
  }
}

export interface StoreCounts {
  /** What's been bought of each item. An item with none is left out. */
  bought: Map<string, StoreBought>;
  /** When each store registry was last read, by its id. */
  readAt: Map<string, string>;
}

/** What the store says was bought of these items. Fails soft: pages load without it. */
export async function loadStoreCounts(itemIds: string[]): Promise<StoreCounts> {
  const counts: StoreCounts = { bought: new Map(), readAt: new Map() };
  const ids = [...new Set(itemIds)];
  const parts: string[][] = [];
  for (let at = 0; at < ids.length; at += IDS_PER_READ) parts.push(ids.slice(at, at + IDS_PER_READ));
  const results = await Promise.all(
    parts.map((part) =>
      supabaseAdmin.from("store_bought_counts").select("item_id, store_registry_id, bought, synced_at").in("item_id", part),
    ),
  );
  for (const { data, error } of results) {
    if (error) console.error("[store purchases] Couldn't read the counts:", error.message);
    for (const row of data ?? []) {
      if (row.bought > 0) counts.bought.set(row.item_id as string, { store: "Amazon", count: row.bought as number });
      const last = counts.readAt.get(row.store_registry_id as string);
      if (!last || last < row.synced_at) counts.readAt.set(row.store_registry_id as string, row.synced_at as string);
    }
  }
  return counts;
}
