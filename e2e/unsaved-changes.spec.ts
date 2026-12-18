// Leaving an edit page with changes that aren't saved asks first, by a link
// or by the browser's Back button (src/components/unsaved-changes-warning.tsx).
// The edit event page uses the same hook; its Storybook story covers links.
// So do the forms for a new event, a new list and the New picker, once
// something has been typed.

import { expect, test, type Page } from "./test";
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
  await expect(page).toHaveURL(new RegExp(`/settings(\\?|$)`));
  await expect(title).toHaveValue("Lena's New Year List");

  // So does Back, which keeps the page and the text too.
  await page.goBack();
  await expect(leaveDialog(page)).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/settings(\\?|$)`));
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
  await page.waitForURL(new RegExp(`/dashboard/registry/${registry.id}(\\?|$)`));
  await expect(leaveDialog(page)).toBeHidden();
});

test("the Account page asks before Back leaves an unsaved name, and Leave goes back", async ({ page }) => {
  const person = await createAccount("Ada Account");
  await signIn(page, person);
  await page.goto("/dashboard/account");

  // Not the address's "Name (optional)". The * marks a required field.
  const name = page.getByRole("textbox", { name: "Name *", exact: true });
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

test("the new event form asks once a name is typed, and creating moves on without asking", async ({ page }) => {
  const host = await createAccount("Nina Newevent");
  await signIn(page, host);
  await page.goto("/dashboard/events");
  await page.goto("/dashboard/events/new");

  // Picking an occasion alone doesn't ask. A click that lands before the
  // page's scripts have loaded does nothing, so it's tried again.
  await expect(async () => {
    await page.getByRole("button", { name: "Birthday", exact: true }).click();
    await expect(page.getByRole("button", { name: /Name and date/, expanded: true })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.goBack();
  await page.waitForURL(/\/dashboard\/events$/);
  await expect(leaveDialog(page)).toBeHidden();

  await page.goto("/dashboard/events/new");
  await expect(async () => {
    await page.getByRole("button", { name: "Birthday", exact: true }).click();
    await expect(page.getByRole("button", { name: /Name and date/, expanded: true })).toBeVisible({ timeout: 1000 });
  }).toPass();
  const name = page.getByLabel("Event name");
  await name.fill("Nina's 40th");

  // A link asks. Keep editing stays, with the name.
  await page.locator('a[href="/dashboard/events"]').first().click();
  await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();
  await expect(leaveDialog(page)).toBeHidden();
  await expect(page).toHaveURL(/\/dashboard\/events\/new$/);
  await expect(name).toHaveValue("Nina's 40th");

  // So does Back, which keeps the page and the name too.
  await page.goBack();
  await expect(leaveDialog(page)).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard\/events\/new$/);
  await expect(name).toHaveValue("Nina's 40th");
  await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();

  // Creating moves on without asking, and leaves no extra history entry:
  // one Back goes to the form.
  await page.getByRole("button", { name: "Create event" }).click();
  await page.waitForURL(/\/dashboard\/events\/[0-9a-f-]{36}$/);
  await expect(leaveDialog(page)).toBeHidden();
  const { data: event } = await db.from("events").select("title").eq("owner_id", host.id).single();
  expect(event?.title).toBe("Nina's 40th");
  await page.goBack();
  await page.waitForURL(/\/dashboard\/events\/new$/);
  await expect(leaveDialog(page)).toBeHidden();
});

test("the new list form asks once a name is typed, and creating moves on without asking", async ({ page }) => {
  const owner = await createAccount("Lou Newlist");
  await signIn(page, owner);
  await page.goto("/dashboard");
  await page.goto("/dashboard/registry/new?type=baby");
  await waitForReact(page.locator("form"));

  const name = page.getByLabel("Registry name");
  await expect(async () => {
    if (!(await name.isVisible())) await page.getByRole("button", { name: /Name and date/ }).click();
    await expect(name).toBeVisible({ timeout: 1000 });
  }).toPass();
  await name.fill("Lou's Baby Registry");

  // A link asks. Keep editing stays, with the name.
  await page.locator('a[href="/dashboard"]').first().click();
  await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();
  await expect(leaveDialog(page)).toBeHidden();
  await expect(page).toHaveURL(/\/dashboard\/registry\/new\?type=baby$/);
  await expect(name).toHaveValue("Lou's Baby Registry");

  // So does Back, which keeps the page and the name too.
  await page.goBack();
  await expect(leaveDialog(page)).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard\/registry\/new\?type=baby$/);
  await expect(name).toHaveValue("Lou's Baby Registry");
  await leaveDialog(page).getByRole("button", { name: "Keep editing" }).click();

  // Creating moves on without asking, and leaves no extra history entry:
  // one Back goes to the form.
  await page.getByRole("button", { name: "Create registry" }).click();
  await page.waitForURL(/\/dashboard\/registry\/[0-9a-f-]{36}$/);
  await expect(leaveDialog(page)).toBeHidden();
  const { data: registry } = await db.from("registries").select("title").eq("owner_id", owner.id).single();
  expect(registry?.title).toBe("Lou's Baby Registry");
  await page.goBack();
  await page.waitForURL(/\/dashboard\/registry\/new\?type=baby$/);
  await expect(leaveDialog(page)).toBeHidden();
});

test("the New picker asks before Back leaves a typed name, and Leave goes back", async ({ page }) => {
  const host = await createAccount("Pia Picker");
  await signIn(page, host);
  await page.goto("/dashboard");
  await page.goto("/dashboard/new");

  await expect(async () => {
    await page.getByRole("button", { name: "Baby shower", exact: true }).click();
    await expect(page.getByLabel("Their name")).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.getByLabel("Their name").fill("Remi");

  await page.goBack();
  await expect(leaveDialog(page)).toBeVisible();
  await expect(page.getByLabel("Their name")).toHaveValue("Remi");
  await leaveDialog(page).getByRole("button", { name: "Leave" }).click();
  await page.waitForURL(/\/dashboard$/);
});
