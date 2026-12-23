// A guest suggests an item for a list, and the list's manager adds it from the
// Suggestions Inbox. The item goes on the list once, even when Add is pressed
// again on a page that still shows the suggestion as waiting.

import { expect, test } from "./test";
import { createAccount, createWishlist, db, signIn, uniqueEmail, waitForReact } from "./fixtures";

async function itemsNamed(registryId: string, title: string) {
  const { data, error } = await db
    .from("registry_items")
    .select("title, external_url, price, notes")
    .eq("registry_id", registryId)
    .eq("title", title);
  if (error) throw error;
  return data;
}

async function statusOf(registryId: string) {
  const { data, error } = await db.from("suggestions").select("status").eq("registry_id", registryId).single();
  if (error) throw error;
  return data.status;
}

test("a manager adds an item a guest suggested", async ({ page, browser }) => {
  // It opens several pages the test server may not have built yet. On GitHub it
  // took 58.8 seconds, and the usual limit is 60.
  test.setTimeout(120_000);
  const owner = await createAccount("Maya Ortiz");
  const { registry } = await createWishlist(owner.id);

  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  await guest.goto(`/r/${registry.slug}`);
  const suggest = guest.getByRole("button", { name: "Suggest an item" });
  await waitForReact(suggest);
  await suggest.click();
  const dialog = guest.getByRole("dialog");
  await expect(dialog.getByText("By sending this, you agree to our terms of use.")).toBeVisible();
  await dialog.getByLabel("Item name").fill("Stacking rings");
  await dialog.getByRole("textbox", { name: "Product URL (optional)" }).fill("https://shop.example.com/rings");
  await dialog.getByLabel("Your Name").fill("Aunt Rosa");
  await dialog.getByLabel("Your Email").fill(uniqueEmail("rosa"));
  await dialog.locator('button[type="submit"]').click();
  await expect(guest.getByText("Thank you!")).toBeVisible();
  await guestContext.close();

  await signIn(page, owner);
  const inbox = `/dashboard/registry/${registry.id}?tab=suggestions`;
  await page.goto(inbox);
  // A second tab, opened before the first one adds the item.
  const otherTab = await page.context().newPage();
  await otherTab.goto(inbox);
  const addInOtherTab = otherTab.getByRole("button", { name: "Add to registry" });
  await waitForReact(addInOtherTab);

  const add = page.getByRole("button", { name: "Add to registry" });
  await waitForReact(add);
  await add.click();
  await expect(add).toBeHidden();
  expect(await statusOf(registry.id)).toBe("added");
  const added = [{ title: "Stacking rings", external_url: "https://shop.example.com/rings", price: null, notes: null }];
  expect(await itemsNamed(registry.id, "Stacking rings")).toEqual(added);

  // The other tab still offers it. Adding it there changes nothing.
  await addInOtherTab.click();
  await expect(addInOtherTab).toBeHidden();
  expect(await itemsNamed(registry.id, "Stacking rings")).toEqual(added);

  await page.goto(`/dashboard/registry/${registry.id}`);
  await expect(page.getByText("Stacking rings").first()).toBeVisible();
});
