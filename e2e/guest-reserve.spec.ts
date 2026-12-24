// A guest reserves a gift with no account, and every email that follows:
// the reservation, the owners' notice once it's bought, the reminder, and the
// email when a reservation runs out.

import { expect, test } from "./test";
import {
  createAccount,
  createRegistryWithItem,
  createWishlist,
  db,
  reserveGift,
  runReservationJob,
  SITE_URL,
  uniqueEmail,
  waitForReact,
} from "./fixtures";
import { emailsTo, linkCalled, linkIn, waitForEmail } from "./mailbox";

test("a guest reserves a gift, confirms it from the email, and the owners hear", async ({ page, browser }) => {
  const { owner, registry, item } = await createRegistryWithItem();
  const guestEmail = uniqueEmail("guest");

  await reserveGift(page, { slug: registry.slug, name: "Glinda Guest", email: guestEmail });

  const reserved = await waitForEmail(guestEmail, `You reserved "${item.title}". It's held for 24 hours`);
  expect(reserved.from).toBe("Regibee <notifications@regibee.com>");
  expect(reserved.html).toContain("123 Main St");
  const confirmUrl = linkCalled(reserved, "I bought it");
  expect(confirmUrl.startsWith(`${SITE_URL}/r/${registry.slug}/gift/`)).toBe(true);
  expect(confirmUrl).toMatch(/\/gift\/[0-9a-f-]+\?step=confirm$/);
  expect(linkCalled(reserved, "Cancel reservation")).toMatch(/\/gift\/[0-9a-f-]+\?step=release$/);

  // The owners hear about a gift only once the guest says they bought it.
  expect(await emailsTo(owner.email)).toHaveLength(0);

  // The guest opens the link from their email app, in a browser that has
  // never seen the registry.
  const emailApp = await browser.newContext();
  const fromEmail = await emailApp.newPage();
  await fromEmail.goto(confirmUrl);
  const dialog = fromEmail.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: `Did you buy the ${item.title}?` })).toBeVisible();
  const bought = dialog.getByRole("button", { name: "Yes, I bought it" });
  await waitForReact(bought);
  await bought.click();
  await expect(dialog.getByRole("heading", { name: "Thank you!" })).toBeVisible();

  const toOwner = await waitForEmail(owner.email, `🎁 Glinda Guest bought "${item.title}"`);
  expect(linkCalled(toOwner, "See your gifts")).toBe(`${SITE_URL}/dashboard/registry/${registry.id}?highlight=${item.id}`);
  const toGuest = await waitForEmail(guestEmail, `Your gift is confirmed — "${item.title}"`);
  expect(linkCalled(toGuest, "Undo this gift")).toMatch(/\/gift\/[0-9a-f-]+\?step=release$/);

  const { data: purchase } = await db
    .from("purchases")
    .select("status, reserved_until")
    .eq("registry_item_id", item.id)
    .single();
  expect(purchase).toEqual({ status: "purchased", reserved_until: expect.anything() });
  await emailApp.close();
});

test("the reservation job reminds a guest, then ends a reservation that ran out", async ({ page }) => {
  const { owner, registry, item } = await createRegistryWithItem();
  const guestEmail = uniqueEmail("guest");
  await reserveGift(page, { slug: registry.slug, name: "Glinda Guest", email: guestEmail });
  await waitForEmail(guestEmail, `You reserved "${item.title}". It's held for 24 hours`);

  // Only the cron jobs, with the secret, can run it.
  expect((await page.request.get("/api/cron/gift-reservations")).status()).toBe(401);

  // The cron routes ask for the secret too.
  expect((await page.request.get("/api/cron/gift-holds")).status()).toBe(401);

  // Seven hours left of a 24-hour hold, under the third of it the reminder
  // waits for: the job sends the one reminder.
  const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
  await db
    .from("purchases")
    .update({ created_at: hoursFromNow(-17), reserved_until: hoursFromNow(7) })
    .eq("registry_item_id", item.id);
  expect((await runReservationJob(page)).reminded).toBeGreaterThanOrEqual(1);
  const reminder = await waitForEmail(guestEmail, `Your reservation of "${item.title}" ends soon`);
  linkIn(reminder, /\/gift\/[0-9a-f-]+\?step=confirm$/);

  // A second run doesn't send another.
  await runReservationJob(page);
  const reminders = (await emailsTo(guestEmail)).filter((e) => e.subject === reminder.subject);
  expect(reminders).toHaveLength(1);

  // The hold ran out: the job releases it and tells the guest.
  await db.from("purchases").update({ reserved_until: hoursFromNow(-1) }).eq("registry_item_id", item.id);
  expect((await runReservationJob(page)).released).toBeGreaterThanOrEqual(1);
  const ended = await waitForEmail(guestEmail, `Your reservation of "${item.title}" ended`);
  expect(ended.links).toContain(`${SITE_URL}/r/${registry.slug}`);

  const { data: purchase } = await db.from("purchases").select("status").eq("registry_item_id", item.id).single();
  expect(purchase?.status).toBe("cancelled");

  // The item is back on the list for the next guest, and the owners never
  // heard about a gift that didn't happen.
  await page.goto(`/r/${registry.slug}`);
  await expect(page.getByRole("button", { name: "Gift this" })).toBeVisible();
  expect(await emailsTo(owner.email)).toHaveLength(0);
});

