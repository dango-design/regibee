// What a list's manage page says about its Elfster sync, and stopping it
// there (src/components/elfster-sync.tsx). The extension does the syncing, so
// these save what a sync leaves in the database themselves. The extension's
// own tests cover the sync (extension/test/elfster.spec.ts).

import { expect, test } from "@playwright/test";
import { createAccount, createWishlist, db, signIn, waitForReact } from "./fixtures";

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
