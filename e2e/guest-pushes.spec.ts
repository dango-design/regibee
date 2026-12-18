// Pushes to an event's guests, next to their emails
// (src/lib/guest-push-server.ts): who gets one, what it says, and the
// invitation it opens. push-catcher.mjs catches them.

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "./test";
import { confirmSend, CRON_SECRET, createAccount, db, openComposer, saveEventEdits, sendFromComposer, signIn, uniqueEmail, uniqueId, waitForReact } from "./fixtures";
import { localSupabase } from "./local-supabase";
import { waitForEmail } from "./mailbox";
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
  // Named: the dialog that asks first is a dialog too while it closes.
  const messageDialog = page.getByRole("dialog", { name: "Message guests" });
  await expect(async () => {
    await page.getByRole("button", { name: "Message guests" }).click();
    await expect(messageDialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  await messageDialog.getByLabel("Subject").fill("Where to park");
  await messageDialog.getByRole("textbox", { name: "Message" }).fill("Parking is behind the building.");
  await messageDialog.getByRole("button", { name: /^Send/ }).click();
  await confirmSend(page);
  const message = await waitForPush(phone, "Hal Host: Where to park");
  expect(message.body).toBe("Parking is behind the building.");
  expect(message.data).toEqual(opens);

  await page.goto(`/dashboard/events/${event.id}/edit`);
  await waitForReact(page.getByRole("button", { name: "Save changes" }));
  await page.getByLabel("Starts").fill("15:30");
  await saveEventEdits(page);
  await page.getByRole("dialog", { name: "Tell guests about the new time?" }).getByRole("button", { name: /^Send to/ }).click();
  await confirmSend(page);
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
