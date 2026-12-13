// What a list's manage page says about its Elfster sync, and stopping it
// there (src/components/elfster-sync.tsx). The extension reads Elfster, so
// these save what a sync leaves in the database themselves, or send the sync
// route what the extension would. The extension's own tests cover the rest
// (extension/test/elfster.spec.ts).

import { createClient } from "@supabase/supabase-js";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { createAccount, createWishlist, db, signIn, waitForReact } from "./fixtures";
import { holdTransaction } from "./held-transaction";
import { localSupabase } from "./local-supabase";

/** A list kept in sync with one Elfster wishlist, with its item bought there. */
async function createSyncedWishlist(ownerId: string) {
  const list = await createWishlist(ownerId);
  const wishlistId = crypto.randomUUID();
  // Not due for another sync yet.
  const syncedAt = new Date(Date.now() - 5 * 60_000).toISOString();
  const { error } = await db
    .from("elfster_wishlists")
    .insert({ registry_id: list.registry.id, wishlist_id: wishlistId, linked_by: ownerId, synced_at: syncedAt });
  if (error) throw error;
  const { error: wishError } = await db
    .from("elfster_wishes")
    .insert({ item_id: list.item.id, wishlist_id: wishlistId, wish_id: "1", given: 1, synced_at: syncedAt });
  if (wishError) throw wishError;
  return { ...list, wishlistId };
}

async function rowsFor(table: "elfster_wishlists" | "elfster_wishes", wishlistId: string) {
  const { data, error } = await db.from(table).select("wishlist_id").eq("wishlist_id", wishlistId);
  if (error) throw error;
  return data.length;
}

test("a manager sees when the list last synced with Elfster, and can stop it", async ({ page }) => {
  const owner = await createAccount("Elsie Owner");
  const { registry, item, wishlistId } = await createSyncedWishlist(owner.id);
  // Another list kept in sync with the same wishlist keeps its sync.
  const other = await createWishlist(owner.id);
  const { error } = await db
    .from("elfster_wishlists")
    .insert({ registry_id: other.registry.id, wishlist_id: wishlistId, linked_by: owner.id });
  if (error) throw error;

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  await expect(page.getByText(/Syncs with Elfster · Last synced \d+ minutes ago/)).toBeVisible();
  // Never what's been bought there: Elfster keeps that from the owner too.
  await expect(page.getByText(item.title).first()).toBeVisible();
  await expect(page.getByText(/bought on Elfster/)).toHaveCount(0);

  // Keeping it changes nothing.
  const stop = page.getByRole("button", { name: "Stop syncing" });
  await waitForReact(stop);
  await stop.click();
  const dialog = page.getByRole("dialog", { name: "Stop syncing with Elfster?" });
  await dialog.getByRole("button", { name: "Keep syncing" }).click();
  await expect(dialog).toBeHidden();
  expect(await rowsFor("elfster_wishlists", wishlistId)).toBe(2);

  await stop.click();
  await dialog.getByRole("button", { name: "Stop syncing" }).click();
  await expect(page.getByText(/Syncs with Elfster/)).toBeHidden();
  // What was bought on Elfster stops counting, so guests can choose the item again.
  expect(await rowsFor("elfster_wishes", wishlistId)).toBe(0);
  const { data: left } = await db.from("elfster_wishlists").select("registry_id").eq("wishlist_id", wishlistId);
  expect(left).toEqual([{ registry_id: other.registry.id }]);

  await page.reload();
  await expect(page.getByRole("heading", { name: registry.title })).toBeVisible();
  await expect(page.getByText(/Syncs with Elfster/)).toHaveCount(0);
});

test("a list that isn't kept in sync says nothing about Elfster", async ({ page }) => {
  const owner = await createAccount("Nell Owner");
  const { registry } = await createWishlist(owner.id);
  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  await expect(page.getByRole("heading", { name: registry.title })).toBeVisible();
  await expect(page.getByText(/Elfster/)).toHaveCount(0);
});

/** Sends what the extension sends after reading a wishlist that holds only the list's item, bought on Elfster. */
async function syncAsExtension(
  request: APIRequestContext,
  account: { email: string; password: string },
  list: { registry: { id: string }; item: { title: string }; wishlistId: string },
  { background }: { background: boolean },
) {
  const { apiUrl, anonKey } = localSupabase();
  const { data, error } = await createClient(apiUrl, anonKey, { auth: { persistSession: false } }).auth.signInWithPassword(account);
  if (error) throw error;
  return request.post("/api/extension/import/sync", {
    headers: { Authorization: `Bearer ${data.session.access_token}` },
    data: {
      registryId: list.registry.id,
      wishlistId: list.wishlistId,
      items: [{ title: list.item.title, wishId: "1", quantity: 1, given: 1 }],
      background,
    },
  });
}

