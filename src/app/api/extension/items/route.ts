import { blockedWordsError } from "@/lib/content-filter";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { authenticateExtension, isRegistryManager, jsonError, readJson } from "@/lib/extension-server";
import {
  isUuid,
  MAX_ITEMS_PER_REQUEST,
  parseStoreItem,
  planLinkSwaps,
  type AddResponse,
  type LinkResponse,
  type UndoResponse,
} from "@/lib/extension";
import { storeItemKey } from "@/lib/retailers";
import { LINK_COLUMNS, loadListItems, type LinkRow } from "@/lib/list-items";
import { swapsToMake } from "@/lib/link-swaps";
import { itemsWithLinkPutBack, recordLinkSwaps } from "@/lib/link-swaps-server";
import { storeDomain, track } from "@/lib/analytics-server";
import { categoriesForNewItems, removeEmptiedCategories, removeUnusedCategories } from "@/lib/new-item-categories-server";

// Undo only removes items the extension could just have added: no gifts
// against them yet, and added in the last day.
const UNDO_WINDOW_MS = 24 * 60 * 60 * 1000;

// POST { registryId, items } → adds the items that aren't on the registry yet.
export async function POST(request: Request) {
  const auth = await authenticateExtension(request);
  if (auth.response) return auth.response;
  const { user, supabase } = auth;

  const body = await readJson(request);
  const registryId = body?.registryId;
  const rawItems = body?.items;
  if (!isUuid(registryId) || !Array.isArray(rawItems) || rawItems.length > MAX_ITEMS_PER_REQUEST) {
    return jsonError("Invalid request", 400);
  }
  if (!(await isRegistryManager(user.id, registryId))) {
    return jsonError("You don't manage that registry.", 403);
  }

  // Items placed on this list from the owner's other lists count too
  // (src/lib/list-items.ts). The manager check above has passed.
  let existingItems: { external_url: string | null }[];
  try {
    existingItems = await loadListItems<LinkRow>(registryId, LINK_COLUMNS);
  } catch {
    return jsonError("Couldn't read the registry.", 500);
  }

  const taken = new Set<string>();
  for (const item of existingItems ?? []) {
    const key = storeItemKey(item.external_url as string | null);
    if (key) taken.add(key);
  }

  // Skip invalid items, items already on the registry, and repeats in this request.
  const toAdd: NonNullable<ReturnType<typeof parseStoreItem>>[] = [];
  let skipped = 0;
  for (const raw of rawItems) {
    const item = parseStoreItem(raw);
    if (!item) continue;
    if (taken.has(item.key)) {
      skipped++;
      continue;
    }
    taken.add(item.key);
    toAdd.push(item);
  }

  // The words a guest sees on the list (see "Filtering" in .claude/rules/reports.md).
  const refusedWord = blockedWordsError(toAdd.map((item) => item.title));
  if (refusedWord) return jsonError(refusedWord, 400);

  if (toAdd.length === 0) {
    const empty: AddResponse = { added: [], skipped };
    return NextResponse.json(empty);
  }

  const categories = await categoriesForNewItems(supabase, registryId, toAdd);
  const { data: inserted, error } = await supabase
    .from("registry_items")
    .insert(
      toAdd.map((item, index) => ({
        registry_id: registryId,
        title: item.title,
        external_url: item.url,
        image_url: item.imageUrl,
        price: item.price,
        quantity_needed: item.quantity,
        quantity_fulfilled: 0,
        category_id: categories.ids[index],
      }))
    )
    .select("id, title, external_url");
  if (error) {
    await removeUnusedCategories(supabase, registryId, categories.added);
    return jsonError("Couldn't add the items.", 500);
  }

  if (inserted && inserted.length > 0) {
    // One event for the batch: the items come from one store page.
    track(
      "item_added",
      { userId: user.id },
      {
        store: storeDomain(toAdd[0].url),
        has_photo: toAdd.some((item) => Boolean(item.imageUrl)),
        has_price: toAdd.some((item) => item.price !== null && item.price !== undefined),
        count: inserted.length,
        source: "store_registry",
        checklist_entry: null,
      },
      { platform: "extension" },
    );
  }

  revalidatePath(`/dashboard/registry/${registryId}`);
  const response: AddResponse = {
    added: (inserted ?? []).map((row) => ({
      id: row.id as string,
      title: row.title as string,
      key: storeItemKey(row.external_url as string) ?? "",
    })),
    skipped,
  };
  return NextResponse.json(response);
}

