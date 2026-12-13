// Keeping a list in sync with an Elfster wishlist (src/lib/wishlist-import.ts
// has the rules). The extension's routes call these after checking that the
// person manages the list. The tables (20261128070237_elfster_sync.sql) have
// no access rules for any API role, so only this file reads or writes them,
// with the service-role client. New items from new wishes are the exception:
// they're added with the manager's own session.
//
// What's been given on Elfster is for guests only. Nothing here returns it.

import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { importItemKey, type WishlistSyncResponse } from "@/lib/extension";
import { LINK_COLUMNS, loadListItems, type LinkRow } from "@/lib/list-items";
import {
  ELFSTER_SYNC_EVERY_MS,
  planNewWishes,
  planWishlistSync,
  type ImportItem,
  type SyncListItem,
} from "@/lib/wishlist-import";
import { insertImportItems } from "@/lib/wishlist-import-server";

// The rule for how a guest sees an item has no imports, so its tests can run it.
export { withElfsterGifts } from "@/lib/wishlist-import";

/** True when the list is kept in sync with that wishlist. */
export async function isSyncedWith(registryId: string, wishlistId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from("elfster_wishlists")
    .select("registry_id")
    .eq("registry_id", registryId)
    .eq("wishlist_id", wishlistId)
    .maybeSingle();
  if (error) throw new Error(`Couldn't read the Elfster sync: ${error.message}`);
  return data !== null;
}

/**
 * The Elfster wishlists the list's page should ask the extension to sync on
 * this visit: the ones `userId` last synced from the popup, so their Elfster
 * account can read them, and that haven't synced for an hour. Only ids, never
 * what's been given. Fails soft: the page still loads without them.
 */
export async function elfsterSyncsDue(registryId: string, userId: string): Promise<string[]> {
  const before = new Date(Date.now() - ELFSTER_SYNC_EVERY_MS).toISOString();
  const { data, error } = await supabaseAdmin
    .from("elfster_wishlists")
    .select("wishlist_id")
    .eq("registry_id", registryId)
    .eq("linked_by", userId)
    .lt("synced_at", before);
  if (error) {
    console.error("[elfster] Couldn't read the lists' Elfster syncs:", error.message);
    return [];
  }
  return (data ?? []).map((row) => row.wishlist_id as string);
}

/**
 * What the list's page says about its sync: how many Elfster wishlists it's
 * kept in sync with, and when. With several, it's the one synced longest ago,
 * so the page never makes the others look newer than they are. Null when it
 * isn't kept in sync. Never what's been given. Fails soft: the page still
 * loads without it.
 */
export async function elfsterSyncStatus(registryId: string): Promise<{ wishlists: number; syncedAt: string } | null> {
  const { data, error } = await supabaseAdmin
    .from("elfster_wishlists")
    .select("synced_at")
    .eq("registry_id", registryId)
    .order("synced_at");
  if (error) {
    console.error("[elfster] Couldn't read the list's Elfster sync:", error.message);
    return null;
  }
  if (!data || data.length === 0) return null;
  return { wishlists: data.length, syncedAt: data[0].synced_at as string };
}

/**
 * Keeps the list in sync with the wishlist. With `start`, it starts doing so
 * if it wasn't already. Without, it returns null and changes nothing when the
 * list isn't kept in sync with that wishlist.
 *
 * It saves which item each wish is and how many have been given on Elfster.
 * Then adds the wishes the list hasn't seen before (planNewWishes), with
 * `client`, the manager's own session, so the items record who added them.
 * The first sync of a link only records the wishes as seen: the owner just
 * picked from them.
 *
 * Returns the items it added, and the items whose wish is no longer on the
 * wishlist, so the manager can decide what to do with them.
 *
 * Someone can stop the sync while this runs, from another tab or as another
 * manager. The stop wins: nothing here makes the link again once it's gone,
 * and what's been given doesn't stay saved without it. Then this returns
 * null too. Items it had already added stay on the list.
 */
