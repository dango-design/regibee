// Changing an event in place on its host page: the rows on Settings, its
// gift exchange, the
// details and message on the Overview, and the note about gifts. Each saves by
// itself, without the edit page (updateEventSettings).

import { randomUUID } from "node:crypto";
import { expect, test } from "./test";
import { chooseOption, confirmSend, createAccount, createRegistryWithItem, db, signIn, uniqueEmail, uniqueId, waitForReact } from "./fixtures";
import { waitForEmail } from "./mailbox";

async function createBirthday(hostId: string) {
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({
      owner_id: hostId,
      slug: `max-turns-30-${id}`,
      title: "Max turns 30",
      event_type: "birthday",
      hosted_by: "Hal",
      event_date: "2027-03-14",
      start_time: "14:00",
      time_zone: "America/Los_Angeles",
      location_name: "The park",
      message: "Bring a hat.",
      show_guest_list: false,
      max_party_size: 2,
    })
    .select("id, slug")
    .single();
  if (error) throw error;
  return event as { id: string; slug: string };
}

async function saved(eventId: string) {
  const { data, error } = await db.from("events").select("*").eq("id", eventId).single();
  if (error) throw error;
  return data;
}

test("each row on Settings saves by itself", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const event = await createBirthday(host.id);
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=settings`);

  // A switch saves at once, and shows the choices that depend on it.
  const guestList = page.getByRole("switch", { name: "Guests see the guest list" });
  await waitForReact(guestList);
  await expect(page.getByRole("button", { name: /^Edit Who it lists/ })).toHaveCount(0);
  await guestList.click({ force: true });
  await expect(page.getByRole("button", { name: /^Edit Who it lists/ })).toBeVisible();
  expect((await saved(event.id)).show_guest_list).toBe(true);

  // So does a dropdown.
  await chooseOption(page, /Who can RSVP/, "Ask to join");
  await expect.poll(async () => (await saved(event.id)).ask_to_join).toBe(true);

  // Who sees the full address: each choice saves both of its columns.
  await chooseOption(page, /Who sees the full address/, "Invited guests after they RSVP, and others once you approve them");
  await expect.poll(async () => (await saved(event.id)).address_after_rsvp).toBe(true);
  expect((await saved(event.id)).hide_address).toBe(true);
  await chooseOption(page, /Who sees the full address/, "Invited guests before they RSVP, and others once you approve them");
  await expect.poll(async () => (await saved(event.id)).address_after_rsvp).toBe(false);
  expect((await saved(event.id)).hide_address).toBe(true);

  // Another host renames the event while this page is open. Saving a row
  // here leaves the new name alone.
  await db.from("events").update({ title: "Max turns thirty", message: "Bring two hats." }).eq("id", event.id);
  await page.getByRole("button", { name: /^Edit Event guest limit/ }).click();
  await page.getByRole("spinbutton", { name: "Event guest limit" }).fill("12");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Edit Event guest limit: 12" })).toBeVisible();
  expect(await saved(event.id)).toMatchObject({ capacity: 12, title: "Max turns thirty", message: "Bring two hats." });

  // Closing RSVPs needs a date, so it goes off with it.
  await page.getByRole("button", { name: /^Edit RSVP deadline/ }).click();
  await page.getByLabel("RSVP deadline", { exact: true }).fill("2027-03-07");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const close = page.getByRole("switch", { name: "Stop taking RSVPs after the deadline" });
  await close.click({ force: true });
  await expect.poll(async () => (await saved(event.id)).close_at_rsvp_by).toBe(true);
  await page.getByRole("button", { name: /^Edit RSVP deadline/ }).click();
  await page.getByLabel("RSVP deadline", { exact: true }).fill("");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(close).toHaveCount(0);
  expect(await saved(event.id)).toMatchObject({ rsvp_by: null, close_at_rsvp_by: false });

  // A question opens in place too.
  await page.getByRole("button", { name: "Edit Questions: None" }).click();
  await page.getByRole("button", { name: "Short answer", exact: true }).click();
  await page.getByRole("textbox", { name: "Question", exact: true }).fill("What song gets you dancing?");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Edit Questions: 1 question" })).toBeVisible();
});

test("raising the guest limit lets someone in from the waitlist", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const event = await createBirthday(host.id);
  await db.from("events").update({ capacity: 1 }).eq("id", event.id);
  const waiting = uniqueEmail("nessa");
  const { error } = await db.from("event_guests").insert([
    { event_id: event.id, name: "Glinda", email: uniqueEmail("glinda"), token: randomUUID(), rsvp_status: "yes", responded_at: new Date().toISOString() },
    { event_id: event.id, name: "Nessa", email: waiting, token: randomUUID(), rsvp_status: "waitlist", responded_at: new Date().toISOString() },
  ]);
  if (error) throw error;
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=settings`);
  const limit = page.getByRole("button", { name: "Edit Event guest limit: 1" });
  await waitForReact(limit);
  await limit.click();
  await page.getByRole("spinbutton", { name: "Event guest limit" }).fill("2");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await waitForEmail(waiting, /You're in/);
});

