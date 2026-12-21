// "Hide what's been reserved from me" (issue #97). A personal wishlist that
// its owner adds to a gift exchange stops showing the owner what's been
// reserved, on the dashboard, the registry page, its public page and in
// emails. While the exchange holds the list, its co-managers don't see it
// either. Guests still see what's taken.

import type { Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "./test";
import {
  createAccount,
  createExchangeEvent,
  createWishlist,
  db,
  joinExchange,
  reserveGift,
  signIn,
  SITE_URL,
  uniqueEmail,
  waitForReact,
} from "./fixtures";
import { emailsTo, linkIn, waitForEmail, wordsOf } from "./mailbox";
import { localSupabase } from "./local-supabase";

async function settingsOf(registryId: string) {
  const { data } = await db.from("registries").select("settings").eq("id", registryId).single();
  return (data?.settings ?? {}) as Record<string, unknown>;
}

/** Opens the Saved tab on its Gifted items, or on the ones still wanted. */
async function openSaved(page: Page, filter: "Still wanted" | "Gifted") {
  await page.goto("/dashboard/saved");
  const button = page.getByRole("radio", { name: new RegExp(`^${filter}`) });
  await waitForReact(button);
  await button.click();
  await expect(button).toBeChecked();
}

test("a wishlist added to a gift exchange hides reservations from its owner and co-managers", async ({ browser }) => {
  // Five people in five browsers, and the hosts' email at the end.
  test.setTimeout(90_000);
  const maya = await createAccount("Maya Owner");
  const sam = await createAccount("Sam Partner");
  const hal = await createAccount("Hal Host");
  const { registry, item } = await createWishlist(maya.id);
  // Sam co-manages Maya's wishlist.
  await db.from("registry_managers").insert({ registry_id: registry.id, user_id: sam.id, role: "manager" });
  const { guests } = await createExchangeEvent(hal.id, [{ name: "Maya", email: maya.email }]);

  // Maya RSVPs from her invitation, without signing in, and adds her wishlist.
  const mayaGuest = await browser.newContext();
  await joinExchange(await mayaGuest.newPage(), guests[0].rsvpPath, `${SITE_URL}/r/${registry.slug}`);
  await mayaGuest.close();
  // The exchange hides gifts from the people they're for, so it holds her
  // list at Hidden, and remembers she saw everything before.
  await expect.poll(() => settingsOf(registry.id)).toMatchObject({
    gift_visibility: "hidden",
    hide_reservations: true,
    event_hold: { before: "full" },
  });

  // A guest reserves the scarf and says they bought it.
  const guestEmail = uniqueEmail("glinda");
  const guest = await browser.newContext();
  const guestPage = await guest.newPage();
  await reserveGift(guestPage, { slug: registry.slug, name: "Glinda Guest", email: guestEmail });
  const reserved = await waitForEmail(guestEmail, `You reserved "${item.title}". It's held for 24 hours`);
  await guestPage.goto(linkIn(reserved, /\/gift\/[0-9a-f-]+\?step=confirm$/));
  const bought = guestPage.getByRole("dialog").getByRole("button", { name: "Yes, I bought it" });
  await waitForReact(bought);
  await bought.click();
  await expect(guestPage.getByRole("dialog").getByRole("heading", { name: "Thank you!" })).toBeVisible();

  // Her own email doesn't say Maya can see it. She came from the list's own
  // link, so it doesn't name the event.
  const confirmed = await waitForEmail(guestEmail, `Your gift is confirmed — "${item.title}"`);
  expect(wordsOf(confirmed)).toContain("It's a surprise for now. Maya won't see your gift yet.");
  expect(confirmed.html).not.toContain("Family Secret Santa");

  // Neither Maya nor Sam, her co-manager, hears about it: the exchange holds
  // the list, and a shared wishlist is often a couple's.
  await guestPage.waitForTimeout(3000);
  expect((await emailsTo(maya.email)).filter((e) => e.subject.includes("bought"))).toHaveLength(0);
  expect((await emailsTo(sam.email)).filter((e) => e.subject.includes("bought"))).toHaveLength(0);

  await guest.close();

  // Other guests still see that it's taken.
  const nextGuest = await browser.newContext();
  const nextGuestPage = await nextGuest.newPage();
  await nextGuestPage.goto(`/r/${registry.slug}`);
  await expect(nextGuestPage.getByText("Gifted", { exact: true })).toBeVisible();
  // A single item that's taken shows its tag and no count.
  await expect(nextGuestPage.getByText(/of 1 available/)).toHaveCount(0);
  await nextGuest.close();

  // Maya sees nothing reserved: on the dashboard, the registry page, its
  // Gift Activity tab and her own list's public page.
  const mayaContext = await browser.newContext();
  const page = await mayaContext.newPage();
  await signIn(page, maya);
  await expect(page.getByText("What's been reserved is hidden from you")).toBeVisible();
  await page.goto(`/dashboard/registry/${registry.id}`);
  // The registry page says so with a crossed-out gift in the band. A click
  // explains it. Nothing has been revealed, so it doesn't link to the Gift
  // Activity tab. The tab has the whole notice.
  await expect(page.getByRole("button", { name: "Gifts hidden from you" })).toBeVisible();
  await expect(page.getByText("1 of 1 available")).toBeVisible();
  await expect(page.getByText("Glinda Guest")).toHaveCount(0);
  const hidden = page.getByRole("button", { name: "Gifts hidden from you" });
  await waitForReact(hidden);
  await hidden.click();
  await expect(page.getByRole("dialog").getByRole("link", { name: "Change in settings" })).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("link", { name: "Gift activity" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.goto(`/dashboard/registry/${registry.id}?tab=purchases`);
  await expect(
    page.getByRole("tabpanel", { name: "Gift Activity" }).getByText("What's been reserved is hidden from you"),
  ).toBeVisible();
  await expect(page.getByText("Your event hides gifts from the people they're for.")).toBeVisible();
  await expect(page.getByText("Glinda Guest")).toHaveCount(0);
  await page.goto(`/r/${registry.slug}`);
  await expect(page.getByText("What's been reserved is hidden from you")).toBeVisible();
  await expect(page.getByText("1 of 1 available")).toBeVisible();
  await expect(page.getByText("Gifted", { exact: true })).toHaveCount(0);

  // Sam doesn't see it either.
  const samContext = await browser.newContext();
  const samPage = await samContext.newPage();
  await signIn(samPage, sam);
  await samPage.goto(`/dashboard/registry/${registry.id}`);
  await expect(samPage.getByRole("button", { name: "Gifts hidden from you" })).toBeVisible();
  await expect(samPage.getByText("1 of 1 available")).toBeVisible();
  await expect(samPage.getByText("Glinda Guest")).toHaveCount(0);

  // Maya chooses to see everything anyway. The Settings page says the event
  // hides it, and asks first.
  await page.goto(`/dashboard/registry/${registry.id}/settings`);
  const section = page.locator("#reservations");
  await expect(section.getByText(/^Hidden until the day after it because you're in Family Secret Santa/)).toBeVisible();
  const picker = section.getByRole("button", { name: /What you see/ });
  await waitForReact(picker);
  await picker.click();
  // Each option's name ends with its hint, so match the start.
  await page.getByRole("option", { name: /^Everything/ }).click();
  const warning = page.getByRole("dialog", { name: "See your gifts now?" });
  await expect(warning.getByText("We'll email Hal Host to let them know.")).toBeVisible();
  await warning.getByRole("button", { name: "Show everything" }).click();
  await expect(section.getByText("Saved", { exact: true })).toBeVisible();
  expect(await settingsOf(registry.id)).toMatchObject({ gift_visibility: "full", hide_reservations: false });
  // The host hears about it.
  await waitForEmail(hal.email, `Maya Owner chose to see their gifts on ${registry.title}`);
  await page.goto(`/dashboard/registry/${registry.id}`);
  await expect(page.getByText("Gifted by Glinda Guest")).toBeVisible();
  await mayaContext.close();
  // Once Maya sees her gifts, so does Sam.
  await samPage.goto(`/dashboard/registry/${registry.id}`);
  await expect(samPage.getByText("Gifted by Glinda Guest")).toBeVisible();
  await samContext.close();
});

test("a hidden list's card counts the gifts its event revealed, not newer ones (#154)", async ({ page }) => {
  const maya = await createAccount("Maya Owner");
  const { registry, item } = await createWishlist(maya.id, { settings: { gift_visibility: "hidden", hide_reservations: true } });
  const { data: mittens, error: itemError } = await db
    .from("registry_items")
    .insert({ registry_id: registry.id, title: "Mittens", price: 20, quantity_needed: 1 })
    .select("id")
    .single();
  if (itemError) throw itemError;
  const { event } = await createExchangeEvent(maya.id, [{ name: "Gus", email: uniqueEmail("gus") }]);
  const { error: linkError } = await db
    .from("event_registries")
    .insert({ event_id: event.id, registry_id: registry.id, linked_by: maya.id });
  if (linkError) throw linkError;

  // One gift from four days ago, and one from just now.
  const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const { error: giftError } = await db.from("purchases").insert([
    { registry_item_id: item.id, buyer_name: "Glinda Guest", status: "purchased", quantity: 1, created_at: daysAgo(4) },
    { registry_item_id: mittens.id, buyer_name: "Newt Newcomer", status: "purchased", quantity: 1, created_at: daysAgo(0) },
  ]);
  if (giftError) throw giftError;
  await db.from("registry_items").update({ quantity_fulfilled: 1 }).in("id", [item.id, mittens.id]);

  // While the event is coming up, the card says only that gifts are hidden.
  await signIn(page, maya);
  await page.goto("/dashboard/lists");
  await expect(page.getByText("What's been reserved is hidden from you")).toBeVisible();
  await expect(page.getByText(/of 2 gifted/)).toHaveCount(0);
  await openSaved(page, "Still wanted");
  await expect(page.getByRole("heading", { name: item.title })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mittens" })).toBeVisible();

  // Once it's over, the gift from before it counts. The new one doesn't.
  await db.from("events").update({ event_date: daysAgo(2).slice(0, 10) }).eq("id", event.id);
  await page.goto("/dashboard/lists");
  await expect(page.getByText("1 of 2 gifted")).toBeVisible();
  await expect(page.getByText("New gifts hidden")).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.getByText("1 of 2 gifted")).toBeVisible();
  // The Saved tab says the same.
  await openSaved(page, "Gifted");
  await expect(page.getByRole("heading", { name: item.title })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mittens" })).toHaveCount(0);
  await openSaved(page, "Still wanted");
  await expect(page.getByRole("heading", { name: "Mittens" })).toBeVisible();
  await expect(page.getByRole("heading", { name: item.title })).toHaveCount(0);
  // The daily job reads every past event, and other tests run it.
  await db.from("events").delete().eq("id", event.id);
});

test("a gift on two hidden lists waits while the other list has an event coming", async ({ page }) => {
  const maya = await createAccount("Maya Owner");
  const hidden = { settings: { gift_visibility: "hidden", hide_reservations: true } };
  // The scarf is on her Christmas list and on her birthday list.
  const { registry: christmas, item: scarf } = await createWishlist(maya.id, hidden);
  const { registry: birthday } = await createWishlist(maya.id, hidden);
  const { error: placeError } = await db
    .from("registry_item_placements")
    .insert({ item_id: scarf.id, registry_id: birthday.id, added_by: maya.id });
  if (placeError) throw placeError;

  const day = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  const { event: party } = await createExchangeEvent(maya.id, [{ name: "Gus", email: uniqueEmail("gus") }]);
  const { event: next } = await createExchangeEvent(maya.id, [{ name: "Gus", email: uniqueEmail("gus") }]);
  // Both were planned before the first one was over.
  await db.from("events").update({ event_date: day(-3).slice(0, 10), created_at: day(-30) }).eq("id", party.id);
  await db.from("events").update({ event_date: day(20).slice(0, 10), created_at: day(-30) }).eq("id", next.id);
  const { error: linkError } = await db.from("event_registries").insert([
    { event_id: party.id, registry_id: christmas.id, linked_by: maya.id },
    { event_id: next.id, registry_id: birthday.id, linked_by: maya.id },
  ]);
  if (linkError) throw linkError;
  const { error: giftError } = await db
    .from("purchases")
    .insert({ registry_item_id: scarf.id, buyer_name: "Glinda Guest", status: "purchased", quantity: 1, created_at: day(-6) });
  if (giftError) throw giftError;
  await db.from("registry_items").update({ quantity_fulfilled: 1 }).eq("id", scarf.id);

  // Her own session, as anyone could use it with the site's public key.
  const { apiUrl, anonKey } = localSupabase();
  const own = createClient(apiUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: ownError } = await own.auth.signInWithPassword({ email: maya.email, password: maya.password });
  if (ownError) throw ownError;
  const giversSeen = async () => {
    const { data, error } = await own.from("purchases").select("buyer_name").eq("registry_item_id", scarf.id);
    if (error) throw error;
    return data.map((gift) => gift.buyer_name);
  };

  // Christmas is over, but the scarf could be for the birthday.
  expect(await giversSeen()).toEqual([]);
  await signIn(page, maya);
  await page.goto(`/dashboard/registry/${christmas.id}?tab=purchases`);
  await expect(page.getByText("What's been reserved is hidden from you").first()).toBeVisible();
  await expect(page.getByText("Glinda Guest")).toHaveCount(0);
  await page.goto("/dashboard/lists");
  await expect(page.getByText("What's been reserved is hidden from you")).toHaveCount(2);
  await openSaved(page, "Still wanted");
  await expect(page.getByRole("heading", { name: scarf.title })).toBeVisible();

  // With the birthday off, its list has nothing coming and holds nothing back.
  await db.from("events").update({ cancelled_at: day(0) }).eq("id", next.id);
  expect(await giversSeen()).toEqual(["Glinda Guest"]);
  await page.goto("/dashboard/lists");
  await expect(page.getByText("1 of 1 gifted")).toHaveCount(1);
  await openSaved(page, "Gifted");
  await expect(page.getByRole("heading", { name: scarf.title })).toBeVisible();
  await page.goto(`/dashboard/registry/${christmas.id}?tab=purchases`);
  await expect(page.getByText("Glinda Guest").first()).toBeVisible();
  // The daily job reads every past event, and other tests run it.
  await db.from("events").delete().in("id", [party.id, next.id]);
});

test("a list that shows everything shows a gift once the hidden list it's shared with reveals it", async ({ page, request }) => {
  const maya = await createAccount("Maya Owner");
  // The scarf and the mittens are on her Christmas list, which hides gifts,
  // and on her everyday list, which doesn't.
  const { registry: christmas, item: scarf } = await createWishlist(maya.id, {
    settings: { gift_visibility: "hidden", hide_reservations: true },
  });
  const { registry: everyday, item: lamp } = await createWishlist(maya.id, {
    settings: { gift_visibility: "full", hide_reservations: false },
  });
  const { data: mittens, error: itemError } = await db
    .from("registry_items")
    .insert({ registry_id: christmas.id, title: "Mittens", price: 20, quantity_needed: 1 })
    .select("id")
    .single();
  if (itemError) throw itemError;
  await db.from("registry_items").update({ title: "Reading lamp" }).eq("id", lamp.id);
  const { error: placeError } = await db.from("registry_item_placements").insert([
    { item_id: scarf.id, registry_id: everyday.id, added_by: maya.id },
    { item_id: mittens.id, registry_id: everyday.id, added_by: maya.id },
  ]);
  if (placeError) throw placeError;

  const day = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  const { event: party } = await createExchangeEvent(maya.id, [{ name: "Gus", email: uniqueEmail("gus") }]);
  const { error: linkError } = await db
    .from("event_registries")
    .insert({ event_id: party.id, registry_id: christmas.id, linked_by: maya.id });
  if (linkError) throw linkError;
  // The scarf's gift is from before the party, and the mittens' from after it.
  const { data: gifts, error: giftError } = await db
    .from("purchases")
    .insert([
      { registry_item_id: scarf.id, buyer_name: "Glinda Guest", status: "purchased", quantity: 1, created_at: day(-6) },
      { registry_item_id: mittens.id, buyer_name: "Newt Newcomer", status: "purchased", quantity: 1, created_at: day(0) },
    ])
    .select("id, buyer_name");
  if (giftError) throw giftError;
  await db.from("registry_items").update({ quantity_fulfilled: 1 }).in("id", [scarf.id, mittens.id]);
  const giftFrom = (name: string) => gifts.find((gift) => gift.buyer_name === name)!.id as string;

  // Fixing a gift the way the phone app does.
  const { apiUrl, anonKey } = localSupabase();
  const own = createClient(apiUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: session, error: ownError } = await own.auth.signInWithPassword({ email: maya.email, password: maya.password });
  if (ownError) throw ownError;
  const fix = async (giftId: string, changes: Record<string, unknown> = {}) => {
    const response = await request.post("/api/app/action", {
      headers: { Authorization: `Bearer ${session.session.access_token}` },
      data: { action: "registry.updateGift", args: [giftId, everyday.id, { name: "Glinda Goode", email: "", note: "", ...changes }] },
    });
    return ((await response.json()) as { result: { error?: string; success?: true } }).result;
  };
  const gone = "This gift isn't on the list anymore.";

  // Before the party, the everyday list gives nothing away.
  await signIn(page, maya);
  await page.goto(`/dashboard/registry/${everyday.id}`);
  await expect(page.getByRole("heading", { name: scarf.title })).toBeVisible();
  await expect(page.getByText("Glinda Guest")).toHaveCount(0);
  await expect(page.getByText("Newt Newcomer")).toHaveCount(0);
  await page.goto("/dashboard/lists");
  await expect(page.getByText("0 of 3 gifted")).toBeVisible();
  expect((await fix(giftFrom("Glinda Guest"))).error).toBe(gone);

  // Once it's over, the scarf's gift shows there too. The mittens' doesn't.
  await db.from("events").update({ event_date: day(-2).slice(0, 10), created_at: day(-30) }).eq("id", party.id);
  await page.goto(`/dashboard/registry/${everyday.id}`);
  await expect(page.getByText("Gifted by Glinda Guest")).toBeVisible();
  await expect(page.getByText("Newt Newcomer")).toHaveCount(0);
  await page.goto(`/dashboard/registry/${everyday.id}?tab=purchases`);
  await expect(page.getByText("Glinda Guest").first()).toBeVisible();
  await expect(page.getByText("Newt Newcomer")).toHaveCount(0);
  await page.goto("/dashboard/lists");
  await expect(page.getByText("1 of 3 gifted")).toBeVisible();

  // She can fix the name on the gift she sees, not its day, and nothing on the other.
  expect((await fix(giftFrom("Newt Newcomer"))).error).toBe(gone);
  expect((await fix(giftFrom("Glinda Guest"), { givenAt: day(-10) })).error).toContain("hidden from you");
  expect((await fix(giftFrom("Glinda Guest"))).success).toBe(true);
  // The daily job reads every past event, and other tests run it.
  await db.from("events").delete().eq("id", party.id);
});

test("a child's list, and a list someone else pasted, keep showing reservations", async ({ browser }) => {
  const parent = await createAccount("Pat Parent");
  const other = await createAccount("Oz Other");
  const hal = await createAccount("Hal Host");
  // Pat keeps a wishlist for their kid, Lily, and joins the exchange for her.
  const kids = await createWishlist(parent.id, { settings: { for_child: true } });
  // Oz pastes Pat's own wishlist by mistake.
  const pats = await createWishlist(parent.id);
  const { guests } = await createExchangeEvent(hal.id, [
    { name: "Lily", email: parent.email },
    { name: "Oz", email: other.email },
  ]);

  const context = await browser.newContext();
  const page = await context.newPage();
  await joinExchange(page, guests[0].rsvpPath, `${SITE_URL}/r/${kids.registry.slug}`);
  await joinExchange(page, guests[1].rsvpPath, `${SITE_URL}/r/${pats.registry.slug}`);
  await context.close();

  const { data: rows } = await db
    .from("event_guests")
    .select("wishlist_url")
    .in("id", guests.map((g) => g.id));
  expect(rows?.every((r) => r.wishlist_url)).toBe(true);
  expect((await settingsOf(kids.registry.id)).hide_reservations).toBeUndefined();
  expect((await settingsOf(pats.registry.id)).hide_reservations).toBeUndefined();
});

test("an event's invitation doesn't show the owner what's been reserved on their list", async ({ request }) => {
  const hal = await createAccount("Hal Host");
  const { registry, item } = await createWishlist(hal.id, { settings: { hide_reservations: true } });
  // A second item, and a guest has given the first one.
  await db.from("registry_items").insert({ registry_id: registry.id, title: "Mittens", price: 20, quantity_needed: 1 });
  await db.from("registry_items").update({ quantity_fulfilled: 1 }).eq("id", item.id);
  const { event } = await createExchangeEvent(hal.id, [{ name: "Gus", email: uniqueEmail("gus") }]);
  await db.from("event_registries").insert({ event_id: event.id, registry_id: registry.id, linked_by: hal.id });

  // The website's invitation shows no count of what's left. The loader still
  // sends one with each list, and the phone app shows it, so check it there.
  const itemsLeft = async (token: string | null) => {
    const response = await request.post("/api/app/data", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      data: { loader: "invitationPage", args: [event.slug, null] },
    });
    expect(response.ok()).toBe(true);
    const { data } = (await response.json()) as { data: { registries: { slug: string; itemsLeft?: number }[] } };
    return data.registries.find((list) => list.slug === registry.slug)?.itemsLeft;
  };

  // Guests see that one is taken.
  expect(await itemsLeft(null)).toBe(1);

  // Hal, the list's owner, sees both as still needed.
  const { apiUrl, anonKey } = localSupabase();
  const app = createClient(apiUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: session, error } = await app.auth.signInWithPassword({ email: hal.email, password: hal.password });
  if (error || !session.session) throw error ?? new Error("No session");
  expect(await itemsLeft(session.session.access_token)).toBe(2);
});

test("an owner's own guest view and invitation show the gifts their event revealed, not newer ones", async ({ page, request }) => {
  const maya = await createAccount("Maya Owner");
  const { registry, item: scarf } = await createWishlist(maya.id, { settings: { gift_visibility: "hidden", hide_reservations: true } });
  const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const added = async (title: string, extra: Record<string, unknown> = {}) => {
    const { data, error } = await db
      .from("registry_items")
      .insert({ registry_id: registry.id, title, price: 20, quantity_needed: 1, ...extra })
      .select("id")
      .single();
    if (error) throw error;
    return data.id as string;
  };
  const mittens = await added("Mittens");
  const teapot = await added("Teapot");
  // Maya bought the lamp herself, and a guest covered it.
  const lamp = await added("Lamp", { is_parent_purchased: true, quantity_fulfilled: 1 });
  const { data: fund, error: fundError } = await db
    .from("cash_funds")
    .insert({ registry_id: registry.id, title: "Trip fund", goal_amount: 100, current_amount: 70 })
    .select("id")
    .single();
  if (fundError) throw fundError;
  const { event } = await createExchangeEvent(maya.id, [{ name: "Gus", email: uniqueEmail("gus") }]);
  const { error: linkError } = await db
    .from("event_registries")
    .insert({ event_id: event.id, registry_id: registry.id, linked_by: maya.id });
  if (linkError) throw linkError;

  // The scarf, the lamp, $30 and a teapot someone is still buying came before
  // the event. The mittens and $40 came after it.
  const gift = { buyer_name: "Glinda Guest", status: "purchased", quantity: 1 };
  const late = { buyer_name: "Newt Newcomer", status: "purchased", quantity: 1 };
  for (const row of [
    { ...gift, registry_item_id: scarf.id, created_at: daysAgo(4) },
    { ...gift, registry_item_id: lamp, created_at: daysAgo(4) },
    { ...gift, registry_item_id: teapot, created_at: daysAgo(4), status: "reserved", reserved_until: daysAgo(-3) },
    { ...gift, cash_fund_id: fund.id, amount: 30, created_at: daysAgo(4) },
    { ...late, registry_item_id: mittens, created_at: daysAgo(0) },
    { ...late, cash_fund_id: fund.id, amount: 40, created_at: daysAgo(0) },
  ]) {
    const { error } = await db.from("purchases").insert(row);
    if (error) throw error;
  }
  await db.from("registry_items").update({ quantity_fulfilled: 1 }).in("id", [scarf.id, mittens, teapot]);

  const { apiUrl, anonKey } = localSupabase();
  const app = createClient(apiUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: session, error } = await app.auth.signInWithPassword({ email: maya.email, password: maya.password });
  if (error || !session.session) throw error ?? new Error("No session");
  const token = session.session.access_token;
  const load = async (loader: string, args: unknown[], as: string | null = token) => {
    const response = await request.post("/api/app/data", {
      headers: as ? { Authorization: `Bearer ${as}` } : {},
      data: { loader, args },
    });
    expect(response.ok()).toBe(true);
    return (await response.json()).data;
  };
  /** What the list's guest page says is taken. */
  const taken = async (as: string | null = token) => {
    const list = await load("publicList", [registry.slug], as);
    return {
      gifted: (list.items as { id: string; quantity_fulfilled: number; is_parent_purchased: boolean }[])
        .filter((i) => !i.is_parent_purchased && i.quantity_fulfilled > 0)
        .map((i) => i.id)
        .sort(),
      reserved: Object.keys(list.reservedCounts),
      covered: Object.keys(list.coverCounts),
      fund: Number(list.cashFunds[0].current_amount),
    };
  };
  const itemsLeft = async (as: string | null = token) =>
    (await load("invitationPage", [event.slug, null], as)).registries.find((l: { slug: string }) => l.slug === registry.slug)
      ?.itemsLeft;

  // Before the event, nothing shows.
  expect(await taken()).toEqual({ gifted: [], reserved: [], covered: [], fund: 0 });
  expect(await itemsLeft()).toBe(3);

  await db.from("events").update({ event_date: daysAgo(2).slice(0, 10) }).eq("id", event.id);
  expect(await taken()).toEqual({ gifted: [scarf.id, teapot].sort(), reserved: [teapot], covered: [lamp], fund: 30 });
  expect(await itemsLeft()).toBe(1);
  // Guests see everything that's taken, as before.
  expect(await taken(null)).toEqual({ gifted: [scarf.id, mittens, teapot].sort(), reserved: [teapot], covered: [lamp], fund: 70 });
  expect(await itemsLeft(null)).toBe(0);

  // The page says so without naming who gave it.
  await signIn(page, maya);
  await page.goto(`/r/${registry.slug}`);
  await expect(page.getByText("New reservations are hidden from you")).toBeVisible();
  await expect(page.getByText("Gifted", { exact: true })).toBeVisible();
  await expect(page.getByText("Reserved by a guest")).toBeVisible();
  await expect(page.getByText("1 of 1 available")).toHaveCount(1);
  await expect(page.getByText(/Glinda|Newt/)).toHaveCount(0);

  // The daily job reads every past event, and other tests run it.
  await db.from("events").delete().eq("id", event.id);
});