test("a guest on one of an item's lists gets that list's address, name and links", async ({ page }) => {
  // The sound machine's home is the baby registry. It's on a second list too,
  // which has another address.
  const { owner, registry, item } = await createRegistryWithItem();
  const { registry: second } = await createWishlist(owner.id, { settings: { shipping_address: "9 Lakeside Cabin Rd\nTahoe City, CA" } });
  const { error: placeError } = await db
    .from("registry_item_placements")
    .insert({ item_id: item.id, registry_id: second.id, added_by: owner.id });
  if (placeError) throw placeError;

  const guestEmail = uniqueEmail("guest");
  await page.goto(`/r/${second.slug}?item=${item.id}`);
  // The link names the item, so the page shows it first.
  const giftThis = page.getByRole("button", { name: "Gift this" }).first();
  await waitForReact(giftThis);
  await giftThis.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(item.title).first()).toBeVisible();
  await dialog.getByRole("button", { name: /^Reserve for/ }).click();
  // They have no account, so the form asks them to agree to the terms.
  await expect(dialog.getByText("By continuing, you agree to our terms of use.")).toBeVisible();
  await dialog.getByLabel("Your Name").fill("Glinda Guest");
  await dialog.getByLabel("Your Email").fill(guestEmail);
  await dialog.getByRole("button", { name: /^Reserve for/ }).click();
  await expect(dialog.getByText("9 Lakeside Cabin Rd")).toBeVisible();
  await expect(dialog.getByText("123 Main St")).toHaveCount(0);

  const reserved = await waitForEmail(guestEmail, `You reserved "${item.title}". It's held for 24 hours`);
  expect(reserved.html).toContain("9 Lakeside Cabin Rd");
  expect(reserved.html).not.toContain("123 Main St");
  expect(linkIn(reserved, /\/gift\/[0-9a-f-]+\?step=confirm$/)).toContain(`${SITE_URL}/r/${second.slug}/gift/`);

  // The reminder goes out later, from a job that only has the gift.
  const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
  await db
    .from("purchases")
    .update({ created_at: hoursFromNow(-17), reserved_until: hoursFromNow(7) })
    .eq("registry_item_id", item.id);
  await runReservationJob(page);
  const reminder = await waitForEmail(guestEmail, `Your reservation of "${item.title}" ends soon`);
  expect(reminder.html).toContain("9 Lakeside Cabin Rd");
  expect(linkIn(reminder, /\/gift\/[0-9a-f-]+\?step=confirm$/)).toContain(`/r/${second.slug}/gift/`);

  // Made private since, the second list stays out of the next email.
  await db.from("registries").update({ is_private: true, is_public: false }).eq("id", second.id);
  await db.from("purchases").update({ reserved_until: hoursFromNow(-1) }).eq("registry_item_id", item.id);
  await runReservationJob(page);
  const ended = await waitForEmail(guestEmail, `Your reservation of "${item.title}" ended`);
  expect(ended.links).toContain(`${SITE_URL}/r/${registry.slug}`);
  expect(ended.html).not.toContain(second.title);
});

