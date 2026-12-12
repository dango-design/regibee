// How a profile, a list and their links look to other people: the band on a
// profile, the badge on each list, and the pictures apps show when someone
// sends a link.

import { expect, test } from "@playwright/test";
import { createAccount, db, signIn, SITE_URL, uniqueId, waitForReact } from "./fixtures";

async function profileOf(accountId: string) {
  const { data, error } = await db.from("profiles").select("public_id").eq("id", accountId).single();
  if (error) throw error;
  return `/u/${data.public_id}`;
}

async function createList(ownerId: string, title: string, columns: Record<string, unknown> = {}) {
  const { data, error } = await db
    .from("registries")
    .insert({
      owner_id: ownerId,
      title,
      slug: `e2e-${uniqueId()}-${Math.random().toString(36).slice(2, 14)}`,
      registry_type: "personal",
      event_type: "birthday",
      listed_on_profile: true,
      ...columns,
    })
    .select("id, slug, title")
    .single();
  if (error) throw error;
  return data;
}

/** The address of the picture a page gives link previews, on the site being tested. */
function pictureIn(html: string): string {
  const url = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1].replace(/&amp;/g, "&");
  if (!url) throw new Error("No og:image");
  const { pathname, search } = new URL(url, SITE_URL);
  return `${SITE_URL}${pathname}${search}`;
}

test("someone picks the band on their profile, and visitors see it", async ({ page, browser }) => {
  const pat = await createAccount("Pat Person");
  const path = await profileOf(pat.id);
  await signIn(page, pat);
  await page.goto(path);

  const header = page.getByRole("button", { name: "Header" });
  await waitForReact(header);
  await header.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: "Iris" }).click();
  await dialog.getByRole("radio", { name: "Hearts" }).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  await expect
    .poll(async () => (await db.from("profiles").select("profile_header").eq("id", pat.id).single()).data?.profile_header)
    .toEqual({ color: "iris", pattern: "hearts" });

  // A visitor sees the band, and no button to change it.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(path);
  await expect(visitor.getByRole("heading", { name: "Pat Person" })).toBeVisible();
  await expect(visitor.locator('[style*="#cfbcf2"]').first()).toBeAttached();
  await expect(visitor.getByRole("button", { name: "Header" })).toHaveCount(0);
  await visitor.context().close();
});

test("each list on a profile says who it shows to", async ({ page }) => {
  const pat = await createAccount("Pat Person");
  const id = uniqueId();
  await createList(pat.id, `Open ${id}`, { is_public: true, profile_audience: "everyone" });
  await createList(pat.id, `Close ${id}`, { is_public: false, profile_audience: "friends" });
  await createList(pat.id, `Wider ${id}`, { is_public: false, profile_audience: "followers" });

  await signIn(page, pat);
  await page.goto(await profileOf(pat.id));
  const card = (title: string) => page.getByRole("link", { name: new RegExp(title) });
  await expect(card(`Close ${id}`).last()).toContainText("Shown to: Friends");
  await expect(card(`Wider ${id}`).last()).toContainText("Shown to: Followers");
  await expect(card(`Open ${id}`).last()).not.toContainText("Shown to");
});

test("a list's link previews with its own picture, until the link changes or the list goes private", async ({ request }) => {
  const pat = await createAccount("Pat Person");
  const list = await createList(pat.id, `Studio ${uniqueId()}`, { settings: { header: { color: "rose", pattern: "dots" } } });

  const html = await (await request.get(`/r/${list.slug}`)).text();
  const picture = pictureIn(html);
  expect(picture).toContain(`/api/list-card/${list.id}.png`);
  const image = await request.get(picture);
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toBe("image/png");

  // A new link: the picture's old address stops working.
  const moved = await db.from("registries").update({ slug: `${list.slug}x` }).eq("id", list.id);
  expect(moved.error).toBeNull();
  expect((await request.get(picture)).status()).toBe(404);

  // A private list has no picture, even at its current address.
  const current = pictureIn(await (await request.get(`/r/${list.slug}x`)).text());
  expect((await request.get(current)).status()).toBe(200);
  const hidden = await db.from("registries").update({ is_private: true, listed_on_profile: false }).eq("id", list.id);
  expect(hidden.error).toBeNull();
  expect((await request.get(current)).status()).toBe(404);
});

test("a profile's and an invitation's links preview with their own pictures", async ({ request }) => {
  const hal = await createAccount("Hal Host");
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: hal.id, slug: `e2e-preview-${uniqueId()}`, event_type: "birthday", title: "Hal Turns 40" })
    .select("id, slug")
    .single();
  if (error) throw error;

  for (const [path, card] of [
    [await profileOf(hal.id), "/api/profile-card/"],
    [`/e/${event.slug}`, `/api/event-card/${event.id}.png`],
  ]) {
    const picture = pictureIn(await (await request.get(path)).text());
    expect(picture).toContain(card);
    const image = await request.get(picture);
    expect(image.status()).toBe(200);
    expect(image.headers()["content-type"]).toBe("image/png");
  }
});

test("links that open nothing say so in plain words", async ({ page }) => {
  for (const [path, heading] of [
    ["/e/no-such-event", "This link doesn't open an invitation"],
    ["/u/no-such-person", "This link doesn't open a profile"],
    ["/group-gift/no-such-gift", "This link doesn't open a group gift"],
    ["/no-such-page", "There's nothing here"],
  ]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  }
});
