// The pencil on a guest's answered RSVP. With a mouse it shows only while the
// card is hovered or the pencil has keyboard focus. A touch screen can't
// hover, so it always shows there.

import { randomBytes } from "node:crypto";
import { devices } from "@playwright/test";
import { expect, test } from "./test";
import { createAccount, db, uniqueId } from "./fixtures";

/** An event with one guest who said yes. Returns the guest's own link. */
async function answeredRsvp() {
  const host = await createAccount("Hana Host");
  const id = uniqueId();
  const { data: event } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-pencil-${id}`, title: `Baby Shower ${id}`, event_type: "baby_shower", open_rsvp: true })
    .select("id, slug")
    .single()
    .throwOnError();
  const token = randomBytes(24).toString("base64url");
  await db
    .from("event_guests")
    .insert({ event_id: event!.id, token, name: "Gwen Guest", rsvp_status: "yes" })
    .throwOnError();
  return `/e/${event!.slug}?g=${token}`;
}

test("with a mouse, the pencil shows on hover and on keyboard focus", async ({ page }) => {
  await page.goto(await answeredRsvp());
  const card = page.getByRole("region", { name: "You're going" });
  const pencil = card.getByRole("button", { name: "Change RSVP" });
  await expect(pencil).toHaveCSS("opacity", "0");

  await card.hover({ position: { x: 20, y: 20 } });
  await expect(pencil).toHaveCSS("opacity", "1");
  await page.mouse.move(0, 0);
  await expect(pencil).toHaveCSS("opacity", "0");

  // Tab from the last link or button before the card reaches it.
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(pencil).toBeFocused({ timeout: 100 });
  }).toPass({ intervals: [0] });
  await expect(pencil).toHaveCSS("opacity", "1");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: /RSVP/ }).first()).toBeVisible();
  await expect(card).toBeHidden();
});

test("on a touch screen, the pencil always shows", async ({ browser }) => {
  const phone = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await phone.newPage();
  await page.goto(await answeredRsvp());
  await expect(page.getByRole("button", { name: "Change RSVP" })).toHaveCSS("opacity", "1");
  await phone.close();
});
