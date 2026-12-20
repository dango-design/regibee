// A manager can send someone the address of their list's edit page. Anyone who
// doesn't manage the list gets its guest page (guestPathFromEditLink in
// src/lib/list-links.ts), as long as the address has the list's link code.

import type { Browser } from "@playwright/test";
import { expect, test } from "./test";
import { createAccount, createWishlist, db, signIn, SITE_URL, waitForReact } from "./fixtures";

const codeOf = (slug: string) => slug.split("-").pop()!;

async function signedOutPage(browser: Browser) {
  return (await browser.newContext()).newPage();
}

test("an edit link opens the guest page for people who don't manage the list", async ({ page, browser }) => {
  // It opens about 20 pages as three people. On GitHub it takes 35 to 56
  // seconds, and on a slow machine it went past the usual limit of 60.
  test.setTimeout(120_000);
  const owner = await createAccount("Maya Owner");
  const friend = await createAccount("Fay Friend");
  const { registry } = await createWishlist(owner.id);
  const editPath = `/dashboard/registry/${registry.id}`;
  const editUrl = `${SITE_URL}${editPath}?link=${codeOf(registry.slug)}`;
  const guestUrl = `${SITE_URL}/r/${registry.slug}`;

  // The owner's address bar holds the link to copy, on the list's other pages
  // too, and after moving to another tab. The page stays the edit page.
  await signIn(page, owner);
  await page.goto(`${editPath}/settings`);
  await expect(page).toHaveURL(`${SITE_URL}${editPath}/settings?link=${codeOf(registry.slug)}`);
  await page.goto(`${editPath}?tab=purchases`);
  await expect(page).toHaveURL(`${SITE_URL}${editPath}?tab=purchases&link=${codeOf(registry.slug)}`);
  await page.goto(editPath);
  await expect(page).toHaveURL(editUrl);
  await page.reload();
  await expect(page).toHaveURL(editUrl);
  await expect(page.getByRole("button", { name: "Share" }).first()).toBeVisible();

  // Signed out, with a real redirect, so link previews follow it too.
  const stranger = await signedOutPage(browser);
  const redirect = await stranger.request.get(editUrl, { maxRedirects: 0 });
  expect(redirect.status()).toBe(307);
  for (const url of [editUrl, editUrl.replace("?", "/settings?")]) {
    await stranger.goto(url);
    await expect(stranger).toHaveURL(guestUrl);
    await expect(stranger.getByRole("heading", { name: registry.title })).toBeVisible();
  }

  // Signed in as someone else.
  const friendPage = await signedOutPage(browser);
  await signIn(friendPage, friend);
  await friendPage.goto(editUrl);
  await expect(friendPage).toHaveURL(guestUrl);
  await expect(friendPage.getByRole("heading", { name: registry.title })).toBeVisible();
  await expect(friendPage.getByRole("link", { name: "Edit list" })).toHaveCount(0);

  // The id alone doesn't lead to the list's link: guests of another list can
  // see it in a photo's address. A manager's email has no code either, and
  // opens the sign-in page.
  for (const search of ["", "?link=", "?link=wrongcode", "?highlight=1"]) {
    await stranger.goto(`${editPath}${search}`);
    await expect(stranger).toHaveURL(/\/login/);
    await friendPage.goto(`${editPath}${search}`);
    await expect(friendPage.getByRole("heading", { name: registry.title })).toHaveCount(0);
    expect(friendPage.url()).not.toContain("/r/");
  }
});

test("an edit link stops working when the list gets a new link or goes private", async ({ page, browser }) => {
  const owner = await createAccount("Maya Owner");
  const friend = await createAccount("Fay Friend");
  const { registry } = await createWishlist(owner.id);
  const settingsPath = `/dashboard/registry/${registry.id}/settings`;
  const oldUrl = `${SITE_URL}${settingsPath}?link=${codeOf(registry.slug)}`;

  await signIn(page, owner);
  await page.goto(settingsPath);
  await expect(page).toHaveURL(oldUrl);
  const newLink = page.getByRole("button", { name: "Get a new link" });
  await waitForReact(newLink);
  await newLink.click();
  await page.getByRole("button", { name: "Replace link" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The old link no longer works" })).toBeVisible();
  const { data: changed } = await db.from("registries").select("slug").eq("id", registry.id).single();
  const newUrl = `${SITE_URL}${settingsPath}?link=${codeOf(changed!.slug as string)}`;
  expect(newUrl).not.toBe(oldUrl);
  // The address follows the new link without a reload, and the notice stays.
  await expect(page).toHaveURL(newUrl);
  await expect(page.getByRole("status").filter({ hasText: "The old link no longer works" })).toBeVisible();

  const stranger = await signedOutPage(browser);
  const friendPage = await signedOutPage(browser);
  await signIn(friendPage, friend);
  await stranger.goto(oldUrl);
  await expect(stranger).toHaveURL(/\/login/);
  await friendPage.goto(oldUrl);
  await expect(friendPage).toHaveURL(oldUrl);
  await stranger.goto(newUrl);
  await expect(stranger).toHaveURL(`${SITE_URL}/r/${changed!.slug}`);

  await db.from("registries").update({ is_public: false, is_private: true }).eq("id", registry.id);
  await stranger.goto(newUrl);
  await expect(stranger).toHaveURL(/\/login/);
  await friendPage.goto(newUrl);
  await expect(friendPage).toHaveURL(newUrl);
  await expect(friendPage.getByRole("heading", { name: registry.title })).toHaveCount(0);
});

test("a save on the edit page keeps what's open after the address gets its code", async ({ page }) => {
  const owner = await createAccount("Maya Owner");
  const { registry } = await createWishlist(owner.id);
  await signIn(page, owner);
  const settingsPath = `/dashboard/registry/${registry.id}/settings`;
  await page.goto(settingsPath);
  await expect(page).toHaveURL(new RegExp(`\\?link=${codeOf(registry.slug)}$`));
  // Typed words in one field stay while another card saves and the page loads again.
  const title = page.getByRole("textbox", { name: "Title" });
  await waitForReact(title);
  await title.fill("Half typed");
  const changeAccess = page.getByRole("button", { name: "Change who can open it" });
  await changeAccess.click();
  await page.getByRole("dialog").getByRole("radio", { name: /Anyone with the link/ }).click();
  await expect(page.locator("#sharing").getByText("Saved", { exact: true })).toBeVisible();
  await expect(title).toHaveValue("Half typed");
});
