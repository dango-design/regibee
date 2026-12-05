// Leaving an edit page with changes that aren't saved asks first, by a link
// or by the browser's Back button (src/components/unsaved-changes-warning.tsx).
// The edit event page uses the same hook; its Storybook story covers links.

import { expect, test, type Page } from "@playwright/test";
import { createAccount, createWishlist, db, signIn, waitForReact } from "./fixtures";

function leaveDialog(page: Page) {
  return page.getByRole("dialog", { name: "Leave without saving?" });
}

test("a list's Settings page asks before a link or Back leaves unsaved text", async ({ page }) => {
  const owner = await createAccount("Lena Lister");
  const { registry } = await createWishlist(owner.id);
  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  await page.goto(`/dashboard/registry/${registry.id}/settings`);

  const title = page.getByRole("textbox", { name: "Title" });
  await expect(title).toHaveValue(registry.title);
  // Text typed before React takes over the page is cleared.
  await waitForReact(title);
  await title.fill("Lena's New Year List");

  // A link asks. Keep editing stays, with the text.
  await page.getByRole("link", { name: "Back to list" }).click();
  await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();
  await expect(leaveDialog(page)).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`/settings$`));
  await expect(title).toHaveValue("Lena's New Year List");

  // So does Back, which keeps the page and the text too.
  await page.goBack();
  await expect(leaveDialog(page)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/settings$`));
  await expect(title).toHaveValue("Lena's New Year List");
  await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();

  // After saving, one Back leaves without asking.
  // The button says "Saved" once the page has heard back. Until then the text
  // still counts as unsaved, and Back would ask.
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();
  const { data: saved } = await db.from("registries").select("title").eq("id", registry.id).single();
  expect(saved?.title).toBe("Lena's New Year List");
  await page.goBack();
  await page.waitForURL(new RegExp(`/dashboard/registry/${registry.id}$`));
  await expect(leaveDialog(page)).toBeHidden();
});

test("the Account page asks before Back leaves an unsaved name, and Leave goes back", async ({ page }) => {
  const person = await createAccount("Ada Account");
  await signIn(page, person);
  await page.goto("/dashboard/account");

  const name = page.getByRole("textbox", { name: "Name" });
  await expect(name).toHaveValue("Ada Account");
  await waitForReact(name);
  await name.fill("Ada Lovelace");

  await page.goBack();
  await leaveDialog(page).getByRole("button", { name: "Leave" }).click();
  await page.waitForURL(/\/dashboard$/);
  const { data: profile } = await db.from("profiles").select("full_name").eq("id", person.id).single();
  expect(profile?.full_name).toBe("Ada Account");
});

test("a group's page asks before a link leaves a person typed but not added", async ({ page }) => {
  const owner = await createAccount("Gus Grouper");
  const { data: group, error } = await db
    .from("groups")
    .insert({ owner_id: owner.id, name: "Book club" })
    .select("id")
    .single();
  if (error) throw error;
  await signIn(page, owner);
  // The dev server builds a page the first time it's opened, which can take
  // longer than the app's own move to it allows. Open Events once first.
  await page.request.get("/dashboard/events");
  await page.goto(`/dashboard/groups/${group.id}`);

  const newName = page.getByRole("textbox", { name: "Name", exact: true });
  await waitForReact(newName);
  await newName.fill("Dee");

  await page.getByRole("link", { name: "Events" }).first().click();
  await expect(leaveDialog(page)).toBeVisible();
  await leaveDialog(page).getByRole("button", { name: "Leave" }).click();
  await page.waitForURL(/\/dashboard\/events$/);
});
