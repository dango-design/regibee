// "Start something new" (issue #103): the one New button. Each plan goes
// through the page the way a person would, and checks what it made.

import { expect, test, type Page } from "./test";
import { chooseOption, createAccount, createWishlist, db, signIn, SITE_URL, uniqueEmail, uniqueId, waitForReact } from "./fixtures";
import { emailsTo, linkIn, waitForEmail } from "./mailbox";

async function openPicker(page: Page) {
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "New", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Or plan an event" })).toBeVisible();
}

/**
 * Picks an occasion. A click that lands before the page's scripts have loaded
 * does nothing, so it's tried again until the picker moves on.
 */
async function chooseOccasion(page: Page, label: string) {
  await expect(async () => {
    await page.getByRole("button", { name: label, exact: true }).click();
    await expect(page.getByRole("heading", { name: "Or plan an event" })).toBeHidden({ timeout: 1000 });
  }).toPass();
}

async function eventIdFrom(page: Page): Promise<string> {
  await page.waitForURL(/\/dashboard\/events\/[0-9a-f-]{36}$/);
  return page.url().split("/dashboard/events/")[1];
}

async function linkedRegistries(eventId: string) {
  const { data } = await db
    .from("event_registries")
    .select("registries(id, owner_id, title, registry_type, event_type, honoree_names, settings)")
    .eq("event_id", eventId);
  return (data ?? []).map((row) => row.registries as unknown as Record<string, unknown>);
}

test("the Events tab's New button shows events before gift lists", async ({ page }) => {
  const host = await createAccount("Hal Host");
  await signIn(page, host);
  await page.goto("/dashboard/events");
  // With no events yet, the empty card has a second New button.
  await page.getByRole("link", { name: "New", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Plan an event" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Plan an event", "Or make a gift list"]);
});