test("managers of every list an item is on hear about its gift, each from their own list", async ({ page }) => {
  // The item's home is a wishlist Dana helps with. It's on the baby registry
  // too, which Casey helps with. Its link is from a store whose welcome box
  // opens with the first gift.
  const { owner, registry: baby } = await createRegistryWithItem();
  const { registry: wishlist, item } = await createWishlist(owner.id);
  const casey = await createAccount("Casey Comanager");
  const dana = await createAccount("Dana Comanager");
  await db.from("registry_items").update({ external_url: "https://www.amazon.com/dp/B0EXAMPLE1?colid=EXAMPLE&coliid=EXAMPLE1" }).eq("id", item.id);
  const { error: placeError } = await db
    .from("registry_item_placements")
    .insert({ item_id: item.id, registry_id: baby.id, added_by: owner.id });
  if (placeError) throw placeError;
  const { error: managerError } = await db.from("registry_managers").insert([
    { registry_id: baby.id, user_id: casey.id, role: "manager" },
    { registry_id: wishlist.id, user_id: dana.id, role: "manager" },
  ]);
  if (managerError) throw managerError;

  const guestEmail = uniqueEmail("guest");
  await reserveGift(page, { slug: wishlist.slug, name: "Glinda Guest", email: guestEmail });
  const reserved = await waitForEmail(guestEmail, /^You reserved/);
  await page.goto(linkIn(reserved, /\/gift\/[0-9a-f-]+\?step=confirm$/));
  const bought = page.getByRole("dialog").getByRole("button", { name: "Yes, I bought it" });
  await waitForReact(bought);
  await bought.click();

  const subject = `🎁 Glinda Guest bought "${item.title}"`;
  const perksLink = `${SITE_URL}/dashboard/registry/${baby.id}?tab=perks`;
  const toOwner = await waitForEmail(owner.email, subject);
  expect(toOwner.links).toContain(`${SITE_URL}/dashboard/registry/${wishlist.id}?highlight=${item.id}`);
  expect(toOwner.links).toContain(perksLink);
  const toCasey = await waitForEmail(casey.email, subject);
  expect(toCasey.links).toContain(`${SITE_URL}/dashboard/registry/${baby.id}?highlight=${item.id}`);
  expect(toCasey.links).toContain(perksLink);
  expect(toCasey.html).not.toContain(wishlist.title);
  const toDana = await waitForEmail(dana.email, subject);
  expect(toDana.links).toContain(`${SITE_URL}/dashboard/registry/${wishlist.id}?highlight=${item.id}`);
  expect(toDana.links).not.toContain(perksLink);
  // One each, though the owner has both lists.
  expect(await emailsTo(owner.email)).toHaveLength(1);

  // Days after the baby registry's date, its thank-you reminder has the gift.
  // The wishlist hides gifts from the owner, so only Casey gets it.
  const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await db
    .from("registries")
    .update({ settings: { ...wishlist.settings, hide_reservations: true } })
    .eq("id", wishlist.id);
  await db.from("registries").update({ event_date: daysAgo(4) }).eq("id", baby.id);
  await runReservationJob(page);
  const thanks = await waitForEmail(casey.email, `Say thanks for your gifts from ${baby.title}`);
  expect(thanks.html).toContain(item.title);
  expect(thanks.html).toContain("Glinda Guest");
  expect(await emailsTo(owner.email)).toHaveLength(1);
});

test("covering an item the owners bought names the list the guest was on", async ({ page }) => {
  const { owner, item } = await createRegistryWithItem();
  const { registry: second } = await createWishlist(owner.id);
  const { error } = await db
    .from("registry_item_placements")
    .insert({ item_id: item.id, registry_id: second.id, added_by: owner.id });
  if (error) throw error;
  await db.from("registry_items").update({ is_parent_purchased: true, quantity_fulfilled: 1 }).eq("id", item.id);

  const guestEmail = uniqueEmail("guest");
  await page.goto(`/r/${second.slug}?item=${item.id}`);
  const giftThis = page.getByRole("button", { name: "Gift this" }).first();
  await waitForReact(giftThis);
  await giftThis.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Your Name").fill("Glinda Guest");
  await dialog.getByLabel("Your Email").fill(guestEmail);
  await expect(dialog.getByText("By continuing, you agree to our terms of use.")).toBeVisible();
  await dialog.getByRole("button", { name: /^I sent/ }).click();
  await expect(dialog.getByRole("heading", { name: "Thank you!" })).toBeVisible();

  await expect.poll(async () => (await emailsTo(guestEmail)).length).toBe(1);
  const [email] = await emailsTo(guestEmail);
  expect(email.html).toContain(second.title);
  expect(linkIn(email, /\/gift\/[0-9a-f-]+\?step=release$/)).toContain(`/r/${second.slug}/gift/`);
});

test("a list's managers choose how long a reservation holds an item", async ({ page }) => {
  const { registry, item } = await createRegistryWithItem();
  const { data: row } = await db.from("registries").select("settings").eq("id", registry.id).single();
  await db
    .from("registries")
    .update({ settings: { ...((row?.settings as Record<string, unknown>) ?? {}), gift_hold_hours: 72 } })
    .eq("id", registry.id);

  const guestEmail = uniqueEmail("guest");
  await page.goto(`/r/${registry.slug}`);
  const giftThis = page.getByRole("button", { name: "Gift this" });
  await waitForReact(giftThis);
  await giftThis.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Reserve for 3 days" }).click();
  await expect(dialog.getByText(/We'll hold it for you for 3 days/)).toBeVisible();
  await dialog.getByLabel("Your Name").fill("Glinda Guest");
  await dialog.getByLabel("Your Email").fill(guestEmail);
  await dialog.getByRole("button", { name: "Reserve for 3 days" }).click();
  await expect(dialog.getByText("123 Main St")).toBeVisible();
  await waitForEmail(guestEmail, `You reserved "${item.title}". It's held for 3 days`);

  const { data: purchase } = await db
    .from("purchases")
    .select("created_at, reserved_until")
    .eq("registry_item_id", item.id)
    .single();
  const heldHours = (Date.parse(purchase!.reserved_until!) - Date.parse(purchase!.created_at)) / (60 * 60 * 1000);
  expect(Math.round(heldHours)).toBe(72);
});
