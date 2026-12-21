// A list's Settings page loads its data on the server (#82), so the first
// response already has it, and a link to a section lands on it (#258).

import { expect, test } from "./test";
import { createAccount, createRegistryWithItem, createWishlist, db, signIn, uniqueId, waitForReact } from "./fixtures";

test("the first response has the list's settings, for its managers only", async ({ browser }) => {
  const owner = await createAccount("Lena Lister");
  const helper = await createAccount("Hugo Helper");
  const stranger = await createAccount("Zed Stranger");
  const { registry } = await createWishlist(owner.id, { settings: { zip_code: "97201" } });
  const { error } = await db.from("registry_managers").insert({ registry_id: registry.id, user_id: helper.id, role: "manager" });
  if (error) throw error;
  const group = `The Listers ${uniqueId()}`;
  await db.from("groups").insert({ owner_id: owner.id, name: group });

  const settingsFor = async (account: { email: string; password: string }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await signIn(page, account);
    // The HTML alone, before any of the page's scripts run.
    const html = await (await page.request.get(`/dashboard/registry/${registry.id}/settings`)).text();
    await page.goto(`/dashboard/registry/${registry.id}/settings`);
    return { html, page, close: () => context.close() };
  };

  const owners = await settingsFor(owner);
  for (const text of [registry.title, "97201", "Hugo Helper", group]) expect(owners.html).toContain(text);
  await expect(owners.page.getByRole("checkbox", { name: new RegExp(group) })).toBeAttached();
  await owners.close();

  // A co-manager gets the page without the owner's groups.
  const helpers = await settingsFor(helper);
  expect(helpers.html).toContain(registry.title);
  expect(helpers.html).not.toContain(group);
  await expect(helpers.page.getByRole("textbox", { name: "Title" })).toHaveValue(registry.title);
  await helpers.close();

  // The list is public, but its settings aren't.
  const strangers = await settingsFor(stranger);
  expect(strangers.html).not.toContain("97201");
  expect(strangers.html).not.toContain("Hugo Helper");
  await expect(strangers.page.getByRole("textbox", { name: "Title" })).toHaveCount(0);
  await strangers.close();
});

test("changes show at once, and are still there after a reload", async ({ page }) => {
  const owner = await createAccount("Lena Lister");
  const { registry } = await createWishlist(owner.id);
  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}/settings`);

  const category = page.getByPlaceholder("New category name");
  await waitForReact(category);
  await category.fill("Kitchen");
  await page.getByRole("button", { name: "Add category" }).click();
  await expect(page.getByRole("button", { name: "More actions for Kitchen" })).toBeVisible();

  const invited = `co-${uniqueId()}@example.com`;
  await page.getByPlaceholder("coparent@example.com").fill(invited);
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect(page.getByText(invited)).toBeVisible();

  const title = page.getByRole("textbox", { name: "Title" });
  await title.fill("Lena's New Year List");
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Saved", exact: true })).toBeVisible();

  await page.reload();
  await expect(title).toHaveValue("Lena's New Year List");
  await expect(page.getByRole("button", { name: "More actions for Kitchen" })).toBeVisible();
  await expect(page.getByText(invited)).toBeVisible();
});

test("a link to a section lands on it, with groups above it", async ({ page }) => {
  const { owner, registry } = await createRegistryWithItem();
  await db.from("groups").insert(Array.from({ length: 8 }, (_, i) => ({ owner_id: owner.id, name: `Group ${i + 1}` })));
  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}/settings#store-registries`);

  const section = page.locator("#store-registries");
  await expect(section).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Group 8/ })).toBeAttached();
  // Its top sits just under the bar, where its scroll margin puts it.
  await expect
    .poll(() =>
      section.evaluate((el) => Math.abs(el.getBoundingClientRect().top - parseFloat(getComputedStyle(el).scrollMarginTop))),
    )
    .toBeLessThan(5);
});

test("a new wishlist is for its owner by first name, and \"me\" asks to use that name", async ({ page }) => {
  const owner = await createAccount("Cora Carol");
  await signIn(page, owner);
  await page.goto("/dashboard/registry/new?type=personal");
  const christmas = page.getByRole("button", { name: "Christmas", exact: true });
  await waitForReact(christmas);
  await christmas.click();
  await page.getByRole("textbox", { name: /Registry name/ }).fill(`Cora's list ${uniqueId()}`);
  await page.getByRole("button", { name: /^Create/ }).click();
  await page.waitForURL(/\/dashboard\/registry\/[0-9a-f-]{36}/);
  const id = page.url().match(/registry\/([0-9a-f-]{36})/)![1];
  const savedName = async () =>
    (await db.from("registries").select("honoree_names").eq("id", id).single()).data?.honoree_names;
  expect(await savedName()).toBe("Cora");

  await page.goto(`/dashboard/registry/${id}/settings`);
  const change = page.getByRole("button", { name: "Change who it's for" });
  await waitForReact(change);
  // The row: its label, the name and the Change button.
  const row = change.locator("..");
  await expect(row).toContainText("Cora");

  // "me" asks first. Go back keeps what was typed.
  await change.click();
  const dialog = page.getByRole("dialog");
  const field = dialog.getByRole("textbox", { name: "Who it's for" });
  await field.fill("Me!");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("We'll use your name")).toBeVisible();
  await dialog.getByRole("button", { name: "Go back" }).click();
  await expect(field).toHaveValue("Me!");
  await dialog.getByRole("button", { name: "Save" }).click();
  await dialog.getByRole("button", { name: 'Use "Cora"' }).click();
  await expect(dialog).toBeHidden();
  expect(await savedName()).toBe("Cora");

  // Their whole name, or another name, saves as typed, and an empty one goes
  // back to the owner's first name.
  await change.click();
  await field.fill("Cora Carol");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toContainText("Cora Carol");
  expect(await savedName()).toBe("Cora Carol");
  await change.click();
  await field.fill("Maya");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toContainText("Maya");
  expect(await savedName()).toBe("Maya");
  await change.click();
  await field.fill("");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toContainText("Cora");
  expect(await savedName()).toBe("Cora");
});
