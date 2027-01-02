// The footer on the pages guests open. On a page shorter than the window it
// sits at the window's bottom edge, and on a longer one it comes after
// everything else.

import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "./test";
import { createAccount, createWishlist, db, uniqueId } from "./fixtures";

const SIZES = {
  tallDesktop: { width: 1280, height: 2600 },
  desktop: { width: 1280, height: 500 },
  tallPhone: { width: 390, height: 3200 },
  phone: { width: 390, height: 500 },
};

/** In pixels, and 1 can be rounding: how far the footer's bottom edge is above the bottom of the window, or of the page when that's longer. */
async function gapBelowFooter(page: Page) {
  return page.evaluate(() => {
    const footer = document.querySelector("footer")!.getBoundingClientRect();
    const pageHeight = Math.max(document.documentElement.scrollHeight, window.innerHeight);
    return Math.round(pageHeight - (footer.bottom + window.scrollY));
  });
}

async function expectFooterAtBottom(page: Page, path: string) {
  await page.setViewportSize(SIZES.desktop);
  await page.goto(path);
  await expect(page.locator("footer")).toBeVisible();
  for (const [name, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await expect.poll(() => gapBelowFooter(page), { message: `${path}, ${name}` }).toBeLessThanOrEqual(1);
    const scrolls = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight);
    // Otherwise the page's length, not its layout, put the footer there.
    expect(scrolls, `${path}, ${name} scrolls`).toBe(!name.startsWith("tall"));
  }
}

test("the footer sits at the bottom of an invitation, a list and a group gift", async ({ page }) => {
  const host = await createAccount("Fern Host");
  const organizer = await createAccount("Otto Organizer");
  const id = uniqueId();

  const { data: event } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-footer-${id}`, title: `Baby Shower ${id}`, event_type: "baby_shower", open_rsvp: true })
    .select("slug")
    .single()
    .throwOnError();
  await expectFooterAtBottom(page, `/e/${event.slug}`);

  const { registry, item } = await createWishlist(host.id);
  await expectFooterAtBottom(page, `/r/${registry.slug}`);

  const token = randomBytes(24).toString("base64url");
  await db
    .from("group_gifts")
    .insert({ token, registry_id: registry.id, item_id: item.id, organizer_id: organizer.id, goal_amount: 40 })
    .throwOnError();
  await expectFooterAtBottom(page, `/group-gift/${token}`);
});

test("the footer sits at the bottom of the demo's guest pages", async ({ page }) => {
  await expectFooterAtBottom(page, "/demo/e/max-turns-30-dinner");
});
