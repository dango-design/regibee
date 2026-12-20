// A list's manager marks any item as gifted and says who gave it
// (src/lib/gifts.ts, 20261201082102_record_gifts.sql). It's saved as a gift,
// so it counts like a guest's, and nobody is emailed about it, not even when
// the item is deleted. Only a thank-you the owner sends reaches the giver
// (e2e/gift-thanks.spec.ts).

import { expect, test, type Page } from "./test";
import { createAccount, createWishlist, db, signIn, uniqueEmail, waitForReact } from "./fixtures";
import { emailsTo } from "./mailbox";

/** Opens the item's "…" menu and picks "Mark as gifted", then fills in the form. */
async function markGifted(page: Page, gift: { name: string; email?: string; note?: string }) {
  const menu = page.getByRole("button", { name: /^More actions for / }).first();
  await waitForReact(menu);
  await menu.click();
  await page.getByRole("menuitem", { name: "Mark as gifted" }).click();
  const dialog = page.getByRole("dialog", { name: /as gifted$/ });
  await dialog.getByRole("textbox", { name: /^From/ }).fill(gift.name);
  if (gift.email) await dialog.getByRole("textbox", { name: /^Their email/ }).fill(gift.email);
  if (gift.note) await dialog.getByRole("textbox", { name: /^Note/ }).fill(gift.note);
  await dialog.getByRole("button", { name: "Mark as gifted" }).click();
  await expect(dialog).toBeHidden();
}

test("an owner marks an item as gifted, says who gave it, and can remove it", async ({ page, browser }) => {
  const owner = await createAccount("Remi Owner");
  const { registry, item } = await createWishlist(owner.id);
  const juneEmail = uniqueEmail("june");

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  await markGifted(page, { name: "June Grandma", email: juneEmail, note: "Opened at the party" });

  // It counts as gifted, with June's name on the item.
  await expect(page.getByText("1 of 1 items gifted")).toBeVisible();
  await expect(page.getByRole("button", { name: "Gifted by June Grandma" })).toBeVisible();

  // Saved as a gift Remi recorded.
  const { data: gift, error } = await db
    .from("purchases")
    .select("id, buyer_name, buyer_email, message, status, quantity, recorded_by")
    .eq("registry_item_id", item.id)
    .single();
  expect(error).toBeNull();
  expect(gift).toMatchObject({
    buyer_name: "June Grandma",
    buyer_email: juneEmail,
    message: "Opened at the party",
    status: "purchased",
    quantity: 1,
    recorded_by: owner.id,
  });

  // Gift Activity says it was marked, not given by a guest.
  await page.goto(`/dashboard/registry/${registry.id}?tab=purchases`);
  await expect(page.getByText("Marked as gifted")).toBeVisible();
  await expect(page.getByText("Opened at the party")).toBeVisible();

  // Guests see it as gifted.
  const visitor = await browser.newContext();
  const guestPage = await visitor.newPage();
  await guestPage.goto(`/r/${registry.slug}`);
  await expect(guestPage.getByText("1 of 1 items gifted")).toBeVisible();
  await visitor.close();

  // Remi removes it from the item's gifts, and the item is open again.
  await page.goto(`/dashboard/registry/${registry.id}`);
  const tag = page.getByRole("button", { name: "Gifted by June Grandma" });
  await waitForReact(tag);
  await tag.click();
  const gifts = page.getByRole("dialog", { name: /^Gifts for / });
  await gifts.getByRole("button", { name: "Change June Grandma's gift" }).click();
  await page.getByRole("menuitem", { name: "Remove gift" }).click();
  // It asks for a typed sentence first.
  const confirm = page.getByRole("dialog", { name: "Remove June Grandma's gift?" });
  await confirm.getByRole("textbox").fill("I want to remove this gift");
  await confirm.getByRole("button", { name: "Remove gift" }).click();
  await expect(confirm).toBeHidden();
  await expect(async () => {
    const { data } = await db.from("purchases").select("status").eq("id", gift!.id).single();
    expect(data?.status).toBe("cancelled");
  }).toPass();
  const { data: itemRow } = await db.from("registry_items").select("quantity_fulfilled").eq("id", item.id).single();
  expect(itemRow?.quantity_fulfilled).toBe(0);

  // June was never emailed.
  expect(await emailsTo(juneEmail)).toHaveLength(0);
});

test("deleting an item with a marked gift emails nobody", async ({ page }) => {
  const owner = await createAccount("Remi Owner");
  const { registry, item } = await createWishlist(owner.id);
  const juneEmail = uniqueEmail("june");

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  await markGifted(page, { name: "June Grandma", email: juneEmail });
  await expect(page.getByRole("button", { name: "Gifted by June Grandma" })).toBeVisible();

  const card = page.getByRole("heading", { name: item.title });
  await card.click();
  const dialog = page.getByRole("dialog", { name: "Edit item" });
  await dialog.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Remove item" }).click();
  const confirm = page.getByRole("dialog", { name: `Delete "${item.title}"?` });
  await confirm.getByRole("button", { name: "Delete item" }).click();
  await expect(page.getByRole("heading", { name: item.title })).toHaveCount(0);
  // The card goes at once, while the delete is still running.
  await expect.poll(async () => (await db.from("registry_items").select("id").eq("id", item.id).maybeSingle()).data).toBeNull();

  // A guest's gift gets a "taken off" email after a delete. June's doesn't:
  // she never gave Regibee her address. The email would go out right after
  // the delete, so a few seconds is long enough to tell.
  await page.waitForTimeout(3000);
  expect(await emailsTo(juneEmail)).toHaveLength(0);
});

test("an item that asks for more than one is marked a few at a time", async ({ page }) => {
  const owner = await createAccount("Remi Owner");
  const { registry, item } = await createWishlist(owner.id);
  await db.from("registry_items").update({ quantity_needed: 3 }).eq("id", item.id);

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  const menu = page.getByRole("button", { name: /^More actions for / }).first();
  await waitForReact(menu);
  await menu.click();
  await page.getByRole("menuitem", { name: "Mark as gifted" }).click();
  const dialog = page.getByRole("dialog", { name: /as gifted$/ });
  // It starts at all that's left.
  await expect(dialog.getByRole("textbox", { name: /^How many/ })).toHaveValue("3");
  await dialog.getByRole("textbox", { name: /^From/ }).fill("June Grandma");
  await dialog.getByRole("textbox", { name: /^How many/ }).fill("2");
  await dialog.getByRole("button", { name: "Mark as gifted" }).click();
  await expect(dialog).toBeHidden();

  await expect(page.getByText("1 of 3 available")).toBeVisible();
  const { data } = await db.from("registry_items").select("quantity_fulfilled").eq("id", item.id).single();
  expect(data?.quantity_fulfilled).toBe(2);
});
