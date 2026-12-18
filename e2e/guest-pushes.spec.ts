// Pushes to an event's guests, next to their emails
// (src/lib/guest-push-server.ts): who gets one, what it says, and the
// invitation it opens. push-catcher.mjs catches them.

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "./test";
import { CRON_SECRET, createAccount, createExchangeEvent, db, openComposer, saveEventEdits, sendFromComposer, signIn, uniqueEmail, uniqueId, waitForReact } from "./fixtures";
import { localSupabase } from "./local-supabase";
import { emailsTo, waitForEmail } from "./mailbox";
import { addPhone, pushesTo, waitForPush } from "./pushes";
import { dateIn, nextDate } from "../src/lib/event-updates";

type Account = Awaited<ReturnType<typeof createAccount>>;

async function createParty(hostId: string, details: Record<string, unknown>, guests: Record<string, unknown>[]) {
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: hostId, slug: `e2e-push-${id}`, title: `Party ${id}`, event_type: "birthday", ...details })
    .select("id, slug, title")
    .single();
  if (error) throw error;
  const rows = guests.map((g) => ({ event_id: event.id, token: randomUUID().replace(/-/g, ""), ...g }));
  const { data: saved, error: guestError } = await db.from("event_guests").insert(rows).select("id, name, token");
  if (guestError) throw guestError;
  return { event, opens: { path: "/", opens: `/e/${event.slug}?mine=1` }, tokenOf: (name: string) => saved.find((g) => g.name === name)!.token as string };
}

/** The pushes an account was sent, from the log, which the migration lets take the new kinds. */
const kindsFor = async (userId: string) =>
  ((await db.from("push_sends").select("kind").eq("user_id", userId).order("id")).data ?? []).map((row) => row.kind);