test("a friend's baby shower links the parents' registry", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const parent = await createAccount("Remi Parent");
  const { registry } = await createWishlist(parent.id);

  await signIn(page, host);
  await openPicker(page);
  await chooseOccasion(page, "Baby shower");
  await expect(page.getByRole("button", { name: "Someone else" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Their name").fill("Remi");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: /Link their list/ }).click();
  await page.getByLabel("Link to the list").fill(`${SITE_URL}/r/${registry.slug}`);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByLabel("Event name")).toHaveValue("Remi's Baby Shower");
  await page.getByRole("button", { name: "Make the event" }).click();

  const eventId = await eventIdFrom(page);
  const { data: event } = await db.from("events").select("event_type, title, owner_id").eq("id", eventId).single();
  expect(event).toEqual({ event_type: "baby_shower", title: "Remi's Baby Shower", owner_id: host.id });
  expect((await linkedRegistries(eventId)).map((r) => r.id)).toEqual([registry.id]);
  // The parents hear their registry was linked.
  await waitForEmail(parent.email, "Hal Host linked your registry to Remi's Baby Shower");
});

test("a Christmas party for no one in particular links one of your own wishlists", async ({ page }) => {
  const maya = await createAccount("Maya Owner");
  const { registry } = await createWishlist(maya.id);

  await signIn(page, maya);
  await openPicker(page);
  await chooseOccasion(page, "Christmas");
  await page.getByRole("button", { name: "No one in particular" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  // Wishlists come first, even with no one in particular getting gifts.
  await page.getByRole("button", { name: /Link a wishlist/ }).click();
  await page.getByRole("radiogroup", { name: "Your lists" }).getByRole("radio", { name: registry.title }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText(`Your list “${registry.title}”, linked to the invitation`)).toBeVisible();
  await page.getByRole("button", { name: "Make the event" }).click();

  const eventId = await eventIdFrom(page);
  expect((await linkedRegistries(eventId)).map((r) => r.id)).toEqual([registry.id]);
});

test("Plan an event on a list's page plans one for that list", async ({ page }) => {
  const maya = await createAccount("Maya Owner");
  const { registry } = await createWishlist(maya.id);

  await signIn(page, maya);
  await page.goto(`/dashboard/registry/${registry.id}`);
  await page.getByRole("link", { name: /Planning a party\?/ }).click();
  await page.waitForURL(`**/dashboard/new?registry=${registry.id}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Plan an event");
  // Back goes to the list, and there's no offer to make another list.
  await expect(page.getByRole("link", { name: registry.title })).toHaveAttribute("href", `/dashboard/registry/${registry.id}`);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["What's the occasion?"]);
  await expect(page.getByRole("link", { name: "use the full event form" })).toHaveAttribute(
    "href",
    `/dashboard/events/new?registry=${registry.id}`,
  );

  // A holiday party for everyone skips the gifts question: the list is linked,
  // and everyone still gives everyone.
  await expect(async () => {
    await page.getByRole("button", { name: "Holiday party", exact: true }).click();
    await expect(page.getByRole("heading", { name: "What's the occasion?" })).toBeHidden({ timeout: 1000 });
  }).toPass();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByLabel("Event name")).toHaveValue("Holiday Party");
  await expect(page.getByText(`Your list “${registry.title}”, linked to the invitation`)).toBeVisible();
  await page.getByRole("button", { name: "Make the event" }).click();

  const eventId = await eventIdFrom(page);
  expect((await linkedRegistries(eventId)).map((r) => r.id)).toEqual([registry.id]);
  const { data: exchange } = await db.from("gift_exchanges").select("kind").eq("event_id", eventId).single();
  expect(exchange).toEqual({ kind: "everyone" });
});

test("a holiday party starts with each guest linking their own wishlist", async ({ page }) => {
  const hal = await createAccount("Hal Host");
  await signIn(page, hal);
  await openPicker(page);
  await chooseOccasion(page, "Holiday party");
  await expect(page.getByRole("button", { name: "Everyone taking part" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  // Everyone gives everyone starts picked. The host can pick another plan, or none.
  await expect(page.getByRole("button", { name: /Everyone gives everyone/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByLabel("Event name")).toHaveValue("Holiday Party");
  await expect(page.getByText(/guests link their wishlists when they RSVP/i)).toBeVisible();
  await page.getByRole("button", { name: "Make the event" }).click();

  const eventId = await eventIdFrom(page);
  const { data: event } = await db.from("events").select("event_type, title").eq("id", eventId).single();
  expect(event).toEqual({ event_type: "holiday_party", title: "Holiday Party" });
  const { data: exchange } = await db.from("gift_exchanges").select("kind").eq("event_id", eventId).single();
  expect(exchange?.kind).toBe("everyone");
});

test("a kid's birthday makes the child's wishlist and the invitation together", async ({ page }) => {
  const parent = await createAccount("Pat Parent");
  await signIn(page, parent);
  await openPicker(page);
  await chooseOccasion(page, "Kid's birthday");
  await page.getByLabel("Your child's name").fill("Jordan");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: /Make their birthday wishlist/ }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("Date (optional)").fill("2027-03-14");
  await page.getByRole("button", { name: "Make the event" }).click();

  const eventId = await eventIdFrom(page);
  const { data: event } = await db.from("events").select("event_type, title, ask_kids, event_date").eq("id", eventId).single();
  expect(event).toEqual({
    event_type: "kids_birthday",
    title: "Jordan's Birthday Party",
    ask_kids: true,
    event_date: "2027-03-14",
  });
  const [list] = await linkedRegistries(eventId);
  expect(list).toMatchObject({
    owner_id: parent.id,
    title: "Jordan's Birthday Wishlist",
    registry_type: "personal",
    event_type: "birthday",
    honoree_names: "Jordan",
  });
  // A parent keeps their child's list, so it always shows what's reserved (#97).
  expect(list.settings).toMatchObject({ for_child: true });
});

test("asking the person it's for to make a list links it once they do", async ({ page, browser }) => {
  const host = await createAccount("Hal Host");
  const remi = await createAccount("Remi Chen");

  await signIn(page, host);
  await openPicker(page);
  await chooseOccasion(page, "Baby shower");
  await page.getByLabel("Their name").fill("Remi");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: /Ask them to make one/ }).click();
  await page.getByLabel("Remi's email").fill(remi.email);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText(`An email to ${remi.email} asking for a baby registry`)).toBeVisible();
  await page.getByRole("button", { name: "Make the event" }).click();
  const eventId = await eventIdFrom(page);
  // The event's Gifts tab says who it's waiting for.
  await page.getByRole("navigation", { name: "Event" }).getByRole("link", { name: "Gifts" }).click();
  await expect(page.getByText(`Waiting for Remi to make their list. We emailed ${remi.email}.`)).toBeVisible();

  const email = await waitForEmail(remi.email, "Hal Host asked you to make a baby registry for Remi's Baby Shower");
  const requestUrl = linkIn(email, /\/list-request\/[0-9a-f]+$/);

  // Hal can send it again. It's the same link.
  const requestMenu = page.getByRole("button", { name: "More actions for the request to Remi" });
  await waitForReact(requestMenu);
  await requestMenu.click();
  await page.getByRole("menuitem", { name: "Send again" }).click();
  const resend = page.getByRole("dialog", { name: "Email Remi again?" });
  await resend.getByRole("button", { name: "Preview email" }).click();
  const preview = page.getByRole("dialog", { name: "Email preview" });
  await expect(preview.frameLocator("iframe").getByText("Hal Host asked you to make a baby registry").first()).toBeVisible();
  await preview.getByRole("button", { name: "Close" }).click();
  await resend.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText(`Emailed ${remi.email} again`)).toBeVisible();
  await expect.poll(async () => (await emailsTo(remi.email)).length).toBe(2);
  for (const sent of await emailsTo(remi.email)) expect(linkIn(sent, /\/list-request\/[0-9a-f]+$/)).toBe(requestUrl);

  // Remi opens the link, signs in and makes the registry.
  const remiContext = await browser.newContext();
  const remiPage = await remiContext.newPage();
  await signIn(remiPage, remi);
  await remiPage.goto(requestUrl.replace(SITE_URL, ""));
  // A click before React takes over the page does nothing.
  const make = remiPage.getByRole("button", { name: "Make my baby registry" });
  await waitForReact(make);
  await make.click();
  await remiPage.waitForURL(/\/dashboard\/registry\/[0-9a-f-]{36}$/);
  await remiContext.close();

  const [list] = await linkedRegistries(eventId);
  expect(list).toMatchObject({ owner_id: remi.id, registry_type: "baby", title: "Remi's Baby Registry" });
  const { data: request } = await db.from("event_list_requests").select("registry_id, fulfilled_at").eq("event_id", eventId).single();
  expect(request?.registry_id).toBe(list.id);

  // Hal hears about it.
  const made = await waitForEmail(host.email, "Remi made their baby registry for Remi's Baby Shower");
  expect(linkIn(made, /\/dashboard\/events\//)).toBe(`${SITE_URL}/dashboard/events/${eventId}?tab=gifts`);

  // The host's page shows the list instead of the wait.
  await page.reload();
  await expect(page.getByRole("link", { name: "Remi's Baby Registry" })).toBeVisible();
  await expect(page.getByText(/Waiting for Remi/)).toHaveCount(0);

  // The link only makes one list.
  const again = await browser.newContext();
  const againPage = await again.newPage();
  await againPage.goto(requestUrl.replace(SITE_URL, ""));
  await expect(againPage.getByText("A list was already made from this link")).toBeVisible();
  await again.close();
});

test("a host cancels a request for a list, and its link stops working", async ({ page, browser }) => {
  const host = await createAccount("Hal Host");
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-request-${uniqueId()}`, title: "Remi's Baby Shower", event_type: "baby_shower" })
    .select("id")
    .single();
  if (error) throw error;
  const token = uniqueId();
  const { error: requestError } = await db
    .from("event_list_requests")
    .insert({ event_id: event.id, requested_by: host.id, name: "Remi", email: uniqueEmail("remi"), token });
  if (requestError) throw requestError;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=gifts`);
  const menu = page.getByRole("button", { name: "More actions for the request to Remi" });
  await waitForReact(menu);
  await menu.click();
  await page.getByRole("menuitem", { name: "Cancel request" }).click();
  const dialog = page.getByRole("dialog", { name: "Cancel this request?" });
  await dialog.getByRole("button", { name: "Cancel request" }).click();
  await expect(page.getByText(/Waiting for Remi/)).toHaveCount(0);
  const { data: left } = await db.from("event_list_requests").select("id").eq("event_id", event.id);
  expect(left).toEqual([]);

  const visitor = await browser.newContext();
  const visitorPage = await visitor.newPage();
  await visitorPage.goto(`/list-request/${token}`);
  await expect(visitorPage.getByRole("heading", { name: "This link doesn't work anymore" })).toBeVisible();
  await visitor.close();
});

test("a Secret Santa goes straight to its name", async ({ page }) => {
  const maya = await createAccount("Maya Owner");
  await signIn(page, maya);

  // A gift exchange goes straight to its name: everyone draws names.
  await openPicker(page);
  await chooseOccasion(page, "Gift exchange");
  await page.getByLabel("Event name").fill("Chen Family Secret Santa");
  await page.getByRole("button", { name: "Make the event" }).click();
  const eventId = await eventIdFrom(page);
  const { data: exchange } = await db.from("gift_exchanges").select("event_id").eq("event_id", eventId).maybeSingle();
  expect(exchange?.event_id).toBe(eventId);
  // The Events tab lists it. A join Supabase couldn't resolve once left this
  // tab empty (CLAUDE.md, "Database changes").
  await page.goto("/dashboard/events");
  await expect(page.getByText("Chen Family Secret Santa", { exact: true }).first()).toBeVisible();
});

test("a baby registry on its own asks nothing about an event, and its party prompt can be dismissed", async ({ page }) => {
  const maya = await createAccount("Maya Owner");
  await signIn(page, maya);

  // The gift lists come first, and open the registry form with the type chosen.
  await openPicker(page);
  await page.getByRole("link", { name: /Baby registry/ }).click();
  await expect(page.getByRole("heading", { name: "New registry" })).toBeVisible();
  await expect(page.getByRole("button", { name: /What's it for/ })).toContainText("A baby");
  // A click before the page's scripts load does nothing, so wait until the
  // form answers one.
  await expect(async () => {
    await page.getByRole("button", { name: /Who can open it/ }).click();
    await expect(page.getByRole("button", { name: /Who can open it/, expanded: true })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.getByRole("button", { name: /Name and date/ }).click();
  await page.getByLabel("Registry name").fill("Maya's Baby Registry");
  await page.getByRole("button", { name: "Create registry" }).click();
  await page.waitForURL(/\/dashboard\/registry\/[0-9a-f-]{36}$/);
  const registryId = new URL(page.url()).pathname.split("/dashboard/registry/")[1];
  const { data: registry } = await db.from("registries").select("owner_id, registry_type, title").eq("id", registryId).single();
  expect(registry).toEqual({ owner_id: maya.id, registry_type: "baby", title: "Maya's Baby Registry" });
  const { count } = await db.from("events").select("id", { count: "exact", head: true }).eq("owner_id", maya.id);
  expect(count).toBe(0);

  // The registry suggests a party, quietly, until someone dismisses it.
  await expect(page.getByText("Planning a party?")).toBeVisible();
  await expect(async () => {
    await page.getByRole("button", { name: "Dismiss" }).click();
    await expect(page.getByText("Planning a party?")).toBeHidden({ timeout: 1000 });
  }).toPass();
  // Planning one stays in the band's ⋯ menu.
  const planLink = page.getByRole("menuitem", { name: "Plan an event" });
  await page.getByRole("button", { name: "More", exact: true }).click();
  await expect(planLink).toHaveAttribute("href", `/dashboard/new?registry=${registryId}`);

  // It stays dismissed.
  await page.reload();
  const more = page.getByRole("button", { name: "More", exact: true });
  await waitForReact(more);
  await more.click();
  await expect(planLink).toBeVisible();
  await expect(page.getByText("Planning a party?")).toHaveCount(0);
  const { data: saved } = await db.from("registries").select("settings").eq("id", registryId).single();
  expect(saved?.settings).toMatchObject({ event_prompt_dismissed: true });
});