export async function syncWishlist(
  client: SupabaseClient,
  registryId: string,
  wishlistId: string,
  userId: string,
  wishes: ImportItem[],
  { start }: { start: boolean },
): Promise<WishlistSyncResponse | null> {
  const now = new Date().toISOString();
  const { data: link, error: linkReadError } = await supabaseAdmin
    .from("elfster_wishlists")
    .select("adds_new_wishes")
    .eq("registry_id", registryId)
    .eq("wishlist_id", wishlistId)
    .maybeSingle();
  if (linkReadError) throw new Error(`Couldn't read the Elfster sync: ${linkReadError.message}`);
  if (!link && !start) return null;
  const addsNew = link?.adds_new_wishes === true;

  // Only `start` may make the link. Anything else updates the one that's
  // there, so a stop since the read above isn't undone.
  const links = supabaseAdmin.from("elfster_wishlists");
  const { data: saved, error: linkError } = await (start
    ? links.upsert(
        { registry_id: registryId, wishlist_id: wishlistId, linked_by: userId, synced_at: now },
        { onConflict: "registry_id,wishlist_id", ignoreDuplicates: false },
      )
    : links.update({ linked_by: userId, synced_at: now }).eq("registry_id", registryId).eq("wishlist_id", wishlistId)
  ).select("registry_id");
  if (linkError) throw new Error(`Couldn't save the Elfster sync: ${linkError.message}`);
  if (saved.length === 0) return null;

  // Items placed on this list from the owner's other lists count too.
  const rows = await loadListItems<LinkRow>(registryId, LINK_COLUMNS);
  const listItems: SyncListItem[] = rows.map((row) => ({ id: row.id, title: row.title, url: row.external_url }));

  const { data: synced, error: readError } =
    listItems.length === 0
      ? { data: [], error: null }
      : await supabaseAdmin
          .from("elfster_wishes")
          .select("item_id, wish_id")
          .eq("wishlist_id", wishlistId)
          .in(
            "item_id",
            listItems.map((item) => item.id),
          );
  if (readError) throw new Error(`Couldn't read the Elfster wishes: ${readError.message}`);

  const plan = planWishlistSync(
    wishes,
    listItems,
    (synced ?? []).map((row) => ({ itemId: row.item_id as string, wishId: row.wish_id as string })),
    importItemKey,
  );

  const { data: seenRows, error: seenError } = addsNew
    ? await supabaseAdmin
        .from("elfster_seen_wishes")
        .select("wish_id")
        .eq("registry_id", registryId)
        .eq("wishlist_id", wishlistId)
    : { data: [], error: null };
  if (seenError) throw new Error(`Couldn't read the Elfster wishes: ${seenError.message}`);
  const newWishes = planNewWishes(
    wishes,
    plan,
    listItems,
    new Set((seenRows ?? []).map((row) => row.wish_id as string)),
    importItemKey,
  );

  const added = addsNew ? await addNewWishes(client, registryId, wishlistId, newWishes.add, now) : [];
  if (!added) return null;

  const matched = [...plan.matched, ...added.map((a) => ({ itemId: a.id, wishId: a.wishId, given: a.given }))];
  if (matched.length > 0) {
    const { error } = await supabaseAdmin.from("elfster_wishes").upsert(
      matched.map((m) => ({
        item_id: m.itemId,
        wishlist_id: wishlistId,
        wish_id: m.wishId,
        given: m.given,
        synced_at: now,
      })),
      { onConflict: "item_id" },
    );
    if (error) throw new Error(`Couldn't save the Elfster wishes: ${error.message}`);

    // If someone stopped the sync before that save, nothing else would clear
    // it: take it back. If they stop it after this check, the stop clears it
    // (stopWishlistSync clears the wishes once more after the link goes).
    if (!(await isSyncedWith(registryId, wishlistId))) {
      const { error: undoError } = await supabaseAdmin
        .from("elfster_wishes")
        .delete()
        .eq("wishlist_id", wishlistId)
        // Only this sync's rows, not those of one started since.
        .eq("synced_at", now)
        .in(
          "item_id",
          matched.map((m) => m.itemId),
        );
      if (undoError) throw new Error(`Couldn't clear the Elfster wishes: ${undoError.message}`);
      return null;
    }
  }

  // Every wish on the wishlist now has been seen, so no later sync adds it.
  if (!(await markSeen(registryId, wishlistId, newWishes.seen, now))) return null;
  if (!addsNew) {
    const { error } = await supabaseAdmin
      .from("elfster_wishlists")
      .update({ adds_new_wishes: true })
      .eq("registry_id", registryId)
      .eq("wishlist_id", wishlistId);
    if (error) throw new Error(`Couldn't save the Elfster sync: ${error.message}`);
  }

  return {
    gone: plan.gone.map((item) => ({ id: item.id, title: item.title })),
    added: added.map((a) => ({ id: a.id, title: a.title, key: a.key })),
  };
}

// What the database answers when a seen wish has no link to belong to: the
// sync was stopped. elfster_seen_wishes rows can't exist without one.
const FOREIGN_KEY_VIOLATION = "23503";

/** Records the wishes as seen. False when the sync has been stopped. */
async function markSeen(registryId: string, wishlistId: string, wishIds: string[], now: string): Promise<boolean> {
  if (wishIds.length === 0) return true;
  const { error } = await supabaseAdmin
    .from("elfster_seen_wishes")
    .upsert(
      wishIds.map((wishId) => ({ registry_id: registryId, wishlist_id: wishlistId, wish_id: wishId, seen_at: now })),
      { onConflict: "registry_id,wishlist_id,wish_id", ignoreDuplicates: true },
    );
  if (error?.code === FOREIGN_KEY_VIOLATION) return false;
  if (error) throw new Error(`Couldn't save the Elfster wishes: ${error.message}`);
  return true;
}

