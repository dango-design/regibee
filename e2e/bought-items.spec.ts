// An item a list's owner bought themselves isn't counted as gifted, and the
// owner chooses whether guests can cover it or it counts as gifted
// (src/lib/gifts.ts, 20261127093601_bought_item_choices.sql).

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "./test";
import { createAccount, createWishlist, db, signIn, uniqueEmail, waitForReact } from "./fixtures";
import { localSupabase } from "./local-supabase";

async function asGuest(): Promise<SupabaseClient> {
  const { apiUrl, anonKey } = localSupabase();
  const client = createClient(apiUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.signInAnonymously();
  if (error) throw error;
  return client;
}

async function choicesOf(itemId: string) {
  const { data, error } = await db
    .from("registry_items")
    .select("is_parent_purchased, guests_can_cover, marked_gifted")
    .eq("id", itemId)
    .single();
  if (error) throw error;
  return data;
}

const MARK_BOUGHT = /Mark as (bought early|already bought)/;

/** Picks an entry from the item's "…" menu, and waits until the save is on screen. */
async function choose(page: Page, entry: string | RegExp, next: string | RegExp) {
  const menu = page.getByRole("button", { name: /^More actions for / }).first();
  await waitForReact(menu);
  await menu.click();
  await page.getByRole("menuitem", { name: entry }).click();
  await expect(async () => {
    await page.keyboard.press("Escape");
    await menu.click();
    await expect(page.getByRole("menuitem", { name: next })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.keyboard.press("Escape");
}

test("a bought item isn't gifted until a guest covers it, and the owner can stop covers", async ({ page }) => {
  const owner = await createAccount("Remi Owner");
  const { registry, item } = await createWishlist(owner.id);
  const guest = await asGuest();

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  await choose(page, MARK_BOUGHT, "Mark as gifted");

  // Bought by the owner, not gifted.
  await expect(page.getByText("0 of 1 items gifted")).toBeVisible();
  await expect(page.getByText("1 bought by you")).toBeVisible();

  // The owner stops guests covering it, and covering is refused.
  await choose(page, "Don't let guests cover it", "Let guests cover it");
  expect(await choicesOf(item.id)).toMatchObject({ guests_can_cover: false, marked_gifted: false });
  await expect(page.getByText("Guests can't cover it")).toBeVisible();
  const { error: refused } = await guest.rpc("cover_parent_item", { p_item_id: item.id, p_buyer_name: "Glinda" });
  expect(refused?.message).toContain("isn't open to gifts");

  // Allowed again, a guest covers it, and then it counts as gifted.
  await choose(page, "Let guests cover it", "Don't let guests cover it");
  const { error } = await guest.rpc("cover_parent_item", { p_item_id: item.id, p_buyer_name: "Glinda" });
  expect(error).toBeNull();
  await page.reload();
  await expect(page.getByText("1 of 1 items gifted")).toBeVisible();
  await expect(page.getByText("1 covered")).toBeVisible();
});

test("marking a bought item as gifted covers it and stops covers, and unmarking resets it", async ({ page, browser }) => {
  const owner = await createAccount("Remi Owner");
  const { registry, item } = await createWishlist(owner.id);
  const guest = await asGuest();

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  await choose(page, MARK_BOUGHT, "Mark as gifted");

  // Marking it opens a form for who gave it, and saves a gift that covers it
  // (e2e/mark-gifted.spec.ts covers the form).
  await page.getByRole("button", { name: /^More actions for / }).first().click();
  await page.getByRole("menuitem", { name: "Mark as gifted" }).click();
  const dialog = page.getByRole("dialog", { name: /as gifted$/ });
  await dialog.getByRole("textbox", { name: /^From/ }).fill("Aunt Jo");
  await dialog.getByRole("button", { name: "Mark as gifted" }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByText("1 of 1 items gifted")).toBeVisible();
  await expect(page.getByText("Covered by Aunt Jo")).toBeVisible();
  expect(await choicesOf(item.id)).toMatchObject({ is_parent_purchased: true, marked_gifted: false });
  const { error: refused } = await guest.rpc("cover_parent_item", { p_item_id: item.id, p_buyer_name: "Glinda" });
  expect(refused?.message).toContain("Not enough items available");

  // The guest page shows it as gifted, with nothing to give.
  const { data: list } = await db.from("registries").select("slug").eq("id", registry.id).single();
  const visitor = await browser.newContext();
  const guestPage = await visitor.newPage();
  await guestPage.goto(`/r/${list!.slug}`);
  await expect(guestPage.getByText("1 of 1 items gifted")).toBeVisible();
  await visitor.close();

  // Unmarking it as bought puts both choices back. Aunt Jo's gift still
  // counts, as a guest's cover does, so the item reads as gifted by her.
  await page.getByRole("button", { name: /^More actions for / }).first().click();
  await page.getByRole("menuitem", { name: "Mark as unpurchased" }).click();
  await expect(page.getByRole("button", { name: "Gifted by Aunt Jo" })).toBeVisible();
  expect(await choicesOf(item.id)).toMatchObject({ is_parent_purchased: false, guests_can_cover: true, marked_gifted: false });
});

test("a guest can still see an item and its store after it's bought", async ({ page, browser }) => {
  const owner = await createAccount("Remi Owner");
  const { registry, item } = await createWishlist(owner.id);
  const url = "https://www.target.com/p/reading-lamp/-/A-00000001";
  await db.from("registry_items").update({ external_url: url }).eq("id", item.id);
  const { data: list } = await db.from("registries").select("slug").eq("id", registry.id).single();

  // The guest says they bought it. Their gift's details have the link.
  await page.goto(`/r/${list!.slug}`);
  const giftThis = page.getByRole("button", { name: "Gift this" });
  await waitForReact(giftThis);
  await expect(page.getByRole("link", { name: /^See it at Target/ })).toHaveCount(0);
  await giftThis.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "I already bought this" }).click();
  await dialog.getByLabel("Your Name").fill("Glinda Guest");
  await dialog.getByLabel("Your Email").fill(uniqueEmail("guest"));
  await dialog.getByRole("button", { name: "Mark as bought" }).click();
  await dialog.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "View your gift" }).click();
  await expect(dialog.getByRole("link", { name: /^See it at Target/ })).toHaveAttribute("href", url);

  // For anyone else it's gifted. A click on the card opens its details, with
  // the store link.
  const visitor = await browser.newContext();
  const otherGuest = await visitor.newPage();
  await otherGuest.goto(`/r/${list!.slug}`);
  await expect(otherGuest.getByText("Gifted", { exact: true })).toBeVisible();
  const title = (await otherGuest.getByRole("button", { name: item.title, exact: true }).boundingBox())!;
  // Above the title is the photo, so this click is on the card and not the button.
  await otherGuest.mouse.click(title.x + 40, title.y - 60);
  const details = otherGuest.getByRole("dialog", { name: item.title });
  await expect(details.getByText("Someone already gave this one.")).toBeVisible();
  await expect(details.getByRole("link", { name: "See it at Target" })).toHaveAttribute("href", url);
  await visitor.close();
});

test("a menu opened again while it's still closing takes the keyboard, so Escape closes it", async ({ page }) => {
  const owner = await createAccount("Remi Owner");
  const { registry } = await createWishlist(owner.id);
  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  // A menu fades out for 100 ms. Slowed down, so the second click always lands before it's gone.
  await page.addStyleTag({ content: "[data-exiting] { animation-duration: 5s !important; }" });

  const button = page.getByRole("button", { name: /^More actions for / }).first();
  const menu = page.getByRole("menu", { name: /^More actions for / });
  await button.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-exiting]")).toBeAttached();

  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(menu).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button).toHaveAttribute("aria-expanded", "false");
});
