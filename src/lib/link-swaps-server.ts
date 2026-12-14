import { supabaseAdmin } from "@/lib/supabase-admin";
import { classifyStoreLink } from "@/lib/retailers";
import { linkSide, turnedBack, type LinkSwap } from "@/lib/link-swaps";
import type { ListPageLinkReview } from "@/lib/list-page-types";

// The links the browser extension swapped (src/lib/link-swaps.ts).
// item_link_swaps is for the server only, so this uses the service-role
// client. Only call it after checking the person manages the list.

/** The last swap of each of these items. Empty before the migration runs. */
async function loadLinkSwaps(itemIds: string[]): Promise<Map<string, LinkSwap>> {
  if (itemIds.length === 0) return new Map();
  const { data, error } = await supabaseAdmin
    .from("item_link_swaps")
    .select("item_id, from_url, to_url, reviewed_at")
    .in("item_id", itemIds);
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return new Map();
    throw error;
  }
  return new Map(((data ?? []) as LinkSwap[]).map((row) => [row.item_id, row]));
}

/** The items whose old link a manager put back, so nothing should swap it or ask about it. */
export async function itemsWithLinkPutBack(items: { id: string; external_url: string | null }[]): Promise<Set<string>> {
  const swaps = await loadLinkSwaps(items.map((item) => item.id));
  return new Set(items.filter((item) => turnedBack(swaps.get(item.id), item.external_url)).map((item) => item.id));
}

/** Keeps the links just swapped, for the list's page to show. The swap itself is already saved. */
export async function recordLinkSwaps(swaps: { id: string; from: string; to: string }[]): Promise<void> {
  if (swaps.length === 0) return;
  const now = new Date().toISOString();
  const { error } = await supabaseAdmin
    .from("item_link_swaps")
    .upsert(swaps.map((swap) => ({ item_id: swap.id, from_url: swap.from, to_url: swap.to, swapped_at: now, reviewed_at: null })));
  // The new links are right either way. Only the notice about them is missing.
  if (error) console.error("Couldn't keep the swapped links:", error.message);
}

/** For a list's page: the swaps nobody has reviewed, and the items whose old link was put back. */
export async function loadLinkReview(
  items: { id: string; title: string; image_url: string | null; external_url: string | null }[],
): Promise<{ linkReview: ListPageLinkReview[]; linkPutBack: Set<string> }> {
  const swaps = await loadLinkSwaps(items.map((item) => item.id));
  const linkReview: ListPageLinkReview[] = [];
  const linkPutBack = new Set<string>();
  for (const item of items) {
    const swap = swaps.get(item.id);
    if (!swap) continue;
    if (turnedBack(swap, item.external_url)) linkPutBack.add(item.id);
    // Someone changed the link since, so the swap isn't there to undo.
    const shown = linkSide(swap, item.external_url);
    const store = classifyStoreLink(swap.to_url)?.store;
    if (swap.reviewed_at || !shown || !store) continue;
    linkReview.push({
      itemId: item.id,
      title: item.title,
      imageUrl: item.image_url,
      storeName: store.name,
      before: swap.from_url,
      after: swap.to_url,
      shown,
    });
  }
  return { linkReview, linkPutBack };
}
