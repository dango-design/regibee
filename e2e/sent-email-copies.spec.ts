// Regibee keeps each email to an event's guests as it was sent
// (src/lib/sent-emails-server.ts). A host who opens one later sees what the
// guest got, whatever has changed on the event since.

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type FrameLocator, type Locator, type Page } from "./test";
import { CRON_SECRET, createAccount, db, signIn, uniqueEmail, uniqueId } from "./fixtures";
import { localSupabase } from "./local-supabase";
import { waitForEmail } from "./mailbox";

const day = (n: number) => new Date(Date.now() + n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
const longDay = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

async function createEvent(hostId: string, columns: Record<string, unknown>, names: string[]) {
  const id = uniqueId();
  const { data: event } = await db
    .from("events")
    .insert({ owner_id: hostId, slug: `e2e-copies-${id}`, title: `Garden party ${id}`, event_type: "other", time_zone: "UTC", ...columns })
    .select("id, slug, title")
    .single()
    .throwOnError();
  const { data: guests } = await db
    .from("event_guests")
    .insert(names.map((name) => ({ event_id: event.id, name, email: uniqueEmail(name.split(" ")[0].toLowerCase()), token: randomUUID().replace(/-/g, "") })))
    .select("id, name, email, token")
    .throwOnError();
  return { event, guests: names.map((name) => guests.find((g) => g.name === name)! as { id: string; name: string; email: string; token: string }) };
}

/** Runs one of the website's actions as the account, the way the phone app does. */
async function appCaller(page: Page, account: { email: string; password: string }) {
  const { apiUrl, anonKey } = localSupabase();
  const { data } = await createClient(apiUrl, anonKey, { auth: { persistSession: false } }).auth.signInWithPassword(account);
  return async (action: string, args: unknown[]) => {
    const res = await page.request.post("/api/app/action", {
      headers: { authorization: `Bearer ${data.session!.access_token}` },
      data: { action, args },
    });
    expect(res.ok()).toBe(true);
    const answer = await res.json();
    return answer.result ?? answer;
  };
}

/** Opens an email from its row on the Messages tab. */
async function openRow(page: Page, name: string | RegExp) {
  const dialog = page.getByRole("dialog");
  await expect(async () => {
    await page.getByRole("button", { name, exact: typeof name === "string" }).first().click();
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  return { dialog, shown: dialog.frameLocator('iframe[title="The email"]').locator("body") };
}

/** Clicks a link in the email. It opens the event's plain page in a new tab, never as the guest. */
async function followsToInvitation(page: Page, shown: Locator | FrameLocator, slug: string) {
  const [invitation] = await Promise.all([page.waitForEvent("popup"), shown.getByRole("link", { name: "RSVP", exact: true }).click()]);
  await expect(invitation).toHaveURL((url) => url.pathname === `/e/${slug}` && !url.searchParams.has("g"));
  await expect(invitation.getByRole("heading", { name: "Pool party" }).first()).toBeVisible();
  await invitation.close();
}

test("an invitation opens as each guest got it after the event changes", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const host = await createAccount("Hana Host");
  const street = "1450 Sunnyside Ave";
  const { event, guests } = await createEvent(
    host.id,
    { event_date: day(40), location_address: `${street}\nBerkeley, CA 94703`, hide_address: true, address_after_rsvp: true },
    ["Glinda Upland", "Nessa Thropp"],
  );
  const [glinda, nessa] = guests;
  // Nessa answered before her invitation went, so it has the full address.
  await db.from("event_guests").update({ rsvp_status: "yes", responded_at: new Date().toISOString() }).eq("id", nessa.id).throwOnError();

  await signIn(page, host);
  const call = await appCaller(page, host);
  expect(await call("events.sendEventInvites", [event.id, [glinda.id, nessa.id]])).toMatchObject({ error: null, sent: 2 });
  const toGlinda = await waitForEmail(glinda.email, `You're invited: ${event.title}`);
  expect(toGlinda.html).not.toContain(street);

  // Two versions, with nothing in them that belongs to a guest.
  const { data: send } = await db.from("event_sends").select("id, content").eq("event_id", event.id).single().throwOnError();
  const { data: copies } = await db.from("event_email_copies").select("id, html, greeting_slot").eq("send_id", send.id).throwOnError();
  expect(copies).toHaveLength(2);
  for (const { html } of copies) {
    for (const secret of [glinda.token, nessa.token, glinda.id, nessa.id, "/api/email/open/", "Glinda", "Nessa"]) expect(html).not.toContain(secret);
  }

  // Everything about the event changes, and Nessa takes back her answer.
  await db
    .from("events")
    .update({ title: "Pool party", event_date: day(80), location_address: "9 New Road\nOakland, CA 94601", theme_color: "#123456" })
    .eq("id", event.id)
    .throwOnError();
  await db.from("event_guests").update({ rsvp_status: "pending", responded_at: null }).eq("id", nessa.id).throwOnError();

  const open = (guestId: string | null) => call("eventSends.openSentEmail", [event.id, { sendId: send.id, guestId }]);
  for (const { guest, full } of [{ guest: glinda, full: false }, { guest: nessa, full: true }]) {
    const { email } = await open(guest.id);
    expect(email.subject).toBe(`You're invited: ${event.title}`);
    expect(email.from).toBe("Hana Host via Regibee");
    expect(email.html).toContain(`Hi ${guest.name.split(" ")[0]},`);
    expect(email.html).toContain(longDay(day(40)));
    expect(email.html.includes(street)).toBe(full);
    for (const changed of ["Pool party", longDay(day(80)), "New Road", "Oakland"]) expect(email.html).not.toContain(changed);
    // App builds from before the copies ask for a preview, and get the copy too.
    const old = await call("eventSends.previewEventSend", [event.id, { kind: "invitation", content: send.content, sendId: send.id, guestId: guest.id }]);
    expect(old.html).toBe(email.html);
  }

  // The design is a picture of its own, which still loads.
  const picture = /<img[^>]+src="([^"]+)"/.exec((await open(glinda.id)).email.html)?.[1]?.replace(/&amp;/g, "&");
  expect(picture).toContain(`/event-images/${event.id}/sent-`);
  const image = await page.request.get(picture!);
  expect(image.headers()["content-type"]).toBe("image/png");

  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const { dialog, shown } = await openRow(page, /^(Invitation|Emailed 2 guests on)/);
  await expect(shown).toContainText(longDay(day(40)));
  await expect(shown).not.toContainText("Pool party");
  await expect(dialog.getByRole("heading", { name: `You're invited: ${event.title}` })).toBeVisible();
  await expect(dialog.getByText("shows the event's details as they are now")).toHaveCount(0);
  await followsToInvitation(page, shown, event.slug);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  // Nobody else can open it.
  const stranger = await appCaller(page, await createAccount("Nia Nobody"));
  expect(await stranger("eventSends.openSentEmail", [event.id, { sendId: send.id }])).toEqual({
    error: "That email wasn't found, or you can't see it.",
  });

  // The support team can, and it's recorded.
  const support = await createAccount("Sid Support");
  await db.from("support_emails").insert({ email: support.email.toLowerCase() }).throwOnError();
  const seen = await (await appCaller(page, support))("eventSends.openSentEmail", [event.id, { sendId: send.id, guestId: glinda.id }]);
  expect(seen.email.html).toContain(longDay(day(40)));
  expect((await db.from("support_views").select("what").eq("support_user_id", support.id).eq("event_id", event.id)).data).toEqual([{ what: "event" }]);

  // Its links work on their page too.
  const supportPage = await (await browser.newContext()).newPage();
  await signIn(supportPage, support);
  await supportPage.goto(`/support/events/${event.id}?tab=messages`);
  await followsToInvitation(supportPage, (await openRow(supportPage, /^(Invitation|Emailed 2 guests on)/)).shown, event.slug);
  await supportPage.context().close();

  // One from before copies were kept is drawn from the event as it is now, and says so.
  await db.from("event_email_copies").delete().eq("send_id", send.id).throwOnError();
  expect((await open(glinda.id)).email).toBeNull();
  await page.reload();
  const again = await openRow(page, /^(Invitation|Emailed 2 guests on)/);
  await expect(again.shown).toContainText(longDay(day(80)));
  await expect(again.dialog.getByText("shows the event's details as they are now")).toBeVisible();
  await followsToInvitation(page, again.shown, event.slug);

  // Deleting the event deletes the picture.
  await call("events.deleteEvent", [event.id]);
  expect((await db.storage.from("event-images").list(event.id)).data).toEqual([]);
});