// PATCH { registryId, items } → gives items already on the registry with a
// plain store link the registry link for the same product, so gifts bought
// through them count toward the owner's store registry. Each item must carry
// a registry link, the same as an import. The old links are kept, so the list's
// page can show what changed and put one back (src/lib/link-swaps.ts).
export async function PATCH(request: Request) {
  const auth = await authenticateExtension(request);
  if (auth.response) return auth.response;
  const { user, supabase } = auth;

  const body = await readJson(request);
  const registryId = body?.registryId;
  const rawItems = body?.items;
  if (!isUuid(registryId) || !Array.isArray(rawItems) || rawItems.length > MAX_ITEMS_PER_REQUEST) {
    return jsonError("Invalid request", 400);
  }
  if (!(await isRegistryManager(user.id, registryId))) {
    return jsonError("You don't manage that registry.", 403);
  }

  const items = rawItems.map(parseStoreItem).filter((item) => item !== null);
  // Items placed on this list from the owner's other lists count too
  // (src/lib/list-items.ts). The manager check above has passed.
  let existingItems: LinkRow[];
  let putBack: Set<string>;
  try {
    existingItems = await loadListItems<LinkRow>(registryId, LINK_COLUMNS);
    putBack = await itemsWithLinkPutBack(existingItems);
  } catch {
    return jsonError("Couldn't read the registry.", 500);
  }
  const onThisList = new Set(existingItems.map((row) => row.id));

  const swaps = swapsToMake(
    planLinkSwaps(
      existingItems.map((row) => ({
        id: row.id as string,
        title: row.title as string,
        external_url: row.external_url as string | null,
      })),
      items
    ),
    putBack
  );

  const results = await Promise.all(
    swaps.map(async (swap) => {
      if (!onThisList.has(swap.id)) return null;
      // Not filtered by this list: a placed item's row belongs to its home
      // list. The access rules still only let the owner change it.
      const { data, error } = await supabase
        .from("registry_items")
        .update({ external_url: swap.to })
        .eq("id", swap.id)
        // Leave it if the owner changed the link since it was read.
        .eq("external_url", swap.from)
        .select("id");
      return !error && data && data.length > 0 ? swap : null;
    })
  );
  const linked = results.filter((swap) => swap !== null);
  await recordLinkSwaps(linked);

  if (linked.length > 0) revalidatePath(`/dashboard/registry/${registryId}`);
  const response: LinkResponse = {
    linked: linked.map((swap) => ({ id: swap.id, title: swap.title, key: swap.key })),
  };
  return NextResponse.json(response);
}

// DELETE { registryId, itemIds } → undoes an automatic import.
export async function DELETE(request: Request) {
  const auth = await authenticateExtension(request);
  if (auth.response) return auth.response;
  const { user, supabase } = auth;

  const body = await readJson(request);
  const registryId = body?.registryId;
  const itemIds = body?.itemIds;
  if (
    !isUuid(registryId) ||
    !Array.isArray(itemIds) ||
    itemIds.length === 0 ||
    itemIds.length > MAX_ITEMS_PER_REQUEST ||
    !itemIds.every(isUuid)
  ) {
    return jsonError("Invalid request", 400);
  }
  if (!(await isRegistryManager(user.id, registryId))) {
    return jsonError("You don't manage that registry.", 403);
  }

  const since = new Date(Date.now() - UNDO_WINDOW_MS);
  const { data: removed, error } = await supabase
    .from("registry_items")
    .delete()
    .eq("registry_id", registryId)
    .in("id", itemIds)
    .eq("quantity_fulfilled", 0)
    .gte("created_at", since.toISOString())
    .select("id, category_id");
  if (error) return jsonError("Couldn't remove the items.", 500);
  // The add may have made categories for these items. Take away the ones they leave empty.
  const emptied = (removed ?? []).map((row) => row.category_id as string | null).filter((id) => id !== null);
  await removeEmptiedCategories(supabase, registryId, emptied, since);

  revalidatePath(`/dashboard/registry/${registryId}`);
  const response: UndoResponse = { removed: removed?.length ?? 0 };
  return NextResponse.json(response);
}
