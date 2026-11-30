// Categories for items the extension adds many at a time: the items on a
// store's registry page (/api/extension/items) and an Elfster or Babylist
// import (/api/extension/import). Adding one item at a time guesses its
// category in the popup or the dialog. These guess on the server instead,
// with the same rules as "Sort into categories" (sortPlan in
// src/lib/item-categories.ts).

import type { SupabaseClient } from "@supabase/supabase-js";
import { addListCategory } from "@/lib/list-categories";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { PLANNED_CATEGORY_PREFIX, sortPlan } from "@/lib/item-categories";

export interface NewItemCategories {
  /** The category id for each item, in the order given. Null when nothing fits. */
  ids: (string | null)[];
  /** The categories added to the list for these items. */
  added: string[];
}

/**
 * Picks a category for each item about to be added to a list, and adds the
 * categories the list doesn't have yet. The client runs as the signed-in
 * user, so the access rules decide whether they may add a category. When a
 * category can't be added, its items get none. Call removeUnusedCategories
 * with `added` if the items then aren't saved.
 */
export async function categoriesForNewItems(
  client: SupabaseClient,
  registryId: string,
  items: { title: string }[],
): Promise<NewItemCategories> {
  const none: NewItemCategories = { ids: items.map(() => null), added: [] };
  const { data, error } = await client.from("categories").select("id, name").eq("registry_id", registryId);
  if (error) return none;
  const categories = (data ?? []) as { id: string; name: string }[];
  const known = new Set(categories.map((c) => c.id));

  const plan = sortPlan(
    items.map((item, index) => ({ id: String(index), title: item.title })),
    categories,
  );

  const realId = new Map<string, string>();
  const added: string[] = [];
  for (const name of plan.newNames) {
    const result = await addListCategory(client, registryId, name);
    if ("error" in result) continue;
    realId.set(`${PLANNED_CATEGORY_PREFIX}${name}`, result.category.id);
    if (!known.has(result.category.id)) added.push(result.category.id);
  }

  const ids = [...none.ids];
  for (const { itemId, categoryId } of plan.assignments) {
    const id = categoryId.startsWith(PLANNED_CATEGORY_PREFIX) ? realId.get(categoryId) : categoryId;
    if (id) ids[Number(itemId)] = id;
  }
  return { ids, added };
}

/** Removes categories categoriesForNewItems added, when the items weren't saved after all. */
export async function removeUnusedCategories(client: SupabaseClient, registryId: string, added: string[]) {
  if (added.length === 0) return;
  await client.from("categories").delete().eq("registry_id", registryId).in("id", added);
}

/**
 * After an undo removed items, removes the categories they were in that are
 * now empty and were made since `since`. Those are the ones the add made for
 * them, so an undo leaves the list's categories as they were. A category
 * with an item placed in it from another list is not empty. Only call this
 * after checking that the user manages the list: placements are read with
 * the service-role client.
 */
export async function removeEmptiedCategories(
  client: SupabaseClient,
  registryId: string,
  categoryIds: string[],
  since: Date,
) {
  const ids = [...new Set(categoryIds)];
  if (ids.length === 0) return;
  const { data: recent } = await client
    .from("categories")
    .select("id")
    .eq("registry_id", registryId)
    .in("id", ids)
    .gte("created_at", since.toISOString());
  const candidates = (recent ?? []).map((row) => row.id as string);
  if (candidates.length === 0) return;
  const [{ data: items }, { data: placements }] = await Promise.all([
    supabaseAdmin.from("registry_items").select("category_id").in("category_id", candidates),
    supabaseAdmin.from("registry_item_placements").select("category_id").in("category_id", candidates),
  ]);
  const used = new Set([...(items ?? []), ...(placements ?? [])].map((row) => row.category_id as string));
  const empty = candidates.filter((id) => !used.has(id));
  if (empty.length > 0) await client.from("categories").delete().eq("registry_id", registryId).in("id", empty);
}
