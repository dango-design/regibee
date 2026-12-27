// Adds items brought in from a wishlist on another site, for the extension's
// import (/api/extension/import) and for an Elfster sync that finds new
// wishes (syncWishlist in src/lib/elfster-sync-server.ts). The caller has
// checked that the person manages the list.

import type { SupabaseClient } from "@supabase/supabase-js";
import { linkToSave } from "@/lib/clean-link";
import { categoriesForNewItems, removeUnusedCategories } from "@/lib/new-item-categories-server";
import type { ImportItem } from "@/lib/wishlist-import";

export interface InsertedImportItem {
  id: string;
  title: string;
  external_url: string | null;
}

/**
 * Inserts the items with the person's own session, so their access rules
 * apply and each item records who added it. Each gets a guessed category.
 * Returns the new rows in the same order, or throws, after removing any
 * category it added.
 */
export async function insertImportItems(
  client: SupabaseClient,
  registryId: string,
  items: ImportItem[],
): Promise<InsertedImportItem[]> {
  if (items.length === 0) return [];
  const categories = await categoriesForNewItems(client, registryId, items);
  const { data, error } = await client
    .from("registry_items")
    .insert(
      items.map((item, index) => ({
        registry_id: registryId,
        title: item.title,
        external_url: linkToSave(item.url),
        image_url: item.imageUrl,
        price: item.price,
        quantity_needed: item.quantity,
        quantity_fulfilled: 0,
        is_essential: item.isEssential,
        notes: item.notes,
        category_id: categories.ids[index],
      })),
    )
    .select("id, title, external_url");
  if (error) {
    await removeUnusedCategories(client, registryId, categories.added);
    throw new Error(`Couldn't add the items: ${error.message}`);
  }
  return (data ?? []) as InsertedImportItem[];
}
