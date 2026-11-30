// A list's manager can delete a guest's suggestion from the Suggestions Inbox.
// It's rare, so it sits in the card's "…" menu and asks first.

import { expect, test } from "@playwright/test";
import { createRegistryWithItem, db, signIn, waitForReact } from "./fixtures";

test("a manager deletes a suggestion from its card's menu", async ({ page }) => {
  const { owner, registry } = await createRegistryWithItem();
  const { data: suggestion, error } = await db
    .from("suggestions")
    .insert({ registry_id: registry.id, title: "Wooden stacking rings", suggested_by_name: "Aunt Rosa" })
    .select("id")
    .single();
  if (error) throw error;

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}?tab=suggestions`);
  const menu = page.getByRole("button", { name: "More actions for Wooden stacking rings" });
  await waitForReact(menu);
  await menu.click();
  await page.getByRole("menuitem", { name: "Delete suggestion" }).click();

  const dialog = page.getByRole("dialog", { name: "Delete this suggestion?" });
  await expect(dialog.getByText("To say no, decline it instead.")).toBeVisible();
  await dialog.getByRole("button", { name: "Delete" }).click();

  await expect(page.getByText("No suggestions yet.")).toBeVisible();
  const { data: left } = await db.from("suggestions").select("id").eq("id", suggestion.id);
  expect(left).toEqual([]);
});
