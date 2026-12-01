// The "Finish setting up" card on a list's page (src/lib/list-setup.ts), and
// the zip code an item dialog asks for when an item is marked as bought on a
// list with none (src/components/tax-zip-prompt.tsx).

import { expect, test } from "@playwright/test";
import { createAccount, createWishlist, db, signIn, waitForReact } from "./fixtures";

async function settingsOf(registryId: string) {
  const { data, error } = await db.from("registries").select("settings").eq("id", registryId).single();
  if (error) throw error;
  return (data.settings ?? {}) as Record<string, unknown>;
}

test("marking an item as bought asks for a zip code, and the setup card follows along", async ({ page }) => {
  const owner = await createAccount("Sana Owner");
  const { registry } = await createWishlist(owner.id);

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);

  // One item, and nothing else done yet.
  const card = page.getByRole("region", { name: /Finish setting up/ });
  await expect(card).toContainText("1 of 4");

  // "Show me" opens the first item, on what the guest options mean.
  const showMe = card.getByRole("button", { name: "Show me" });
  await waitForReact(showMe);
  await showMe.click();
  const dialog = page.getByRole("dialog", { name: "Edit item" });
  await expect(dialog.getByText("Guests can pay you back instead.")).toBeVisible();

  // Marked as bought on a list with no zip code, it asks for one and saves it to the list.
  const zip = dialog.getByRole("textbox", { name: /Zip code, to add sales tax/ });
  await expect(zip).toBeHidden();
  await dialog.getByRole("button", { name: "Already bought" }).click();
  await zip.fill("94110");
  await expect(zip).toBeHidden();
  // The item's $40 price gets the estimated tax, with the price before it shown underneath.
  await expect(dialog.getByText(/\$40\.00 \+ ~\d+\.\d% tax/)).toBeVisible();
  expect(await settingsOf(registry.id)).toMatchObject({ zip_code: "94110", tax_enabled: true });

  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await expect(card).toContainText("2 of 4");

  // Hiding the card hides it for good.
  await card.getByRole("button", { name: "Hide setup steps" }).click();
  await expect(card).toBeHidden();
  await expect.poll(async () => (await settingsOf(registry.id)).setup_dismissed).toBe(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: registry.title })).toBeVisible();
  await expect(card).toBeHidden();
});
