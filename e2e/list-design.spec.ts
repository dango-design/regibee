// A list's design (src/lib/list-design.ts): a manager picks it in the designer
// on the list's page, with a preview at a phone's and a computer's size, and
// guests see it.

import { expect, test, type Page } from "./test";
import { createAccount, createWishlist, db, signIn, waitForReact } from "./fixtures";

async function settingsOf(registryId: string) {
  const { data, error } = await db.from("registries").select("settings, photo_url").eq("id", registryId).single();
  if (error) throw error;
  return data as { settings: Record<string, unknown>; photo_url: string | null };
}

async function openDesigner(page: Page, registryId: string) {
  await page.goto(`/dashboard/registry/${registryId}`);
  const button = page.getByRole("button", { name: "Design", exact: true });
  await waitForReact(button);
  await button.click();
  return page.getByRole("dialog");
}

test("a co-manager picks a scene, previews it at both sizes, and guests see it", async ({ page, browser }) => {
  const owner = await createAccount("Lena Lister");
  const helper = await createAccount("Hugo Helper");
  const { registry, item } = await createWishlist(owner.id);
  const { error } = await db.from("registry_managers").insert({ registry_id: registry.id, user_id: helper.id, role: "manager" });
  if (error) throw error;

  await signIn(page, helper);
  const designer = await openDesigner(page, registry.id);
  const preview = page.frameLocator('iframe[title="Preview"]');

  // On a wide window the preview starts at a computer's size. Its own window
  // is that wide, so the page lays itself out as it would on one.
  await expect(preview.getByRole("heading", { name: registry.title, includeHidden: true })).toBeAttached();
  await expect(preview.getByText(item.title)).toBeAttached();
  expect(await page.locator('iframe[title="Preview"]').evaluate((frame: HTMLIFrameElement) => frame.contentWindow!.innerWidth)).toBe(1280);
  await designer.getByRole("button", { name: "Phone" }).click();
  await expect
    .poll(() => page.locator('iframe[title="Preview"]').evaluate((frame: HTMLIFrameElement) => frame.contentWindow!.innerWidth))
    .toBe(390);

  await designer.getByRole("button", { name: /See all \d+ designs/ }).click();
  await designer.getByRole("button", { name: "All", exact: true }).click();
  await designer.getByRole("button", { name: "Cabin in the snow" }).click();
  await expect(preview.locator('img[src*="painted-winter-tall"]')).toBeAttached();
  await designer.getByRole("button", { name: "Done" }).click();
  await expect(designer).toHaveCount(0);

  // The design is saved, with a header like it for the phone app, and the
  // list's other settings stay.
  const { settings } = await settingsOf(registry.id);
  expect(settings.design).toMatchObject({ scene: "painted-winter", cover: "none" });
  expect(settings.header).toMatchObject({ pattern: "snowflakes" });
  expect(settings.shipping_address).toBe(registry.settings.shipping_address);
  // The managers' page has the scene across its top.
  await expect(page.locator('img[src*="painted-winter-wide"]')).toBeAttached();

  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/r/${registry.slug}`);
  await expect(guest.getByRole("heading", { name: registry.title, level: 1 })).toBeVisible();
  await expect(guest.locator('img[src*="painted-winter-wide"]')).toBeVisible();
  // The picture in the link's preview is the scene, which is drawn as a JPEG.
  const linkImage = await guest.locator('meta[property="og:image"]').getAttribute("content");
  const picture = new URL(linkImage!);
  const response = await guest.request.get(picture.pathname + picture.search);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("image/jpeg");
  // So is the list's card, for its managers.
  await page.goto("/dashboard/lists");
  await expect(page.locator('img[src*="painted-winter-wide"]')).toBeVisible();
  // Giving a gift works as before.
  const gift = guest.getByRole("button", { name: /Gift this/ });
  await waitForReact(gift);
  await gift.click();
  await expect(guest.getByRole("dialog")).toBeVisible();
  await guest.context().close();
});

test("the X throws the changes away, after asking", async ({ page }) => {
  const owner = await createAccount("Lena Lister");
  const { registry } = await createWishlist(owner.id);
  await signIn(page, owner);
  const designer = await openDesigner(page, registry.id);
  await designer.getByRole("button", { name: "Balloon morning" }).click();
  await designer.getByRole("button", { name: "Close without saving" }).click();
  await page.getByRole("button", { name: "Leave" }).click();
  await expect(designer).toHaveCount(0);
  expect((await settingsOf(registry.id)).settings.design).toBeUndefined();
});

test("a photo added in the designer goes behind the whole page", async ({ page, browser }) => {
  const owner = await createAccount("Lena Lister");
  const { registry } = await createWishlist(owner.id);
  await signIn(page, owner);
  const designer = await openDesigner(page, registry.id);

  const jpeg = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(800, 600);
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#3b82f6";
    context.fillRect(0, 0, 800, 600);
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/jpeg" })).arrayBuffer());
    return Array.from(bytes);
  });
  await designer.locator('input[type="file"]').setInputFiles({ name: "us.jpg", mimeType: "image/jpeg", buffer: Buffer.from(jpeg) });
  await designer.getByRole("button", { name: /^Photo: In a frame/ }).click();
  await expect(designer.getByRole("img", { name: "Your photo" })).toBeVisible();
  // Nothing is saved until Done.
  expect((await settingsOf(registry.id)).photo_url).toBeNull();

  // The photo is one of the designs.
  const designs = designer.getByRole("group", { name: "Designs" });
  await designs.getByRole("button", { name: "Your photo" }).click();
  await expect(designer.getByRole("button", { name: /^Background: Your photo/ })).toBeVisible();
  await designer.getByRole("button", { name: "Done" }).click();
  await expect(designer).toHaveCount(0);

  const { settings, photo_url } = await settingsOf(registry.id);
  expect(photo_url).toContain(`/registry-photos/${registry.id}/`);
  expect(settings.design).toMatchObject({ photo_placement: "behind" });
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/r/${registry.slug}`);
  await expect(guest.locator(`img[src="${photo_url}"]`).last()).toBeVisible();
  await guest.context().close();
});

