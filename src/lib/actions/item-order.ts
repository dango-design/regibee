"use server";

// Saves where a manager dragged an item on their list's page: its place in
// the list's order (registries.item_order, src/lib/manual-order.ts) and,
// when it was dropped in another category's section, its category there. The
// website and the phone app (as itemOrder.moveListItem) both call it.

import { createClient } from "@/utils/supabase/server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { isUuid } from "@/lib/extension";
import { canManageRegistry } from "@/lib/events-server";
import { loadListItems } from "@/lib/list-items";
import { revalidateLists } from "@/lib/item-placements";
import { MAX_ITEM_ORDER, moveInOrder, parseDropTarget } from "@/lib/manual-order";

const NOT_SAVED = "That move didn't save. Try again.";

/**
 * Moves an item on a list. `target` says where it landed: `{ before: id }`,
 * `{ after: id }` or `{ end: true }`. The server works out the new order from
 * the list as it is now, so a page that's a little out of date still moves
 * only this item. `categoryId` is its category on this list after the move:
 * an id, null for Other, or left out to keep it.
 */
export async function moveListItem(
  registryId: string,
  itemId: string,
  target: unknown,
  categoryId?: string | null,
): Promise<{ error?: string; success?: boolean }> {
  const drop = parseDropTarget(target);
  if (!isUuid(registryId) || !isUuid(itemId) || !drop) return { error: NOT_SAVED };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) return { error: "You need to sign in to do this." };
  if (!(await canManageRegistry(user.id, registryId))) return { error: "Only the list's managers can do this." };

  const items = await loadListItems<{
    id: string;
    registry_id: string;
    category_id: string | null;
    sort_order: number;
    created_at: string;
  }>(registryId, "id, registry_id, category_id, sort_order, created_at");
  const item = items.find((one) => one.id === itemId);
  if (!item) return { error: "That item isn't on this list anymore." };

  if (categoryId !== undefined && categoryId !== item.category_id) {
    // The service-role client skips the access rules, so the category has to
    // be one of this list's.
    let category: string | null = null;
    if (categoryId) {
      if (!isUuid(categoryId)) return { error: NOT_SAVED };
      const { data } = await supabaseAdmin
        .from("categories")
        .select("id")
        .eq("id", categoryId)
        .eq("registry_id", registryId)
        .maybeSingle();
      if (!data) return { error: "That category isn't on this list anymore." };
      category = data.id as string;
    }
    // An item placed on this list from another keeps its category here on
    // the placement (src/lib/list-items.ts).
    const { error } = item.placed
      ? await supabaseAdmin
          .from("registry_item_placements")
          .update({ category_id: category })
          .eq("item_id", itemId)
          .eq("registry_id", registryId)
      : await supabaseAdmin.from("registry_items").update({ category_id: category }).eq("id", itemId);
    if (error) return { error: NOT_SAVED };
  }

  const order = moveInOrder(
    items.map((one) => one.id),
    itemId,
    drop,
  ).slice(0, MAX_ITEM_ORDER);
  const { error } = await supabaseAdmin.from("registries").update({ item_order: order }).eq("id", registryId);
  if (error) return { error: NOT_SAVED };

  const { data: registry } = await supabaseAdmin.from("registries").select("slug").eq("id", registryId).maybeSingle();
  revalidateLists([registryId], registry?.slug ? [registry.slug as string] : []);
  return { success: true };
}
