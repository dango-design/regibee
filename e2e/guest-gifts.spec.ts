// A guest's details show what they gave through the event's invitation, but
// only what the host may see (src/lib/guest-gifts.ts): never a Secret Santa's
// gift, and nothing from the host's own list while it hides gifts from them.

import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "./test";
import { createAccount, createWishlist, db, signIn, uniqueId, waitForReact } from "./fixtures";

async function createEvent(ownerId: string, eventDate: string, registryId: string) {
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: ownerId, slug: `e2e-gifts-${uniqueId()}`, title: `Shower ${uniqueId()}`, event_type: "baby_shower", event_date: eventDate })
    .select("id")
    .single();
  if (error) throw error;
  const { error: linkError } = await db.from("event_registries").insert({ event_id: event.id, registry_id: registryId, linked_by: ownerId });
  if (linkError) throw linkError;
  return event;
}

async function addGuest(eventId: string, name: string) {
  const { data, error } = await db
    .from("event_guests")
    .insert({ event_id: eventId, name, email: `${name.toLowerCase()}-${uniqueId()}@example.com`, token: randomUUID().replace(/-/g, ""), rsvp_status: "yes" })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

async function addItem(registryId: string, title: string) {
  const { data, error } = await db.from("registry_items").insert({ registry_id: registryId, title, price: 20, quantity_needed: 1 }).select("id").single();
  if (error) throw error;
  return data.id as string;
}

/** A gift reserved through the event's invitation, as reserving one saves it. */
async function giveThroughInvitation(itemId: string, guestId: string, opts: { secretSanta?: boolean } = {}) {
  const { error } = await db.from("purchases").insert({
    registry_item_id: itemId,
    buyer_name: opts.secretSanta ? "Secret Santa" : "A guest",
    quantity: 1,
    status: "purchased",
    event_guest_id: guestId,
    hide_giver: Boolean(opts.secretSanta),
  });
  if (error) throw error;
}

async function openGuest(page: Page, eventId: string, name: string) {
  await page.goto(`/dashboard/events/${eventId}?tab=guests`);
  const see = page.getByRole("button", { name: `See ${name}` });
  await waitForReact(see);
  await see.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name })).toBeVisible();
  return dialog;
}

const inDays = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

test("a host sees what each guest gave, but never a Secret Santa's gift", async ({ page }) => {
  const host = await createAccount("Hal Host");
  // A wishlist that shows the host everything.
  const { registry, item } = await createWishlist(host.id, { settings: { gift_visibility: "full" } });
  const secretItem = await addItem(registry.id, `Secret socks ${uniqueId()}`);
  const event = await createEvent(host.id, inDays(20), registry.id);
  const glinda = await addGuest(event.id, "Glinda");
  const boq = await addGuest(event.id, "Boq");
  await giveThroughInvitation(item.id, glinda);
  await giveThroughInvitation(secretItem, boq, { secretSanta: true });

  await signIn(page, host);
  let dialog = await openGuest(page, event.id, "Glinda");
  await expect(dialog.getByRole("region", { name: "Gifts" })).toContainText(item.title);
  await page.keyboard.press("Escape");

  dialog = await openGuest(page, event.id, "Boq");
  await expect(dialog.getByRole("region", { name: "Gifts" })).toContainText("None in their name yet");
  // Not even in the data the page was built from.
  expect(await page.content()).not.toContain("Secret socks");
});

test("a host whose own list hides gifts sees the same note on every guest, and no gift", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { registry, item } = await createWishlist(host.id, { settings: { gift_visibility: "hidden" } });
  const eventDate = inDays(20);
  const event = await createEvent(host.id, eventDate, registry.id);
  const glinda = await addGuest(event.id, "Glinda");
  await addGuest(event.id, "Elphaba");
  await giveThroughInvitation(item.id, glinda);

  await signIn(page, host);
  const day = new Date(`${inDays(21)}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  for (const name of ["Glinda", "Elphaba"]) {
    const dialog = await openGuest(page, event.id, name);
    await expect(dialog.getByRole("region", { name: "Gifts" })).toHaveText(`GiftsGifts are hidden until ${day}.`);
    await page.keyboard.press("Escape");
  }
  expect(await page.content()).not.toContain(item.title);
});
