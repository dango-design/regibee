// A guest's baby shower, start to finish: the invitation arrives by email,
// the guest RSVPs, follows the gift link to the parents' baby registry,
// reserves a gift, buys it at the store and tells the parents. A second
// guest reserves and never comes back, to show the reminder and the end of
// the hold. Every step is saved as a screenshot, the emails included.
//
// Guests are on a phone, since most open an invitation from an email or a
// text. The host and the parents are on a laptop.

import { devices, expect, test, type Page } from "@playwright/test";
import { createAccount, CRON_SECRET, db, SHIPPING_ADDRESS, signIn, uniqueEmail, uniqueId, waitForReact } from "../fixtures";
import { linkIn, waitForEmail } from "../mailbox";
import { dateIn } from "../../src/lib/event-updates";
import { FlowCapture } from "./capture";

const ZONE = "America/Los_Angeles";
const TITLE = "Remi & Max's Baby Shower";
const LIST = "Remi & Max's Baby Registry";
const GIFT = "Aden + Anais Muslin Swaddles (4-pack)";

test.use({ deviceScaleFactor: 2, timezoneId: ZONE, locale: "en-US" });

/** The date `days` from today, in the event's time zone. */
function daysFromToday(days: number): string {
  const today = new Date(`${dateIn(ZONE)}T12:00:00Z`);
  today.setUTCDate(today.getUTCDate() + days);
  return today.toISOString().slice(0, 10);
}