test("the preview gives away nothing to an owner whose gifts are hidden", async ({ page }) => {
  const owner = await createAccount("Lena Lister");
  const { registry, item } = await createWishlist(owner.id, { settings: { hide_reservations: true } });
  const { error } = await db.from("registry_items").update({ quantity_fulfilled: 1 }).eq("id", item.id);
  if (error) throw error;
  await signIn(page, owner);
  await openDesigner(page, registry.id);
  const preview = page.frameLocator('iframe[title="Preview"]');
  await expect(preview.getByText("0 of 1 items gifted")).toBeAttached();
  await expect(preview.getByText("Gifted", { exact: true })).toHaveCount(0);
});

test("a wishlist's icon in the preview is the one guests get", async ({ page, browser }) => {
  const owner = await createAccount("Lena Lister");
  // Christmas trees give a tree, and confetti a party popper (PATTERN_LIST_ICONS in src/lib/list-headers.ts).
  const { registry } = await createWishlist(owner.id, { settings: { header: { color: "mint", pattern: "holiday" } } });
  await signIn(page, owner);
  const designer = await openDesigner(page, registry.id);
  await designer.getByRole("button", { name: /See all \d+ designs/ }).click();
  await designer.getByRole("button", { name: "All", exact: true }).click();
  await designer.getByRole("button", { name: "Confetti", exact: true }).click();
  const preview = page.frameLocator('iframe[title="Preview"]');
  await expect(preview.locator("svg.lucide-party-popper")).toBeAttached();
  await expect(preview.locator("svg.lucide-tree-pine")).toHaveCount(0);
  await designer.getByRole("button", { name: "Done" }).click();
  await expect(designer).toHaveCount(0);

  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/r/${registry.slug}`);
  await expect(guest.locator("svg.lucide-party-popper")).toBeVisible();
  await guest.context().close();
});