test("the Overview changes the event's details and message in place", async ({ page, browser }) => {
  const host = await createAccount("Hal Host");
  const event = await createBirthday(host.id);
  const guestEmail = uniqueEmail("glinda");
  const { error } = await db.from("event_guests").insert({
    event_id: event.id,
    name: "Glinda",
    email: guestEmail,
    token: randomUUID(),
    rsvp_status: "yes",
    responded_at: new Date().toISOString(),
    invited_at: new Date().toISOString(),
  });
  if (error) throw error;
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}`);

  // A new name changes the link, and the old one still works.
  const editName = page.getByRole("button", { name: "Edit name and occasion" });
  await waitForReact(editName);
  await editName.click();
  await page.getByRole("textbox", { name: "Event name" }).fill("");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Give your event a name." })).toBeVisible();
  await page.getByRole("textbox", { name: "Event name" }).fill("Max turns 31");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Max turns 31" })).toBeVisible();
  // The button has the focus back, so the keyboard carries on from there.
  await expect(editName).toBeFocused();
  expect((await saved(event.id)).slug).toMatch(/^max-turns-31-/);

  // The message shows on the invitation.
  await page.getByRole("button", { name: "Edit message" }).click();
  const message = page.getByRole("textbox", { name: "Message on the invitation" });
  await expect(message).toHaveValue("Bring a hat.");
  await message.fill("Park behind the building.");
  // Leaving now would lose it, so the page asks.
  await page.getByRole("link", { name: "Events", exact: true }).first().click();
  const leaving = page.getByRole("dialog", { name: "Leave without saving?" });
  await leaving.getByRole("button", { name: "Keep editing" }).click();
  await expect(message).toHaveValue("Park behind the building.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(message).toHaveCount(0);
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/e/${event.slug}`);
  await expect(guest.getByRole("heading", { level: 1, name: "Max turns 31" })).toBeVisible();
  await expect(guest.getByText("Park behind the building.")).toBeVisible();

  // With no video link there's no row for one. It's added with the place, and then has its own row.
  await expect(page.getByRole("button", { name: "Edit video link" })).toHaveCount(0);
  await page.getByRole("button", { name: "Edit place" }).click();
  await page.getByRole("textbox", { name: "Link to join online (optional)" }).fill("zoom.us/j/123456789");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Edit video link" })).toBeVisible();
  expect(await saved(event.id)).toMatchObject({ location_name: "The park", video_url: "https://zoom.us/j/123456789" });

  // A new time asks whether to tell guests, as the edit page does.
  await page.getByRole("button", { name: "Edit date" }).click();
  await page.getByLabel("Starts").fill("15:30");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Tell guests about the new time?" });
  await dialog.getByRole("button", { name: /^Send to/ }).click();
  await confirmSend(page);
  await expect(dialog).toHaveCount(0);
  await waitForEmail(guestEmail, "New time: Max turns 31");
  // The place and the rest stayed as they were.
  expect(await saved(event.id)).toMatchObject({ location_name: "The park", time_zone: "America/Los_Angeles", hosted_by: "Hal" });
});

test("Back asks before it leaves an open editor, but not between the event's tabs", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const event = await createBirthday(host.id);
  await signIn(page, host);
  // Open the event from a link: after page.goto, Back would load the whole
  // page again, and the browser itself asks about that.
  await page.goto("/dashboard/events");
  const card = page.locator(`a[href="/dashboard/events/${event.id}"]`).first();
  await waitForReact(card);
  await card.click();
  const overview = new RegExp(`/dashboard/events/${event.id}$`);
  await page.waitForURL(overview);

  const editMessage = page.getByRole("button", { name: "Edit message" });
  await waitForReact(editMessage);
  await editMessage.click();
  const message = page.getByRole("textbox", { name: "Message on the invitation" });
  await message.fill("Bring a scarf.");
  const tabs = page.getByRole("navigation", { name: "Event", exact: true });
  await tabs.getByRole("link", { name: "Settings" }).click();
  await page.waitForURL("**?tab=settings");

  // Back to the Overview is still the same page, with the text kept.
  const leaving = page.getByRole("dialog", { name: "Leave without saving?" });
  await page.goBack();
  await page.waitForURL(overview);
  await expect(message).toHaveValue("Bring a scarf.");
  await expect(leaving).toBeHidden();

  // The next Back would leave the event, so it asks, every time.
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => window.history.back());
    await leaving.getByRole("button", { name: "Keep editing" }).click();
    await expect(leaving).toBeHidden();
    await expect(page).toHaveURL(overview);
    await expect(message).toHaveValue("Bring a scarf.");
  }

  // Two steps at once, as from the Back button's menu, return to the tab they left.
  await page.goForward();
  await page.waitForURL("**?tab=settings");
  await page.evaluate(() => window.history.go(-2));
  await leaving.getByRole("button", { name: "Keep editing" }).click();
  await expect(page).toHaveURL(/\?tab=settings$/);
  await expect(tabs.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");

  // Leave goes where Back was going.
  await page.evaluate(() => window.history.go(-2));
  await leaving.getByRole("button", { name: "Leave" }).click();
  await page.waitForURL(/\/dashboard\/events$/);
  await expect(card).toBeVisible();
  expect((await saved(event.id)).message).toBe("Bring a hat.");

  // After a save, one Back leaves without asking.
  await card.click();
  await page.waitForURL(overview);
  await editMessage.click();
  await message.fill("Bring a scarf.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(message).toHaveCount(0);
  await page.goBack();
  await page.waitForURL(/\/dashboard\/events$/);
  await expect(card).toBeVisible();
  await expect(leaving).toBeHidden();
});

