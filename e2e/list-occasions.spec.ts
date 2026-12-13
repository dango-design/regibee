// The occasion a list is made for only sets how it starts. After that it's a
// wishlist like any other ("List occasions" in .claude/rules/lists.md).

import { expect, test } from "@playwright/test";
import { createAccount, createWishlist, db, signIn, uniqueId, waitForReact } from "./fixtures";

test("a list made for Christmas starts with a Christmas header, and is called a wishlist", async ({ page }) => {
  const owner = await createAccount("Cora Carol");
  const title = `Cora's list ${uniqueId()}`;
  await signIn(page, owner);
  await page.goto("/dashboard/registry/new?type=personal");
  const christmas = page.getByRole("button", { name: "Christmas", exact: true });
  await waitForReact(christmas);
  await christmas.click();
  await page.getByRole("textbox", { name: /Registry name/ }).fill(title);
  await page.getByRole("button", { name: /^Create/ }).click();
  await page.waitForURL(/\/dashboard\/registry\/[0-9a-f-]{36}/);
  const id = page.url().match(/registry\/([0-9a-f-]{36})/)![1];

  const { data: list } = await db.from("registries").select("event_type, settings").eq("id", id).single();
  expect(list).toMatchObject({ event_type: "christmas", settings: { header: { color: "mint", pattern: "holiday" } } });

  await expect(page.getByText("Wishlist · 0 items")).toBeVisible();
  await page.goto(`/dashboard/registry/${id}/settings`);
  await expect(page.getByRole("heading", { level: 1, name: "Wishlist settings" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete wishlist" })).toBeVisible();
});

test("a Christmas wishlist counts as your own on the Saved tab, in your own order", async ({ page }) => {
  const owner = await createAccount("Sage Saver");
  const { registry: older } = await createWishlist(owner.id);
  const { registry: newer } = await createWishlist(owner.id);
  const { error } = await db.from("profiles").update({ list_order: [older.id, newer.id] }).eq("id", owner.id);
  if (error) throw error;

  await signIn(page, owner);
  await page.goto("/dashboard/saved");
  const save = page.getByRole("button", { name: "Save an item" });
  await waitForReact(save);
  // They already have a wishlist, so nothing asks them to start one.
  await expect(page.getByRole("heading", { name: "Start your wishlist" })).toHaveCount(0);
  // New things go to the first list in their order, not the newest one.
  await save.click();
  await expect(page.getByRole("dialog").getByRole("button", { name: /Save to/ })).toContainText(older.title);
});