/**
 * Adds the new wishes as items. Each wish is claimed first, by recording it
 * as seen, so two syncs running at once (the popup and the list's page) add
 * it only once. If the items can't be added, the claims are taken back, so
 * the next sync tries again. Null when the sync has been stopped.
 */
async function addNewWishes(
  client: SupabaseClient,
  registryId: string,
  wishlistId: string,
  wishes: (ImportItem & { wishId: string })[],
  now: string,
): Promise<{ id: string; title: string; key: string; wishId: string; given: number }[] | null> {
  if (wishes.length === 0) return [];
  const { data: claimed, error: claimError } = await supabaseAdmin
    .from("elfster_seen_wishes")
    .upsert(
      wishes.map((w) => ({ registry_id: registryId, wishlist_id: wishlistId, wish_id: w.wishId, seen_at: now })),
      { onConflict: "registry_id,wishlist_id,wish_id", ignoreDuplicates: true },
    )
    .select("wish_id");
  if (claimError?.code === FOREIGN_KEY_VIOLATION) return null;
  if (claimError) throw new Error(`Couldn't save the Elfster wishes: ${claimError.message}`);
  const ours = new Set((claimed ?? []).map((row) => row.wish_id as string));
  const toAdd = wishes.filter((w) => ours.has(w.wishId));
  if (toAdd.length === 0) return [];

  let inserted;
  try {
    inserted = await insertImportItems(client, registryId, toAdd);
  } catch (err) {
    await supabaseAdmin
      .from("elfster_seen_wishes")
      .delete()
      .eq("registry_id", registryId)
      .eq("wishlist_id", wishlistId)
      .in(
        "wish_id",
        toAdd.map((w) => w.wishId),
      );
    throw err;
  }

  // Match each new item to its wish by link or name: they're unique among the new wishes.
  const byKey = new Map(toAdd.map((w) => [importItemKey(w), w]));
  return inserted.flatMap((row) => {
    const key = importItemKey({ url: row.external_url, title: row.title });
    const wish = key ? byKey.get(key) : undefined;
    if (!key || !wish) return [];
    return [{ id: row.id, title: row.title, key, wishId: wish.wishId, given: Math.max(wish.given, wish.received) }];
  });
}

/** Forgets what's been given on the wishlist for the items on the list. */
async function clearWishes(registryId: string, wishlistId: string): Promise<void> {
  const rows = await loadListItems<LinkRow>(registryId, LINK_COLUMNS);
  const ids = rows.map((row) => row.id);
  if (ids.length === 0) return;
  const { error } = await supabaseAdmin.from("elfster_wishes").delete().eq("wishlist_id", wishlistId).in("item_id", ids);
  if (error) throw new Error(`Couldn't stop the Elfster sync: ${error.message}`);
}

/**
 * Stops keeping the list in sync with the wishlist. Its items stop counting
 * what's been given on Elfster, so guests can choose them again. A sync that's
 * running doesn't turn it back on (syncWishlist).
 */
export async function stopWishlistSync(registryId: string, wishlistId: string): Promise<void> {
  // The link goes after the wishes. If clearing them fails, the list still
  // shows as synced, so the manager can try again.
  await clearWishes(registryId, wishlistId);

  const { error } = await supabaseAdmin
    .from("elfster_wishlists")
    .delete()
    .eq("registry_id", registryId)
    .eq("wishlist_id", wishlistId);
  if (error) throw new Error(`Couldn't stop the Elfster sync: ${error.message}`);

  // A sync that was running may have saved some again before the link went.
  await clearWishes(registryId, wishlistId);
}

/** Stops keeping the list in sync with every Elfster wishlist it's linked to. */
export async function stopElfsterSyncs(registryId: string): Promise<void> {
  const { data, error } = await supabaseAdmin
    .from("elfster_wishlists")
    .select("wishlist_id")
    .eq("registry_id", registryId);
  if (error) throw new Error(`Couldn't read the Elfster sync: ${error.message}`);
  for (const row of data ?? []) await stopWishlistSync(registryId, row.wishlist_id as string);
}

/**
 * How many of each item have been given on Elfster, for the guest page. An
 * item with none is left out. Fails soft: the page still loads without them.
 */
export async function givenOnElfster(itemIds: string[]): Promise<Map<string, number>> {
  const given = new Map<string, number>();
  if (itemIds.length === 0) return given;
  const { data, error } = await supabaseAdmin
    .from("elfster_wishes")
    .select("item_id, given")
    .in("item_id", itemIds)
    .gt("given", 0);
  if (error) {
    console.error("[elfster] Couldn't read what's been given on Elfster:", error.message);
    return given;
  }
  for (const row of data ?? []) given.set(row.item_id as string, row.given as number);
  return given;
}