/** Picks an RSVP answer. A click before the page's scripts load does nothing, so it's tried again. */
async function answer(page: Page, label: string) {
  await expect(async () => {
    await page.getByRole("button", { name: label }).click();
    await expect(page.getByRole("button", { name: label })).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();
}

/** The "Gift this" button on one item's card. */
function giftThis(page: Page, title: string) {
  return page
    .locator("div")
    .filter({ has: page.getByText(title, { exact: true }) })
    .filter({ has: page.getByRole("button", { name: "Gift this" }) })
    .last()
    .getByRole("button", { name: "Gift this" });
}

test("baby shower guest flow", async ({ page, browser }) => {
  test.setTimeout(600_000);
  const flow = new FlowCapture(
    "baby-shower-guest",
    "Baby shower guest flow",
    "A friend hosts a baby shower for Remi & Max and links their baby registry. Ann is invited by email. She RSVPs, picks a gift from the registry, reserves it, buys it at the store and tells the parents. Ben reserves one too and never comes back.",
  );
  flow.notes({
    lanes: {
      host: { label: "Host & parents", sub: "on a laptop" },
      guest: { label: "Guests", sub: "on a phone" },
    },
    devices:
      "Guests are on a phone, since most open an invitation from an email or a text. The host and the parents are on a laptop. The store's own checkout isn't shown: the test stops at the link to it.",
    notCovered: [
      "A guest with a Regibee account, who sees the shower under Invited on their Events tab.",
      "An item the parents already bought (\"Bought early\"), which guests cover by sending its price.",
      "Gift funds, group gifts, and items on the parents' own store registry, where one tap reserves and opens the store.",
      "\"I already bought this\" on the gift dialog, for a guest who bought the gift before opening the list.",
      "Releasing a reservation by hand, and the parents hiding what's been reserved.",
      "The phone app's own invitation and registry screens.",
    ],
    noticed: [
      "The registry page doesn't link back to the shower, so a guest who opened it from the invitation has no way back but the browser's back button.",
      "Progress counts differently for guests and parents. Once Ben reserves the crib, guests see \"1 of 4 items gifted\" while the parents still see 0 of 4. Ann's bought swaddle pack counts for neither, since it's 1 of 2.",
      "On the parents' Items tab, the swaddles card says only \"1 of 2 available\". Who gave it is on Gift Activity.",
    ],
  });
  const HOST = "Glinda (host)";
  const PARENTS = "Remi (parent)";

  // Who's in it. Remi and Max own the registry. Glinda, a friend, hosts the
  // shower. Ann and Ben are guests with no account.
  const remi = await createAccount("Remi Owens");
  const glinda = await createAccount("Glinda Upland");
  const annEmail = uniqueEmail("ann");
  const benEmail = uniqueEmail("ben");
  const id = uniqueId();

  const { data: registry, error: registryError } = await db
    .from("registries")
    .insert({
      owner_id: remi.id,
      title: LIST,
      slug: `remi-and-max-${id}`,
      registry_type: "baby",
      parent_names: "Remi & Max",
      event_date: daysFromToday(70),
      settings: { shipping_address: SHIPPING_ADDRESS },
    })
    .select("id, slug")
    .single();
  if (registryError) throw registryError;
  const { data: categories, error: categoryError } = await db
    .from("categories")
    .insert([
      { registry_id: registry.id, name: "Nursery & Sleep", sort_order: 0 },
      { registry_id: registry.id, name: "Feeding", sort_order: 1 },
    ])
    .select("id, name");
  if (categoryError) throw categoryError;
  const nursery = categories.find((c) => c.name === "Nursery & Sleep")!.id;
  const feeding = categories.find((c) => c.name === "Feeding")!.id;
  const unsplash = (photo: string) => `https://images.unsplash.com/${photo}?w=300&h=300&fit=crop`;
  // A bulk insert sends every column any row names, so each row names the same ones.
  const items = [
    {
      registry_id: registry.id,
      category_id: nursery,
      title: "Babyletto Hudson 3-in-1 Convertible Crib",
      external_url: "https://www.target.com/p/babyletto-hudson-3-in-1-convertible-crib/-/A-50000001",
      image_url: unsplash("photo-1522771739844-6a9f6d5f14af"),
      price: 399,
      quantity_needed: 1,
      is_essential: true,
    },
    {
      registry_id: registry.id,
      category_id: nursery,
      title: GIFT,
      external_url: "https://www.target.com/p/aden-anais-muslin-swaddles-4pk/-/A-50000002",
      image_url: unsplash("photo-1519689680058-324335c77eba"),
      price: 39.99,
      quantity_needed: 2,
      notes: "Neutral colors, please!",
    },
    {
      registry_id: registry.id,
      category_id: nursery,
      title: "Hatch Rest+ Sound Machine",
      external_url: "https://www.target.com/p/hatch-rest-sound-machine/-/A-50000003",
      image_url: unsplash("photo-1590074072786-a66914d668f1"),
      price: 69.99,
      quantity_needed: 1,
    },
    {
      registry_id: registry.id,
      category_id: feeding,
      title: "Dr. Brown's Bottle Starter Set",
      external_url: "https://www.target.com/p/dr-browns-bottle-starter-set/-/A-50000004",
      price: 44.99,
      quantity_needed: 1,
    },
  ].map((item) => ({ image_url: null, is_essential: false, notes: null, ...item }));
  const { error: itemError } = await db.from("registry_items").insert(items);
  if (itemError) throw itemError;

  const { data: event, error: eventError } = await db
    .from("events")
    .insert({
      owner_id: glinda.id,
      slug: `remi-max-shower-${id}`,
      event_type: "baby_shower",
      title: TITLE,
      hosted_by: "Glinda Upland",
      event_date: daysFromToday(28),
      start_time: "14:00:00",
      end_time: "17:00:00",
      time_zone: ZONE,
      location_name: "Glinda's house",
      location_address: "456 Emerald Ave\nSan Francisco, CA 94110",
      message: "Join us for tea, cake and games as we celebrate Remi & Max and the baby on the way!",
      image_url: "/demo/baby-shower-invitation.svg",
      rsvp_by: daysFromToday(18),
      max_party_size: 2,
      email_host_on_rsvp: true,
    })
    .select("id, slug")
    .single();
  if (eventError) throw eventError;
  const { error: linkError } = await db
    .from("event_registries")
    .insert({ event_id: event.id, registry_id: registry.id, linked_by: glinda.id });
  if (linkError) throw linkError;
  const { error: guestError } = await db.from("event_guests").insert([
    { event_id: event.id, name: "Ann Rivera", email: annEmail, token: crypto.randomUUID().replace(/-/g, "") },
    { event_id: event.id, name: "Ben Okafor", email: benEmail, token: crypto.randomUUID().replace(/-/g, "") },
  ]);
  if (guestError) throw guestError;

  const phone = async () => {
    const context = await browser.newContext({ ...devices["Pixel 7"], deviceScaleFactor: 2, timezoneId: ZONE, locale: "en-US" });
    return context.newPage();
  };

  // ── The invitation arrives ──────────────────────────────────────────────
  flow.phase("The invitation arrives", "The host has planned the shower and linked the parents' registry. She emails the guests.");
  await signIn(page, glinda);
  await page.goto(`/dashboard/events/${event.id}`);
  await waitForReact(page.getByRole("button", { name: "Send invitations" }));
  await page.getByRole("button", { name: "Send invitations" }).click();
  await expect(page.getByText(/Email the invitation to 2 guests now\?/)).toBeVisible();
  await flow.page(page, {
    id: "host-sends",
    trigger: "Glinda has added Ann and Ben to the guest list",
    lane: "host",
    who: HOST,
    title: "The host sends the invitations",
    note: "Where the guest's flow starts. The site asks before it emails anyone.",
  });
  await page.getByRole("button", { name: "Send", exact: true }).click();
  const inviteEmail = await waitForEmail(annEmail, /./);
  await flow.email(browser, inviteEmail, {
    id: "email-invitation",
    via: "Send",
    who: "Ann (guest)",
    title: "Email: the invitation",
    note: "Ann's own RSVP link. Replies to the email go to the host.",
  });

  // ── Ann RSVPs ───────────────────────────────────────────────────────────
  flow.phase("RSVP", "Ann opens her link and replies. No account is needed.");
  const ann = await phone();
  await ann.goto(linkIn(inviteEmail, /\/e\//));
  await waitForReact(ann.getByRole("button", { name: "Going" }));
  await flow.page(ann, {
    id: "invitation",
    via: "RSVP",
    lane: "guest",
    who: "Ann (guest)",
    title: "The invitation",
    note: "The link knows who Ann is. The details list the parents' registry under gifts.",
  });

  await answer(ann, "Going");
  await ann.getByLabel("Private note to the host (optional)").fill("So excited for them! I'll bring a book for the baby.");
  await flow.page(ann, {
    id: "rsvp-form",
    via: "Going",
    focus: ann.getByRole("button", { name: "Send RSVP" }),
    lane: "guest",
    who: "Ann (guest)",
    title: "Ann fills in her RSVP",
    note: "Going, just her, and a note to the host.",
  });
  await ann.getByRole("button", { name: "Send RSVP" }).click();
  await expect(ann.getByRole("heading", { name: /You're going/ })).toBeVisible();
  await flow.page(ann, {
    id: "rsvp-done",
    via: "Send RSVP",
    lane: "guest",
    who: "Ann (guest)",
    title: "Reply sent",
    note: "Her answer, a way to change it, and the registry link still in the details.",
  });
  const goingEmail = await waitForEmail(annEmail, /^You're going to /);
  await flow.email(browser, goingEmail, {
    id: "email-going",
    via: "To the guest",
    who: "Ann (guest)",
    title: "Email: Ann's confirmation",
    note: "Sent right after she replies, with a calendar file.",
  });

  // ── Ann picks a gift ────────────────────────────────────────────────────
  flow.phase("Pick a gift", "From the invitation, Ann opens the parents' registry and chooses something.");
  await ann.getByRole("link", { name: new RegExp(LIST) }).first().click();
  await ann.waitForURL(new RegExp(`/r/${registry.slug}$`));
  const annGiftThis = giftThis(ann, GIFT);
  await waitForReact(annGiftThis);
  await flow.page(ann, {
    id: "registry",
    after: "rsvp-done",
    via: LIST,
    lane: "guest",
    who: "Ann (guest)",
    title: "The parents' baby registry",
    note: "Opened from the invitation's gift link, which tells the list she's a guest of the shower.",
  });

  await annGiftThis.click();
  const dialog = ann.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: `Gift the ${GIFT}` })).toBeVisible();
  await dialog.getByRole("button", { name: /Reserve for 24 hours|View address/ }).first().click();
  // The invitation's link may have filled these in already.
  const name = dialog.getByLabel("Your Name");
  if (!(await name.inputValue())) await name.fill("Ann Rivera");
  const email = dialog.getByLabel("Your Email");
  if (!(await email.inputValue())) await email.fill(annEmail);
  await dialog.getByLabel("Message (optional)").fill("Congratulations, you two! Can't wait to meet the little one.");
  await flow.page(ann, {
    id: "gift-form",
    via: "Gift this → Reserve for 24 hours",
    focus: dialog,
    lane: "guest",
    who: "Ann (guest)",
    title: "Reserve: who it's from",
    note: "Her name, email and a message for the parents. Reserving holds the item and reveals the shipping address.",
  });

  // ── Ann reserves and buys it ────────────────────────────────────────────
  flow.phase("Reserve and buy", "The item is held for Ann while she buys it at the store, then she tells the parents.");
  // The store opens in a new tab. The test never leaves for the real store.
  await ann.context().route("https://www.target.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Target</title><p style='font:20px sans-serif;padding:24px'>The store's page</p>" }),
  );
  await dialog.getByRole("button", { name: "Reserve for 24 hours" }).click();
  await expect(dialog.getByText("123 Main St")).toBeVisible();
  await flow.page(ann, {
    id: "ship-to",
    via: "Reserve for 24 hours",
    focus: dialog,
    lane: "guest",
    who: "Ann (guest)",
    title: "Reserved: ship it to the parents",
    note: "The item is now held for her. The parents' address, and one button that copies it and opens the store.",
  });

  const reservedEmail = await waitForEmail(annEmail, new RegExp(`^You reserved`));
  await flow.email(browser, reservedEmail, {
    id: "email-reserved",
    via: "To the guest",
    who: "Ann (guest)",
    title: "Email: you reserved it",
    note: "How long it's held, the address, and links to say she bought it or cancel. The parents hear nothing yet.",
  });

  const [store] = await Promise.all([
    ann.context().waitForEvent("page"),
    dialog.getByRole("link", { name: /Copy address & shop at|Shop at/ }).click(),
  ]);
  await store.waitForLoadState();
  // Checkout happens at the store. Coming back to Regibee's tab asks whether she bought it.
  await store.close();
  await ann.bringToFront();
  const confirmHeading = dialog.getByRole("heading", { name: `Did you buy the ${GIFT}?` });
  try {
    await expect(confirmHeading).toBeVisible({ timeout: 3000 });
  } catch {
    // Headless tabs don't always report coming back into view. Say so the
    // way a browser would.
    await ann.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(confirmHeading).toBeVisible();
  }
  await flow.page(ann, {
    id: "did-you-buy",
    after: "ship-to",
    via: "Copy address and open Target, check out, come back",
    focus: dialog,
    lane: "guest",
    who: "Ann (guest)",
    title: "Back from the store: did you buy it?",
    note: "Returning to the tab asks. The \"I bought it\" link in her email opens this same question.",
  });

  await dialog.getByRole("button", { name: "Yes, I bought it" }).click();
  await expect(dialog.getByRole("heading", { name: "Thank you!" })).toBeVisible();
  await flow.page(ann, {
    id: "thank-you",
    via: "Yes, I bought it",
    focus: dialog,
    lane: "guest",
    who: "Ann (guest)",
    title: "Thank you!",
    note: "The gift is saved as bought. The parents get an email now.",
  });

  const confirmedEmail = await waitForEmail(annEmail, /^Your gift is confirmed/);
  await flow.email(browser, confirmedEmail, {
    id: "email-confirmed",
    via: "To the guest",
    who: "Ann (guest)",
    title: "Email: your gift is confirmed",
    note: "A record for Ann, with a link to undo it if she has to.",
  });
  const parentsEmail = await waitForEmail(remi.email, /bought/);
  await flow.email(browser, parentsEmail, {
    id: "email-parents",
    after: "thank-you",
    via: "To the parents",
    who: PARENTS,
    title: "Email: the parents hear",
    note: "Who it's from, what it is and her message. Sent to each manager of the list, unless they chose a daily summary or none.",
  });

  // Later, on the same phone: the browser remembers her gift.
  const annLater = await ann.context().newPage();
  await ann.close();
  await annLater.goto(`/r/${registry.slug}`);
  await expect(annLater.getByText(GIFT).first()).toBeVisible();
  await flow.page(annLater, {
    id: "registry-after",
    after: "thank-you",
    via: "Later, back on the registry",
    lane: "guest",
    who: "Ann (guest)",
    title: "The registry after her gift",
    note: "One of the two swaddle packs is given. On the phone she used, the list remembers which gift is hers.",
  });

  await signIn(page, remi);
  await page.goto(linkIn(parentsEmail, /\/dashboard\/registry\//));
  await expect(page.getByText(GIFT).first()).toBeVisible();
  await flow.page(page, {
    id: "parents-list",
    after: "email-parents",
    via: "See it on your list",
    lane: "host",
    who: PARENTS,
    title: "The parents' list",
    note: "Remi opens the list from the email. The item now reads 1 of 2 available, and Gift Activity has one gift.",
  });
  const activity = page.getByRole("tab", { name: /Gift Activity/ }).or(page.getByRole("button", { name: /Gift Activity/ })).first();
  await waitForReact(activity);
  await activity.click();
  await expect(page.getByText("Ann Rivera").first()).toBeVisible();
  await flow.page(page, {
    id: "parents-activity",
    via: "Gift Activity",
    lane: "host",
    who: PARENTS,
    title: "Gift Activity: who gave what",
    note: "Ann's gift with her message, for the thank-you notes.",
  });

  // ── Ben reserves and never comes back ───────────────────────────────────
  flow.phase("If a guest doesn't come back", "Ben reserves the crib and never says he bought it. A job reminds him, then lets it go.");
  const ben = await phone();
  const { data: benRow } = await db.from("event_guests").select("token").eq("event_id", event.id).eq("name", "Ben Okafor").single();
  await ben.goto(`/e/${event.slug}/gifts?g=${benRow!.token}&to=${registry.slug}`);
  await ben.waitForURL(new RegExp(`/r/${registry.slug}$`));
  const crib = "Babyletto Hudson 3-in-1 Convertible Crib";
  const benGiftThis = giftThis(ben, crib);
  await waitForReact(benGiftThis);
  await benGiftThis.click();
  const benDialog = ben.getByRole("dialog");
  await benDialog.getByRole("button", { name: /Reserve for 24 hours|View address/ }).first().click();
  const benName = benDialog.getByLabel("Your Name");
  if (!(await benName.inputValue())) await benName.fill("Ben Okafor");
  const benMail = benDialog.getByLabel("Your Email");
  if (!(await benMail.inputValue())) await benMail.fill(benEmail);
  await benDialog.getByRole("button", { name: "Reserve for 24 hours" }).click();
  await expect(benDialog.getByText("123 Main St")).toBeVisible();
  await benDialog.getByRole("button", { name: "Close" }).click();
  await expect(benDialog).toBeHidden();
  await flow.page(ben, {
    id: "ben-finish-later",
    after: "email-invitation",
    via: "Ben: gift link, Gift this, Reserve for 24 hours, Close",
    lane: "guest",
    who: "Ben (guest)",
    title: "Ben reserves the crib, then leaves",
    note: "The registry shows the crib as reserved by him, with a way to complete or cancel it.",
  });
  await waitForEmail(benEmail, /^You reserved/);

  // Time passes: 17 hours of a 24-hour hold.
  const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
  const { data: cribRow } = await db.from("registry_items").select("id").eq("registry_id", registry.id).eq("title", crib).single();
  await db
    .from("purchases")
    .update({ created_at: hoursFromNow(-17), reserved_until: hoursFromNow(7) })
    .eq("registry_item_id", cribRow!.id);
  const runHolds = () => page.request.get("/api/cron/gift-holds", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  expect((await runHolds()).status()).toBe(200);
  const reminder = await waitForEmail(benEmail, /ends soon/);
  await flow.email(browser, reminder, {
    id: "email-reminder",
    trigger: "An hourly job, two thirds of the way through the hold",
    who: "Ben (guest)",
    title: "Email: your reservation ends soon",
    note: "One reminder, with links to say he bought it or let it go.",
  });

  await db.from("purchases").update({ reserved_until: hoursFromNow(-1) }).eq("registry_item_id", cribRow!.id);
  expect((await runHolds()).status()).toBe(200);
  const ended = await waitForEmail(benEmail, /ended/);
  await flow.email(browser, ended, {
    id: "email-ended",
    via: "The hold runs out",
    who: "Ben (guest)",
    title: "Email: your reservation ended",
    note: "The crib is back on the registry for the next guest. The parents never heard about it.",
  });
});