test("a sync that was about to save when the list stopped syncing doesn't turn it back on", async ({ request }) => {
  const owner = await createAccount("Stella Owner");
  const list = await createSyncedWishlist(owner.id);

  // Another manager's stop, caught halfway: the sync still finds the list
  // synced, then waits for the stop to finish before it saves.
  const stop = await holdTransaction(`
    delete from public.elfster_wishes where wishlist_id = '${list.wishlistId}';
    delete from public.elfster_wishlists where wishlist_id = '${list.wishlistId}'`);
  try {
    const sync = syncAsExtension(request, owner, list, { background: true });
    await stop.waitForBlocked();
    await stop.commit();
    expect((await sync).status()).toBe(409);
  } finally {
    await stop.commit();
  }
  expect(await rowsFor("elfster_wishlists", list.wishlistId)).toBe(0);
  expect(await rowsFor("elfster_wishes", list.wishlistId)).toBe(0);
});

test("stopping during a sync clears what that sync saves afterward", async ({ page, request }) => {
  const owner = await createAccount("Midge Owner");
  const list = await createSyncedWishlist(owner.id);
  // The item isn't matched to its wish yet, so the sync has to save it.
  const { error } = await db.from("elfster_wishes").delete().eq("wishlist_id", list.wishlistId);
  if (error) throw error;

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${list.registry.id}`);
  const stop = page.getByRole("button", { name: "Stop syncing" });
  await waitForReact(stop);

  // Saving what was bought for an item waits for a lock on the item.
  const lock = await holdTransaction(`select 1 from public.registry_items where id = '${list.item.id}' for update`);
  try {
    const sync = syncAsExtension(request, owner, list, { background: true });
    await lock.waitForBlocked();
    await stop.click();
    await page.getByRole("dialog").getByRole("button", { name: "Stop syncing" }).click();
    await expect(page.getByText(/Syncs with Elfster/)).toBeHidden();
    await lock.commit();
    expect((await sync).status()).toBe(409);
  } finally {
    await lock.commit();
  }
  expect(await rowsFor("elfster_wishlists", list.wishlistId)).toBe(0);
  // Left behind, this would keep the item taken for guests for good.
  expect(await rowsFor("elfster_wishes", list.wishlistId)).toBe(0);
});

test("a sync that saves while the stop is under way leaves nothing behind", async ({ page, request }) => {
  const owner = await createAccount("Hattie Owner");
  const list = await createSyncedWishlist(owner.id);
  const { error } = await db.from("elfster_wishes").delete().eq("wishlist_id", list.wishlistId);
  if (error) throw error;

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${list.registry.id}`);
  const stop = page.getByRole("button", { name: "Stop syncing" });
  await waitForReact(stop);

  const item = await holdTransaction(`select 1 from public.registry_items where id = '${list.item.id}' for update`);
  let link: Awaited<ReturnType<typeof holdTransaction>> | undefined;
  try {
    const sync = syncAsExtension(request, owner, list, { background: true });
    await item.waitForBlocked();
    // The stop clears the wishes, then waits here to remove the link.
    link = await holdTransaction(`select 1 from public.elfster_wishlists where wishlist_id = '${list.wishlistId}' for update`);
    await stop.click();
    await page.getByRole("dialog").getByRole("button", { name: "Stop syncing" }).click();
    await link.waitForBlocked();
    // Now the sync saves, and still finds the list synced.
    await item.commit();
    await expect.poll(() => rowsFor("elfster_wishes", list.wishlistId)).toBe(1);
    await link.commit();
    await expect(page.getByText(/Syncs with Elfster/)).toBeHidden();
    await sync;
  } finally {
    await item.commit();
    await link?.commit();
  }
  expect(await rowsFor("elfster_wishlists", list.wishlistId)).toBe(0);
  expect(await rowsFor("elfster_wishes", list.wishlistId)).toBe(0);
});

test("only a sync someone asks for starts syncing a list", async ({ request }) => {
  const owner = await createAccount("Opal Owner");
  const list = { ...(await createWishlist(owner.id)), wishlistId: crypto.randomUUID() };

  expect((await syncAsExtension(request, owner, list, { background: true })).status()).toBe(409);
  expect(await rowsFor("elfster_wishlists", list.wishlistId)).toBe(0);

  expect((await syncAsExtension(request, owner, list, { background: false })).status()).toBe(200);
  expect(await rowsFor("elfster_wishlists", list.wishlistId)).toBe(1);
  expect(await rowsFor("elfster_wishes", list.wishlistId)).toBe(1);

  // Once it's on, the extension's own syncs go through.
  expect((await syncAsExtension(request, owner, list, { background: true })).status()).toBe(200);
});