/** Asks for the invitation as the phone app does after a tap, signed in as `account` or signed out. */
async function ownInvitation(slug: string, account: Account | null) {
  const { apiUrl, anonKey } = localSupabase();
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (account) {
    const app = createClient(apiUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await app.auth.signInWithPassword({ email: account.email, password: account.password });
    if (error) throw error;
    headers.authorization = `Bearer ${data.session.access_token}`;
  }
  const response = await fetch("http://localhost:3100/api/app/data", {
    method: "POST",
    headers,
    body: JSON.stringify({ loader: "invitationPage", args: [slug, null, true] }),
  });
  expect(response.ok).toBe(true);
  return (await response.json()).data as { guestToken: string | null };
}

test("an invitation reaches the phones of guests with an account, and opens as them", async ({ page }) => {
  const [host, coHost, ann, bea, stranger] = await Promise.all(
    ["Hal Host", "Cora Cohost", "Ann Email", "Bea Linked", "Stan Stranger"].map((name) => createAccount(name)),
  );
  const noAccount = uniqueEmail("nora");
  const { event, opens, tokenOf } = await createParty(host.id, { event_date: "2027-03-14" }, [
    // Matched by the account's email, and by the account the host invited, whose address here is another one.
    { name: "Ann", email: ann.email },
    { name: "Bea", email: uniqueEmail("bea-work"), profile_id: bea.id },
    { name: "Nora", email: noAccount },
    { name: "Cora", email: coHost.email },
  ]);
  await db.from("event_hosts").insert({ event_id: event.id, user_id: coHost.id, role: "edit" });
  const [annPhone, beaPhone, coHostPhone] = await Promise.all([ann, bea, coHost].map((a) => addPhone(a.id)));

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  await openComposer(page, /^Send invitations?/);
  await sendFromComposer(page);

  const title = `You're invited: ${event.title}`;
  for (const phone of [annPhone, beaPhone]) {
    const push = await waitForPush(phone, title);
    expect(push.body).toBe("From Hal Host");
    // No RSVP token: anyone who has it can answer as the guest.
    expect(push.data).toEqual(opens);
  }
  await expect.poll(() => kindsFor(ann.id)).toEqual(["invitation"]);
  // Everyone got the email. A co-host on the guest list gets no push.
  for (const email of [ann.email, noAccount, coHost.email]) await waitForEmail(email, title);
  expect(await pushesTo(coHostPhone)).toEqual([]);

  expect((await ownInvitation(event.slug, ann)).guestToken).toBe(tokenOf("Ann"));
  expect((await ownInvitation(event.slug, bea)).guestToken).toBe(tokenOf("Bea"));
  for (const other of [stranger, coHost, null]) {
    expect((await ownInvitation(event.slug, other)).guestToken).toBeNull();
  }
});

test("a guest gets a push for a message, a new time and a deleted event", async ({ page }) => {
  test.setTimeout(90_000);
  const host = await createAccount("Hal Host");
  const ann = await createAccount("Ann Guest");
  const phone = await addPhone(ann.id);
  const { event, opens } = await createParty(
    host.id,
    { event_date: "2027-03-14", start_time: "14:00", time_zone: "America/Los_Angeles", location_name: "The park" },
    [{ name: "Ann", email: ann.email, rsvp_status: "yes", invited_at: new Date().toISOString() }],
  );

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const messageDialog = page.getByRole("dialog");
  await expect(async () => {
    await page.getByRole("button", { name: "Message guests" }).click();
    await expect(messageDialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  await messageDialog.getByLabel("Subject").fill("Where to park");
  await messageDialog.getByRole("textbox", { name: "Message" }).fill("Parking is behind the building.");
  await messageDialog.getByRole("button", { name: /^Send/ }).click();
  const message = await waitForPush(phone, "Hal Host: Where to park");
  expect(message.body).toBe("Parking is behind the building.");
  expect(message.data).toEqual(opens);

  await page.goto(`/dashboard/events/${event.id}/edit`);
  await waitForReact(page.getByRole("button", { name: "Save changes" }));
  await page.getByLabel("Starts").fill("15:30");
  await saveEventEdits(page);
  await page.getByRole("dialog", { name: "Tell guests about the new time?" }).getByRole("button", { name: /^Send to/ }).click();
  const change = await waitForPush(phone, `New time: ${event.title}`);
  expect(change.body).toBe("Sunday, March 14, 2027 · 3:30 PM PDT");
  // Saving the form can change the event's link, which follows its title.
  const { data: saved } = await db.from("events").select("slug").eq("id", event.id).single();
  expect(change.data).toEqual({ path: "/", opens: `/e/${saved!.slug}?mine=1` });

  await page.waitForURL(`**/dashboard/events/${event.id}?tab=settings`);
  const moreActions = page.getByRole("button", { name: "More actions" }).first();
  await waitForReact(moreActions);
  await moreActions.click();
  await page.getByRole("menuitem", { name: "Delete event" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete this event?" });
  await dialog.getByLabel("Type “I want to delete this event” to confirm").fill("I want to delete this event");
  await dialog.getByRole("button", { name: "Delete event" }).click();
  // Its invitation is gone, so the push opens Home.
  expect((await waitForPush(phone, `Cancelled: ${event.title}`)).data).toEqual({ path: "/" });

  await expect.poll(() => kindsFor(ann.id)).toEqual(["event_message", "event_change", "event_cancelled"]);
});

test("the daily reminders reach a guest's phone once", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const ann = await createAccount("Ann Guest");
  const phone = await addPhone(ann.id);
  const today = dateIn(null);
  const replyBy = nextDate(nextDate(nextDate(today)));
  const reply = await createParty(
    host.id,
    { event_date: nextDate(replyBy), rsvp_by: replyBy, remind_day_before: false },
    [{ name: "Ann", email: ann.email, invited_at: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString() }],
  );
  const tomorrow = await createParty(
    host.id,
    { event_date: nextDate(dateIn("America/Los_Angeles")), start_time: "14:00", time_zone: "America/Los_Angeles" },
    [{ name: "Ann", email: ann.email, rsvp_status: "yes" }],
  );

  const run = () => page.request.get("/api/cron/event-reminders", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  expect((await run()).status()).toBe(200);
  const asked = await waitForPush(phone, `Reminder: will you be at ${reply.event.title}?`);
  expect(asked.data).toEqual(reply.opens);
  const dayBefore = await waitForPush(phone, `Tomorrow: ${tomorrow.event.title}`);
  expect(dayBefore.body).toMatch(/^2 PM/);
  expect(dayBefore.data).toEqual(tomorrow.opens);

  await run();
  await page.waitForTimeout(1500);
  expect(await pushesTo(phone)).toHaveLength(2);
  expect((await kindsFor(ann.id)).sort()).toEqual(["day_before", "rsvp_reminder"]);
});

test("a gift exchange reaches the giver's phone without naming who they drew", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const host = await createAccount("Hal Host");
  const ann = await createAccount("Ann Giver");
  const phone = await addPhone(ann.id);
  const { event, guests } = await createExchangeEvent(host.id, [
    { name: "Ann", email: ann.email },
    { name: "Dot", email: null },
    { name: "Beatrix", email: uniqueEmail("beatrix") },
    { name: "Callum", email: uniqueEmail("callum") },
  ]);
  const opens = { path: "/", opens: `/e/${event.slug}?mine=1` };
  const idOf = (name: string) => guests.find((g) => g.name === name)!.id;
  await db.from("event_guests").update({ in_exchange: true, rsvp_status: "yes" }).eq("event_id", event.id);
  // Dot is Ann's kid with no address, so Dot's name goes to Ann's email too.
  await db.from("event_guests").update({ household_id: idOf("Ann") }).in("id", [idOf("Ann"), idOf("Dot")]);
  await db.from("event_guests").update({ is_kid: true }).eq("id", idOf("Dot"));
  // The reminder goes three days before.
  const inThreeDays = nextDate(nextDate(nextDate(dateIn(null))));
  await db.from("events").update({ event_date: inThreeDays }).eq("id", event.id);

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=exchange`);
  const drawNames = page.getByRole("button", { name: "Draw names" });
  await waitForReact(drawNames);
  await drawNames.click();
  await page.getByRole("button", { name: "Draw names" }).click();
  await expect(page.getByRole("button", { name: "Draw again" })).toBeVisible();

  const drew = `Your Secret Santa name for ${event.title}`;
  const draw = await waitForPush(phone, drew);
  expect(draw.body).toBe("See who you drew.");
  expect(draw.data).toEqual(opens);
  // Two emails, hers and Dot's, and one push, which opens hers.
  await expect.poll(async () => (await emailsTo(ann.email)).filter((email) => email.subject === drew).length).toBe(2);

  const { data: row } = await db.from("event_guests").select("giftee_id").eq("id", idOf("Ann")).single();
  const giftee = guests.find((g) => g.id === row!.giftee_id)!;
  const theirs = await (await browser.newContext()).newPage();
  await theirs.goto(giftee.rsvpPath);
  const change = theirs.getByRole("button", { name: "Change your answer or wishlist" });
  await waitForReact(change);
  await change.click();
  await theirs.getByRole("textbox", { name: "Your wishlist", exact: true }).fill("https://example.com/wishlist");
  await theirs.getByRole("button", { name: /^(Send|Update|Save)/ }).click();
  const wishlist = await waitForPush(phone, `The person you drew added a wishlist for ${event.title}`);
  expect(wishlist.body).toBeUndefined();
  expect(wishlist.data).toEqual(opens);
  await waitForEmail(ann.email, `${giftee.name} added a wishlist for ${event.title}`);

  const cron = await page.request.get("/api/cron/event-reminders", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  expect(cron.status()).toBe(200);
  const reminder = await waitForPush(phone, `Reminder: your Secret Santa gift for ${event.title}`);
  expect(reminder.body).toBe("The event is in 3 days.");
  expect(reminder.data).toEqual(opens);

  await expect.poll(() => kindsFor(ann.id)).toEqual(["exchange_draw", "exchange_wishlist", "exchange_reminder"]);
  const pushes = await pushesTo(phone);
  expect(pushes).toHaveLength(3);
  for (const name of ["Dot", "Beatrix", "Callum"]) expect(JSON.stringify(pushes)).not.toContain(name);
});

test("a guest taken off the sign-up sheet gets a push", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const ann = await createAccount("Ann Guest");
  const phone = await addPhone(ann.id);
  const { event, opens } = await createParty(host.id, { event_type: "potluck" }, [{ name: "Ann", email: ann.email, rsvp_status: "yes" }]);
  const { data: guest } = await db.from("event_guests").select("id").eq("event_id", event.id).single();
  await db.from("signup_sheets").insert({ event_id: event.id, title: "Bring a dish" });
  const { data: items, error } = await db
    .from("signup_items")
    .insert([
      { event_id: event.id, label: "Side", needed: 3, sort_order: 0 },
      { event_id: event.id, label: "Dessert", needed: 3, sort_order: 1 },
    ])
    .select("id");
  if (error) throw error;
  const { error: claimError } = await db.from("signup_claims").insert(items.map((item) => ({ item_id: item.id, guest_id: guest!.id, note: null })));
  if (claimError) throw claimError;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=signups`);
  const sheet = page.getByRole("region", { name: "Bring a dish" });
  const dialog = page.getByRole("dialog", { name: /^Remove / });
  const title = `Change to your sign-up: ${event.title}`;
  await expect(async () => {
    await sheet.getByRole("button", { name: /More actions for Dessert/ }).click();
    await page.getByRole("menuitem", { name: "Remove row" }).click({ timeout: 1000 });
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  await dialog.getByRole("button", { name: "Remove row" }).click();
  const push = await waitForPush(phone, title);
  expect(push.body).toBe("Hal Host removed something you signed up for.");
  expect(push.data).toEqual(opens);
  await expect(dialog).toBeHidden();

  await sheet.getByRole("button", { name: "More actions for the sign-up sheet" }).click();
  await page.getByRole("menuitem", { name: "Remove sheet" }).click();
  await dialog.getByRole("button", { name: "Remove sheet" }).click();
  await expect.poll(async () => (await pushesTo(phone)).map((p) => p.body)).toEqual([
    "Hal Host removed something you signed up for.",
    "Hal Host removed the sign-up sheet.",
  ]);
  await expect.poll(() => kindsFor(ann.id)).toEqual(["signup_removed", "signup_removed"]);
});
