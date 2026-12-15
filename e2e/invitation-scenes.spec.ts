// A host puts a scene behind their invitation (src/lib/event-scenes.ts).
// Picking one drops the card, the guest page shows the picture, the opening
// plays once in a browser, and replying Going plays the host's reply effect.

import { expect, test } from "./test";
import { createAccount, db, saveEventEdits, signIn, uniqueId } from "./fixtures";

test("a host picks a baby shower scene, and a guest sees it and replies", async ({ browser }) => {
  const host = await createAccount("Hana Host");
  const id = uniqueId();
  const title = `Baby Kim ${id}`;
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-scene-${id}`, title, event_type: "baby_shower", open_rsvp: true })
    .select("id, slug")
    .single();
  if (error) throw error;

  const hostPage = await (await browser.newContext()).newPage();
  await signIn(hostPage, host);
  await hostPage.goto(`/dashboard/events/${event.id}/edit?design=1#invitation`);
  const designer = hostPage.getByRole("dialog", { name: "Invitation" });
  const designs = designer.getByRole("group", { name: "Designs" });
  // ?design=1 opens the designer by itself once the page is ready.
  await expect(designer).toBeVisible({ timeout: 20_000 });
  await expect(async () => {
    // Designs made for baby showers come first.
    await expect(designs.getByRole("button").first()).toHaveAccessibleName("Sleepy moon", { timeout: 1000 });
    await designs.getByRole("button", { name: "Woodland friends" }).click({ timeout: 1000 });
    await expect(designs.getByRole("button", { name: "Woodland friends" })).toHaveAttribute("aria-pressed", "true", {
      timeout: 1000,
    });
  }).toPass();
  // The preview shows the picture. It can't be clicked, so it's found by its address.
  await expect(designer.locator('img[src*="paper-woodland-tall"], img[src*="paper-woodland-wide"]').first()).toBeVisible();

  await designer.getByRole("button", { name: /^Card: No card/ }).click();
  const card = designer.getByRole("group", { name: "Card" });
  await expect(card.getByRole("button", { name: /No card.*Recommended/ })).toHaveAttribute("aria-pressed", "true");
  await designer.getByRole("tab", { name: "Animation" }).click();
  await designer.getByRole("group", { name: /^After a guest RSVPs/ }).getByRole("button", { name: "Confetti" }).click();
  await designer.getByRole("button", { name: "Done" }).click();
  await saveEventEdits(hostPage);
  await hostPage.waitForURL(`**/dashboard/events/${event.id}?tab=settings`);
  const { data: saved } = await db.from("events").select("design").eq("id", event.id).single();
  // The RSVP button takes the scene's color (STYLE_ACCENTS in src/lib/event-design.ts).
  expect(saved?.design).toEqual({ scene: "paper-woodland", cover: "none", opening: "words", reply_effect: "confetti", accent: "#2f6b4c" });

  // The event's card on the Events tab shows the scene too.
  await hostPage.goto("/dashboard/events");
  await expect(hostPage.getByRole("link", { name: title, exact: true })).toBeVisible();
  await expect(hostPage.locator('img[src*="paper-woodland-wide"]')).toBeVisible();

  // A guest on a phone gets the tall picture, with the name straight on it.
  const guest = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const guestPage = await guest.newPage();
  await guestPage.goto(`/e/${event.slug}`);
  await expect(guestPage.getByRole("heading", { level: 1, name: title })).toBeVisible();
  const picture = guestPage.locator('img[src*="paper-woodland-tall"]');
  await expect(picture).toBeVisible();
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(guestPage.locator('img[src*="paper-woodland-wide"]')).toBeHidden();

  // The opening plays on the first visit and not on the next.
  const seen = () => guestPage.evaluate(() => document.documentElement.classList.contains("opening-seen"));
  expect(await seen()).toBe(false);
  await guestPage.reload();
  expect(await seen()).toBe(true);

  // Going plays the confetti, then it's gone and the answer stays.
  await guestPage.getByRole("button", { name: "Going", exact: true }).click();
  await guestPage.getByLabel(/Your name/).fill("Gia Guest");
  await guestPage.getByRole("textbox", { name: /^Email/ }).fill(`gia-${id}@example.com`);
  await guestPage.getByRole("button", { name: "Send RSVP" }).click();
  await expect(guestPage.locator("body > canvas")).toBeAttached();
  await expect(guestPage.getByRole("heading", { name: "You're going" })).toBeVisible();
  await expect(guestPage.locator("body > canvas")).toHaveCount(0, { timeout: 10_000 });

  // The pictures for the top of the emails and for link previews show the scene too.
  for (const address of [`/api/event-card/${event.id}.png`, `/api/event-card/${event.id}.png?for=link`]) {
    const card = await guestPage.request.get(address);
    expect(card.ok()).toBe(true);
    expect(card.headers()["content-type"]).toBe("image/jpeg");
  }

  await guest.close();
  await hostPage.context().close();
});

test("with less motion, the scene is still and nothing falls", async ({ browser }) => {
  const host = await createAccount("Stella Still");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({
      owner_id: host.id,
      slug: `e2e-still-${id}`,
      title: `Snow Day ${id}`,
      event_type: "holiday_party",
      open_rsvp: true,
      design: { scene: "painted-winter", cover: "none", opening: "words", reply_effect: "scene" },
    })
    .select("slug")
    .single();
  if (error) throw error;

  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto(`/e/${event.slug}`);
  await expect(page.getByRole("heading", { level: 1, name: `Snow Day ${id}` })).toBeVisible();
  await expect(page.locator('img[src*="painted-winter-wide"]')).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await page.getByRole("button", { name: "Going", exact: true }).click();
  await page.getByLabel(/Your name/).fill("Sam Still");
  await page.getByRole("textbox", { name: /^Email/ }).fill(`sam-${id}@example.com`);
  await page.getByRole("button", { name: "Send RSVP" }).click();
  await expect(page.getByRole("heading", { name: "You're going" })).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await context.close();
});
