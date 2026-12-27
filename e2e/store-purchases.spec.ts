// What's been bought from the owner's Amazon registry. The extension reads
// Amazon (extension/test/amazon-purchases.spec.ts), so these send what it
// would, and check who sees it.

import { createClient } from "@supabase/supabase-js";
import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./test";
import { createAccount, createRegistryWithItem, createWishlist, db, signIn } from "./fixtures";
import { localSupabase } from "./local-supabase";

const AMAZON_ID = "ABCDEFGH12345";
const LINK = `https://www.amazon.com/Thing/dp/B000000001?colid=${AMAZON_ID}&coliid=IITEM1`;

async function linkToAmazon(itemId: string) {
  const { error } = await db.from("registry_items").update({ external_url: LINK }).eq("id", itemId);
  if (error) throw error;
}

/** Sends the counts the way the extension does, as this person. */
async function sendCount(request: APIRequestContext, account: { email: string; password: string }, registryId: string, bought: number) {
  const { apiUrl, anonKey } = localSupabase();
  const { data, error } = await createClient(apiUrl, anonKey, { auth: { persistSession: false } }).auth.signInWithPassword({
    email: account.email,
    password: account.password,
  });
  if (error || !data.session) throw error ?? new Error("No session");
  return request.post("/api/extension/purchases", {
    headers: { Authorization: `Bearer ${data.session.access_token}` },
    data: { registryId, storeRegistryId: AMAZON_ID, items: [{ itemId: "IITEM1", productId: "B000000001", bought }] },
  });
}

const reserve = (itemId: string) =>
  db.rpc("reserve_registry_item", { p_item_id: itemId, p_buyer_name: "Gus Guest", p_quantity: 1, p_hold_hours: 24 });

test("a gift bought on Amazon is taken for guests, and a registry's owner sees it", async ({ page, request }) => {
  const { owner, registry, item } = await createRegistryWithItem();
  await linkToAmazon(item.id);
  const saved = await sendCount(request, owner, registry.id, 1);
  expect(saved.status()).toBe(200);
  // The answer doesn't say what was bought.
  expect(await saved.json()).toEqual({ saved: true });

  await page.goto(`/r/${registry.slug}`);
  await expect(page.getByText(item.title).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Gift this" })).toHaveCount(0);
  // A page that was already open can't reserve it either.
  expect((await reserve(item.id)).error?.message).toContain("Not enough quantity available");

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  await expect(page.getByText("Bought on Amazon")).toBeVisible();

  // Returned to Amazon: guests can give it again.
  expect((await sendCount(request, owner, registry.id, 0)).status()).toBe(200);
  expect((await reserve(item.id)).error).toBeNull();
});

test("a gift reserved here and bought on Amazon counts once", async ({ request }) => {
  const { owner, registry, item } = await createRegistryWithItem();
  await linkToAmazon(item.id);
  await db.from("registry_items").update({ quantity_needed: 2 }).eq("id", item.id);
  expect((await reserve(item.id)).error).toBeNull();
  expect((await sendCount(request, owner, registry.id, 1)).status()).toBe(200);
  // One of two is taken, so a second guest can still give the other.
  expect((await reserve(item.id)).error).toBeNull();
  expect((await reserve(item.id)).error?.message).toContain("Not enough quantity available");
});

test("an owner who hides gifts isn't told what was bought on Amazon", async ({ page, request, browser }) => {
  const owner = await createAccount("Hidey Owner");
  const { registry, item } = await createWishlist(owner.id, { settings: { gift_visibility: "hidden", hide_reservations: true } });
  await linkToAmazon(item.id);
  expect((await sendCount(request, owner, registry.id, 1)).status()).toBe(200);

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  await expect(page.getByText(item.title).first()).toBeVisible();
  await expect(page.getByText(/bought on Amazon/i)).toHaveCount(0);

  const guest = await browser.newContext();
  const guestPage = await guest.newPage();
  await guestPage.goto(`/r/${registry.slug}`);
  await expect(guestPage.getByText(item.title).first()).toBeVisible();
  await expect(guestPage.getByRole("button", { name: "Gift this" })).toHaveCount(0);
  await guest.close();

  // Their own session can't read the counts from the database.
  const { apiUrl, anonKey } = localSupabase();
  const client = createClient(apiUrl, anonKey, { auth: { persistSession: false } });
  await client.auth.signInWithPassword({ email: owner.email, password: owner.password });
  expect((await client.from("store_bought_counts").select("item_id")).data ?? []).toEqual([]);
});

test("only the list's managers can send counts", async ({ request }) => {
  const { registry, item } = await createRegistryWithItem();
  await linkToAmazon(item.id);
  const stranger = await createAccount("Stan Stranger");
  expect((await sendCount(request, stranger, registry.id, 1)).status()).toBe(403);
  const { count } = await db.from("store_bought_counts").select("item_id", { count: "exact", head: true }).eq("item_id", item.id);
  expect(count).toBe(0);
});