test("the note about gifts and hiding gifts change on the Gifts tab", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const event = await createBirthday(host.id);
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=gifts`);
  // It says where guests see the note.
  await expect(page.getByText("Guests see this on the invitation and in invitation emails.")).toBeVisible();
  const add = page.getByRole("button", { name: "Add a note" });
  await waitForReact(add);
  await add.click();
  await page.getByRole("textbox", { name: "Note about gifts" }).fill("Your company is the gift.");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("paragraph").filter({ hasText: "Your company is the gift." })).toBeVisible();
  await page.getByRole("switch", { name: "Hide gifts from the people they're for" }).click({ force: true });
  await expect.poll(async () => (await saved(event.id)).hide_gifts).toBe(false);
  expect((await saved(event.id)).gift_note).toBe("Your company is the gift.");

  // Linking a list opens that part of the edit page alone, and comes back here.
  await page.getByRole("link", { name: "Link a list" }).click();
  await expect(page.getByRole("heading", { name: "Gifts", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "When", exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "Cancel" }).click();
  await page.waitForURL("**?tab=gifts");
});

test("with only a registry linked the tab is Registry, and Settings starts a gift exchange", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const event = await createBirthday(host.id);
  const { registry } = await createRegistryWithItem();
  await db.from("event_registries").insert({ event_id: event.id, registry_id: registry.id, linked_by: host.id }).throwOnError();
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=gifts`);
  const tabs = page.getByRole("navigation", { name: "Event" });
  await expect(tabs.getByRole("link", { name: "Registry" })).toHaveAttribute("aria-current", "page");
  await expect(tabs.getByRole("link", { name: "Gifts", exact: true })).toHaveCount(0);
  await expect(page.getByText("above the registry, and in invitation emails.")).toBeVisible();
  // A birthday with a registry isn't offered a gift exchange here.
  await expect(page.getByRole("link", { name: "Set up" })).toHaveCount(0);
  // The edit form calls the list a registry too.
  await page.goto(`/dashboard/events/${event.id}/edit`);
  await expect(page.getByText("above the registry, and in invitation emails.")).toBeVisible();

  await page.goto(`/dashboard/events/${event.id}?tab=settings`);
  const exchange = page.getByRole("switch", { name: "Gift exchange" });
  await waitForReact(exchange);
  await exchange.click({ force: true });
  const savedExchange = async () =>
    (await db.from("gift_exchanges").select("kind, budget, draw_by, mailed").eq("event_id", event.id).maybeSingle()).data;
  await expect.poll(savedExchange).toEqual({ kind: "draw", budget: null, draw_by: null, mailed: false });
  // It has its own tab now, and its settings stay here, each saved by itself.
  await expect(tabs.getByRole("link", { name: "Gift exchange" })).toBeVisible();
  await page.getByRole("button", { name: "Edit Budget: Not set" }).click();
  await page.getByRole("textbox", { name: "Budget" }).fill("$25");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Edit Budget: $25" })).toBeVisible();
  await chooseOption(page, /How it works/, "Everyone gives everyone");
  await expect.poll(savedExchange).toEqual({ kind: "everyone", budget: "$25", draw_by: null, mailed: false });
  // The exchange's tab leads back here.
  await tabs.getByRole("link", { name: "Gift exchange" }).click();
  await page.getByRole("link", { name: "Change settings" }).click();
  // Turning it off asks first, and takes its tab away.
  await exchange.click({ force: true });
  await page.getByRole("dialog", { name: "Turn off the gift exchange?" }).getByRole("button", { name: "Turn off" }).click();
  await expect(tabs.getByRole("link", { name: "Gift exchange" })).toHaveCount(0);
  expect(await savedExchange()).toBeNull();
});
