"use server";

// Tells the add item dialog when a product is already on the list, by its
// link or by its barcode number (src/lib/item-match.ts). The phone app checks
// the items it has already loaded, and the extension asks
// /api/extension/items/check.

import { canManageRegistry } from "@/lib/events-server";
import { isUuid } from "@/lib/extension";
import { findSameItem, type MatchableItem, type SameItem } from "@/lib/item-match";
import { LINK_COLUMNS, loadListItems, type LinkRow } from "@/lib/list-items";
import { requireAccount } from "@/lib/require-account";

/** The item on this list that's the same product, or null, for one of the list's managers. */
export async function findSameItemOnList(
  registryId: string,
  product: { url?: string | null; gtin?: string | null },
): Promise<{ same: SameItem | null } | { error: string }> {
  const { user, error } = await requireAccount();
  if (error || !user) return { error: error || "You need to sign in to do this." };
  if (!isUuid(registryId) || !(await canManageRegistry(user.id, registryId))) {
    return { error: "Only the list's managers can do this." };
  }
  // These come from the browser, so they may be anything.
  const url = typeof product?.url === "string" ? product.url : null;
  const gtin = typeof product?.gtin === "string" ? product.gtin : null;
  try {
    // Items placed on this list from the owner's other lists count too.
    const items = await loadListItems<LinkRow & MatchableItem>(registryId, `${LINK_COLUMNS}, gtin`);
    return { same: findSameItem(items, { url, gtin }) };
  } catch (err) {
    console.error("[same-item] Couldn't read the list:", err);
    return { error: "We couldn't check the list." };
  }
}