test("a new date's email and the day-before reminder open as they were sent", async ({ page }) => {
  test.setTimeout(120_000);
  const host = await createAccount("Hana Host");
  const { event, guests } = await createEvent(host.id, { event_date: day(1), location_name: "The barn" }, ["Bea Bounced", "Glinda Upland", "Nessa Thropp"]);
  const [bea, glinda, nessa] = guests;
  await db.from("event_guests").update({ rsvp_status: "yes", responded_at: new Date().toISOString(), invited_at: new Date().toISOString() }).eq("event_id", event.id).throwOnError();
  // Regibee has stopped emailing the first guest, so the others' emails mustn't shift onto her.
  await db.from("event_guests").update({ email_bounces: 2 }).eq("id", bea.id).throwOnError();
  await db.from("signup_sheets").insert({ event_id: event.id, title: "Food" }).throwOnError();
  const { data: items } = await db
    .from("signup_items")
    .insert(["Lemonade", "Cornbread"].map((label) => ({ event_id: event.id, label, needed: 1 })))
    .select("id, label")
    .throwOnError();
  const item = (label: string) => items.find((i) => i.label === label)!.id;
  await db
    .from("signup_claims")
    .insert([{ item_id: item("Lemonade"), guest_id: glinda.id }, { item_id: item("Cornbread"), guest_id: nessa.id }])
    .throwOnError();

  await signIn(page, host);
  const call = await appCaller(page, host);
  const before = { event_date: day(30), start_time: null, end_time: null, time_zone: "UTC", location_name: "The barn", location_address: null };
  expect(await call("events.sendEventChange", [event.id, { before, audience: "going_maybe" }])).toMatchObject({ error: null, sent: 2 });
  const job = await page.request.get("/api/cron/event-reminders", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  expect(job.ok()).toBe(true);
  expect((await waitForEmail(glinda.email, `Reminder: ${event.title} is tomorrow`)).html).toContain("Lemonade");

  const { data: messages } = await db.from("event_messages").select("id, kind, guest_ids").eq("event_id", event.id).throwOnError();
  const change = messages.find((m) => m.kind === "change")!;
  const reminder = messages.find((m) => m.kind === "reminder")!;
  expect(new Set(reminder.guest_ids)).toEqual(new Set([glinda.id, nessa.id]));

  await db.from("events").update({ event_date: day(60), location_name: "The lake" }).eq("id", event.id).throwOnError();
  await db.from("signup_claims").delete().eq("guest_id", glinda.id).throwOnError();
  const open = async (messageId: string, guestId: string) => (await call("eventSends.openSentEmail", [event.id, { messageId, guestId }])).email;

  const changed = (await open(change.id, glinda.id)).html;
  for (const words of [longDay(day(30)), longDay(day(1)), "The barn"]) expect(changed).toContain(words);
  for (const { guest, has, not } of [
    { guest: glinda, has: "Lemonade", not: "Cornbread" },
    { guest: nessa, has: "Cornbread", not: "Lemonade" },
  ]) {
    const { html } = await open(reminder.id, guest.id);
    expect(html).toContain(has);
    expect(html).not.toContain(not);
    expect(html).not.toContain(guest.token);
    expect(html).toContain("The barn");
  }
  expect(await open(reminder.id, bea.id)).toBeNull();

  // The change notice used to show only its line.
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const { shown } = await openRow(page, /New date/);
  await expect(shown).toContainText(longDay(day(30)));
  await expect(shown).not.toContainText("The lake");

  // Removing a guest removes what was kept about them.
  await db.from("event_guests").delete().eq("id", nessa.id).throwOnError();
  expect((await db.from("event_email_copy_guests").select("copy_id").eq("guest_id", nessa.id)).data).toEqual([]);
});
