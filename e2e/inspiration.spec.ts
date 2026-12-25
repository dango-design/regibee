// Inspiration: links and notes someone saves to come back to, where only they
// can see them. An owner saves a note, shares a reel from a phone, shares it
// again, edits, deletes, and adds a product to a wishlist without the video
// going along. Another account can't read any of it, even with the anon key.

import { createClient } from "@supabase/supabase-js";
import { expect, test } from "./test";
import { createAccount, createWishlist, db, signIn, waitForReact } from "./fixtures";
import { localSupabase } from "./local-supabase";

const REEL = "https://www.instagram.com/reel/abc123/";

test("an owner saves inspiration, and nobody else can see it", async ({ page }) => {
  const owner = await createAccount("Remi Owner");
  const { registry: list, item } = await createWishlist(owner.id);
  await signIn(page, owner);

  // ── A note on its own is enough ──
  await page.goto("/dashboard/saved/inspiration");
  await expect(page.getByRole("link", { name: "Inspiration" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Nothing saved yet" })).toBeVisible();
  const saveButton = page.getByRole("button", { name: "Save inspiration" });
  await waitForReact(saveButton);
  await saveButton.click();
  let dialog = page.getByRole("dialog", { name: "Save inspiration" });
  await dialog.getByLabel("Note (optional)").fill("Green kitchen with brass handles");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  const saves = page.getByRole("list", { name: "Inspiration" }).getByRole("listitem");
  await expect(saves).toHaveCount(1);
  await expect(saves.first()).toContainText("Green kitchen with brass handles");

  // ── Share a reel from a phone, then the same one again ──
  const shared = new URLSearchParams({ text: REEL });
  for (const already of [false, true]) {
    await page.goto(`/share?${shared}`);
    await page.getByRole("link", { name: /Save to Inspiration/ }).click();
    await page.waitForURL(/\/dashboard\/saved\/inspiration$/);
    dialog = page.getByRole("dialog", { name: "Save inspiration" });
    await expect(dialog.getByLabel("Link")).toHaveValue(REEL);
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog).toBeHidden();
    if (already) await expect(page.getByText("You saved that one before.")).toBeVisible();
    await expect(saves).toHaveCount(2);
  }
  await expect(page.getByRole("link", { name: /^Instagram/ })).toHaveAttribute("href", REEL);

  // ── Edit it ──
  await page.getByRole("button", { name: /^Edit Instagram/ }).click();
  dialog = page.getByRole("dialog", { name: "Edit inspiration" });
  await dialog.getByLabel("Name (optional)").fill("Reading corner");
  await dialog.getByLabel("Note (optional)").fill("The lamp at the end");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("link", { name: /Reading corner/ })).toBeVisible();
  await expect(page.getByText("The lamp at the end")).toBeVisible();

  // ── Add a product from it: the form is empty, and only the product is saved ──
  await page.getByRole("button", { name: /Add to a wishlist: a product from Reading corner/ }).click();
  const add = page.getByRole("dialog");
  await expect(add).toBeVisible();
  for (const field of await add.getByRole("textbox").all()) {
    const value = await field.inputValue();
    expect(value).not.toContain("instagram");
    expect(value).not.toContain("lamp at the end");
  }
  await page.keyboard.press("Escape");
  await expect(add).toBeHidden();
  const { data: items } = await db.from("registry_items").select("title").eq("registry_id", list.id);
  expect(items).toEqual([{ title: item.title }]);

  // ── Delete ──
  await page.getByRole("button", { name: "Edit Reading corner" }).click();
  dialog = page.getByRole("dialog", { name: "Edit inspiration" });
  await dialog.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await dialog.getByRole("button", { name: "Delete it" }).click();
  await expect(dialog).toBeHidden();
  await expect(saves).toHaveCount(1);

  // ── Nobody else can read them, with the key the browser has ──
  const { data: rows } = await db.from("inspirations").select("url, note").eq("owner_id", owner.id);
  expect(rows).toEqual([{ url: null, note: "Green kitchen with brass handles" }]);
  const other = await createAccount("Nosy Neighbor");
  const client = () =>
    createClient(localSupabase().apiUrl, localSupabase().anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  const asOther = client();
  const { error: signInError } = await asOther.auth.signInWithPassword({ email: other.email, password: other.password });
  expect(signInError).toBeNull();
  const { data: seen, error: readError } = await asOther.from("inspirations").select("id").eq("owner_id", owner.id);
  expect(readError).toBeNull();
  expect(seen).toEqual([]);
  const { error: anonError } = await client().from("inspirations").select("id");
  expect(anonError).not.toBeNull();
});
