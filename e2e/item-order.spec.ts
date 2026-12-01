// The order of the items on a list. A manager drags an item on their list's
// page to move it, and drops it in another category's section to move it
// there. Guests see the same order under "Default order". A price sort shows
// another order only while it's chosen.

import { expect, test, type Locator, type Page } from "@playwright/test";
import { chooseOption, createAccount, createWishlist, db, signIn, waitForReact } from "./fixtures";

/** Drags one card onto another with the mouse, in small steps, as a person would. */
async function drag(page: Page, from: Locator, to: Locator) {
  await from.scrollIntoViewIfNeeded();
  const start = (await from.boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  // Past the few pixels a click may move, so the drag starts.
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2 + 12, { steps: 4 });
  const end = (await to.boundingBox())!;
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 12 });
  await page.mouse.up();
}

test("a manager drags items into place, and guests see that order", async ({ page }) => {
  const owner = await createAccount("Dana Drag");
  const { registry, item: scarf } = await createWishlist(owner.id);
  const { data: category, error: categoryError } = await db
    .from("categories")
    .insert({ registry_id: registry.id, name: "Books", sort_order: 0 })
    .select("id")
    .single();
  if (categoryError) throw categoryError;
  const { data: more, error } = await db
    .from("registry_items")
    .insert([
      // One insert sends the same columns for every row.
      { registry_id: registry.id, title: "Board game", price: 60, category_id: null, created_at: new Date(Date.now() + 1000).toISOString() },
      { registry_id: registry.id, title: "Novel", price: 15, category_id: category.id, created_at: new Date(Date.now() + 2000).toISOString() },
    ])
    .select("id, title");
  if (error) throw error;
  const game = more.find((row) => row.title === "Board game")!;

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  const card = (title: string) => page.locator("[data-slot=card]").filter({ hasText: title });
  await waitForReact(card("Board game"));

  // Oldest first, until someone moves one.
  await drag(page, card("Board game"), card(scarf.title));
  await expect
    .poll(async () => (await db.from("registries").select("item_order").eq("id", registry.id).single()).data?.item_order?.slice(0, 2))
    .toEqual([game.id, scarf.id]);
  // The drag didn't open the item.
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Dropped in the Books section, the scarf moves to that category.
  await drag(page, card(scarf.title), card("Novel"));
  await expect
    .poll(async () => (await db.from("registry_items").select("category_id").eq("id", scarf.id).single()).data?.category_id)
    .toBe(category.id);

  // A click still opens an item to edit it.
  await card("Board game").getByText("Board game").click();
  await expect(page.getByRole("dialog")).toBeVisible();

  // Guests see Books first (categories keep their own order), then Other.
  // Within Books, the scarf went where it was dropped: before the novel.
  const titles = () =>
    page
      .locator("main")
      .getByText(/^(Board game|Novel|Wool Scarf .*)$/)
      .allTextContents();
  await page.goto(`/r/${registry.slug}`);
  await expect.poll(titles).toEqual([scarf.title, "Novel", "Board game"]);

  // A price sort shows another order while it's on, and the saved one comes back after.
  await chooseOption(page, "Default order", "Price: low to high");
  await expect.poll(titles).toEqual(["Novel", scarf.title, "Board game"]);
  await chooseOption(page, "Price: low to high", "Default order");
  await expect.poll(titles).toEqual([scarf.title, "Novel", "Board game"]);
});
