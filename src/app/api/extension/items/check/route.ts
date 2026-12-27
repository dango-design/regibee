import { NextResponse } from "next/server";
import { authenticateExtension, isRegistryManager, jsonError, readJson } from "@/lib/extension-server";
import { isUuid, itemMatchKey, MAX_ITEMS_PER_REQUEST, withExactKeys, type CheckResponse } from "@/lib/extension";
import { classifyStoreLink, planRegistryPageSwaps } from "@/lib/retailers";
import { findSameItem, type MatchableItem } from "@/lib/item-match";
import { LINK_COLUMNS, loadListItems, type LinkRow } from "@/lib/list-items";
import { itemsWithLinkPutBack } from "@/lib/link-swaps-server";

// POST { registryId, urls, items? } → which of those items are already on the
// registry, and which of those have only a plain store link. At stores we
// know, items match on the product ID inside each link, so a plain link
// already on Regibee counts as the same item. An item saved with the link to
// the store's whole registry page matches by name, when `items` has the names.
//
// On a store's registry page, the extension swaps in registry links for every
// item called plain here, without asking. So an item whose old link a manager
// put back isn't called plain there (src/lib/link-swaps.ts). It still is when
// the extension asks about one product's own page, where the owner can choose
// the registry link. That request has one link and no names. It can carry the
// product's barcode, to find the same product from another store.
export async function POST(request: Request) {
  const auth = await authenticateExtension(request);
  if (auth.response) return auth.response;
  const { user } = auth;

  const body = await readJson(request);
  const registryId = body?.registryId;
  const urls = body?.urls;
  if (!isUuid(registryId) || !Array.isArray(urls) || urls.length > MAX_ITEMS_PER_REQUEST) {
    return jsonError("Invalid request", 400);
  }
  if (!(await isRegistryManager(user.id, registryId))) {
    return jsonError("You don't manage that registry.", 403);
  }

  const wanted = new Set(urls.map((u) => (typeof u === "string" ? itemMatchKey(u) : null)).filter(Boolean));

  // Items placed on this list from the owner's other lists count too
  // (src/lib/list-items.ts). The manager check above has passed.
  let items: (LinkRow & MatchableItem)[];
  let putBack = new Set<string>();
  const fromProductPage = urls.length === 1 && !Array.isArray(body?.items);
  try {
    items = await loadListItems<LinkRow & MatchableItem>(registryId, `${LINK_COLUMNS}, gtin`);
    if (!fromProductPage) putBack = await itemsWithLinkPutBack(items);
  } catch {
    return jsonError("Couldn't read the registry.", 500);
  }

  const existing = new Set<string>();
  const plain = new Set<string>();
  for (const item of items ?? []) {
    const url = item.external_url as string | null;
    const key = itemMatchKey(url);
    if (!key || !wanted.has(key)) continue;
    existing.add(key);
    if (classifyStoreLink(url)?.kind === "plain" && !putBack.has(item.id)) plain.add(key);
  }

  const named = Array.isArray(body?.items)
    ? (body.items as unknown[])
        .slice(0, MAX_ITEMS_PER_REQUEST)
        .map((raw) => raw as { url?: unknown; title?: unknown } | null)
        .filter((item): item is { url: string; title: string } => typeof item?.url === "string" && typeof item?.title === "string")
    : [];
  const byName = planRegistryPageSwaps(
    items.map((row) => ({ id: row.id as string, title: row.title as string, external_url: row.external_url as string | null })),
    named
  );
  for (const swap of byName) {
    existing.add(swap.key);
    if (!putBack.has(swap.id)) plain.add(swap.key);
  }

  const same =
    fromProductPage && typeof body?.gtin === "string"
      ? findSameItem(items, { url: typeof urls[0] === "string" ? urls[0] : null, gtin: body.gtin })
      : null;

  const sentUrls = urls.filter((url): url is string => typeof url === "string");
  const response: CheckResponse = {
    existing: withExactKeys(existing, sentUrls),
    plain: withExactKeys(plain, sentUrls),
    sameBarcode: same?.by === "barcode" ? { title: same.title, store: same.store } : null,
  };
  return NextResponse.json(response);
}
