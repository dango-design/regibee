// A button that holds a link (src/components/ui/button.tsx) moves to the next
// page inside the app, like any other Next.js link, instead of loading the
// whole site again. So does a link in a menu. On a page that asks about unsaved changes
// (src/components/unsaved-changes-warning.tsx), it does so only once.

import { expect, test, type Page } from "./test";
import { createAccount, createWishlist, signIn, waitForReact } from "./fixtures";

/** Marks the page's window. The mark is gone once the browser loads a new document. */
async function markDocument(page: Page) {
  await page.evaluate(() => {
    (window as unknown as { sameDocument?: boolean }).sameDocument = true;
  });
}

function isSameDocument(page: Page) {
  return page.evaluate(() => (window as unknown as { sameDocument?: boolean }).sameDocument === true);
}

test("a link button opens the next page without loading the site again", async ({ page, context }) => {
  const person = await createAccount("Bea Button");
  await signIn(page, person);
  await page.goto("/dashboard/account");

  const back = page.getByRole("link", { name: "Back to dashboard" });
  await waitForReact(back);
  await markDocument(page);

  // With Command or Control held, the link opens in a new tab and this page stays.
  const newTab = context.waitForEvent("page");
  await back.click({ modifiers: ["ControlOrMeta"] });
  await (await newTab).waitForURL(/\/dashboard$/);
  await expect(page).toHaveURL(/\/dashboard\/account$/);

  await back.click();
  await page.waitForURL(/\/dashboard$/);
  expect(await isSameDocument(page)).toBe(true);

  // It's one step in the browser's history.
  await page.goBack();
  await page.waitForURL(/\/dashboard\/account$/);
});

test("after saving a list's settings, Back to list adds the list to the history once", async ({ page }) => {
  const owner = await createAccount("Sol Settings");
  const { registry } = await createWishlist(owner.id);
  const settingsUrl = new RegExp(`/dashboard/registry/${registry.id}/settings(\\?|$)`);
  const listUrl = new RegExp(`/dashboard/registry/${registry.id}(\\?|$)`);
  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  await page.goto(`/dashboard/registry/${registry.id}/settings`);

  const title = page.getByRole("textbox", { name: "Title" });
  await expect(title).toHaveValue(registry.title);
  await waitForReact(title);
  await title.fill("Sol's New Title");
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();

  // Hold the list page's answer back, so the settings page is still there well
  // after the click. React Aria clicks a link a second time when 80 ms have
  // passed and it hasn't heard of the first click.
  await page.route(`**/dashboard/registry/${registry.id}?*`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  await markDocument(page);
  const historyLength = await page.evaluate(() => window.history.length);

  await page.getByRole("link", { name: "Back to list" }).click();
  await page.waitForURL(listUrl);
  await expect(page.getByRole("heading", { level: 1, name: "Sol's New Title" })).toBeVisible();
  expect(await isSameDocument(page)).toBe(true);
  // The list takes the place of the entry the settings page added for itself.
  expect(await page.evaluate(() => window.history.length)).toBe(historyLength);

  // So one Back leaves the list.
  await page.goBack();
  await page.waitForURL(settingsUrl);
  await expect(title).toHaveValue("Sol's New Title");
});

test("a link in a list's menus opens the page without loading the site again", async ({ page }) => {
  const owner = await createAccount("Mo Menu");
  const { registry } = await createWishlist(owner.id);
  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);

  const more = page.getByRole("button", { name: "More", exact: true });
  await waitForReact(more);
  await markDocument(page);
  await more.click();
  await page.getByRole("menuitem", { name: "Settings" }).click();
  await page.waitForURL(new RegExp(`/dashboard/registry/${registry.id}/settings(\\?|$)`));
  expect(await isSameDocument(page)).toBe(true);

  // On a phone, the buttons above the items are in a menu. Only the demo has
  // a link there.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/demo/dashboard/registry/baby");
  const moreActions = page.getByRole("button", { name: "More actions" }).first();
  await waitForReact(moreActions);
  await markDocument(page);
  await moreActions.click();
  await page.getByRole("menuitem", { name: "Checklist" }).click();
  await page.waitForURL(/\/demo\/dashboard\/registry\/baby\/checklist$/);
  expect(await isSameDocument(page)).toBe(true);
});
