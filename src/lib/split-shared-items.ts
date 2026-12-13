import { supabaseAdmin } from "@/lib/supabase-admin";
import { loadItemOrders, loadItemsForLists } from "@/lib/list-items";

// Server only. An item can be on several lists with the same owner
// (src/lib/list-items.ts). When an account is deleted, its shared lists go to
// the people who help manage them, and two lists that share an item can go to
// two different people (src/lib/account-deletion.ts). The one who got the list
// the item was only placed on couldn't change it. This gives them their own.

/** Filters with long id lists go in the URL, so they're sent in batches. */
const BATCH = 100;

type ItemRow = { id: string; registry_id: string; category_id: string | null; sort_order: number; created_at: string };

/** The items, among these, that someone gave or reserved, or started a group gift for. */
async function itemsWithGifts(itemIds: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  for (let i = 0; i < itemIds.length; i += BATCH) {
    const ids = itemIds.slice(i, i + BATCH);
    const [purchases, groupGifts] = await Promise.all([
      supabaseAdmin.from("purchases").select("registry_item_id").neq("status", "cancelled").in("registry_item_id", ids),
      supabaseAdmin.from("group_gifts").select("item_id").in("item_id", ids),
    ]);
    if (purchases.error) throw purchases.error;
    if (groupGifts.error) throw groupGifts.error;
    for (const row of purchases.data ?? []) found.add(row.registry_item_id as string);
    for (const row of groupGifts.data ?? []) found.add(row.item_id as string);
  }
  return found;
}

/**
 * Gives each new owner their own copy of an item that's also on another new
 * owner's list. `owners` is each handed-over list's new owner, by list id.
 *
 * An item with a gift stays shared: both lists keep showing it as taken, so
 * nobody buys it twice, and its guest's gift stays on one item.
 */
export async function splitSharedItems(owners: Map<string, string>): Promise<void> {
  if (new Set(owners.values()).size < 2) return;
  const lists = await loadItemsForLists<ItemRow>([...owners.keys()]);

  // Each shared item's places on lists of someone other than its home list's owner.
  const shared = new Map<string, { itemId: string; places: NonNullable<ReturnType<typeof lists.get>> }>();
  for (const [listId, items] of lists) {
    for (const item of items) {
      const homeOwner = owners.get(item.home_registry_id);
      const owner = owners.get(listId)!;
      if (!item.placed || !homeOwner || homeOwner === owner) continue;
      const key = `${item.id} ${owner}`;
      const entry = shared.get(key) ?? { itemId: item.id, places: [] };
      entry.places.push(item);
      shared.set(key, entry);
    }
  }
  if (shared.size === 0) return;

  const given = await itemsWithGifts([...new Set([...shared.values()].map((s) => s.itemId))]);
  const orders = await loadItemOrders([...owners.keys()]);
  for (const { itemId, places } of shared.values()) {
    if (given.has(itemId)) continue;
    // The copy's home is the owner's first list with the item. It keeps the
    // date it was added, so it stays where it was in a list with no set order.
    const { id: _id, home_registry_id: _home, placed: _placed, ...columns } = places[0];
    const { version: _version, updated_at: _updated, ...copy } = columns as typeof columns & { version?: number; updated_at?: string };
    const { data: made, error } = await supabaseAdmin.from("registry_items").insert(copy).select("id").single();
    if (error) throw error;

    const [home, ...others] = places.map((place) => place.registry_id);
    const { error: removeError } = await supabaseAdmin
      .from("registry_item_placements")
      .delete()
      .eq("item_id", itemId)
      .eq("registry_id", home);
    if (removeError) {
      // Without this, the list would show the item twice.
      await supabaseAdmin.from("registry_items").delete().eq("id", made.id);
      throw removeError;
    }
    if (others.length > 0) {
      const { error: moveError } = await supabaseAdmin
        .from("registry_item_placements")
        .update({ item_id: made.id })
        .eq("item_id", itemId)
        .in("registry_id", others);
      if (moveError) throw moveError;
    }
    // Keep its place in each list's saved order.
    for (const listId of [home, ...others]) {
      const order = orders.get(listId);
      if (!order?.includes(itemId)) continue;
      const next = order.map((id) => (id === itemId ? (made.id as string) : id));
      orders.set(listId, next);
      const { error: orderError } = await supabaseAdmin.from("registries").update({ item_order: next }).eq("id", listId);
      if (orderError) throw orderError;
    }
  }
}
