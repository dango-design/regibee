// "Preview email" in the phone app. The app can't share the email templates,
// so the website's server draws each email (src/lib/actions/email-previews.ts)
// through the app's action route. Only someone who could send the email sees
// it, and nothing is sent.

import { createClient } from "@supabase/supabase-js";
import type { APIRequestContext } from "@playwright/test";
import { expect, test } from "./test";
import { createAccount, createWishlist, db, uniqueEmail, uniqueId } from "./fixtures";
import { localSupabase } from "./local-supabase";
import { MAX_DAY_BEFORE_NOTE_LENGTH } from "../src/lib/event-updates";

type Preview = { error: string | null; subject?: string; html?: string; from?: string };

async function appAs(request: APIRequestContext, account: { email: string; password: string }) {
  const client = createClient(localSupabase().apiUrl, localSupabase().anonKey, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword(account);
  if (error || !data.session) throw error ?? new Error("No session");
  const token = data.session.access_token;
  return async (action: string, ...args: unknown[]): Promise<Preview> => {
    const response = await request.post("/api/app/action", {
      headers: { Authorization: `Bearer ${token}` },
      data: { action: `emailPreviews.${action}`, args },
    });
    expect(response.ok(), action).toBe(true);
    return (await response.json()).result as Preview;
  };
}

test("a host sees the co-host, name draw and deleted event emails, and nobody else does", async ({ request }) => {
  const owner = await createAccount("Hal Host");
  const viewer = await createAccount("Vera Viewer");
  const stranger = await createAccount("Sam Stranger");
  const title = `Cookie Swap ${uniqueId()}`;
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: owner.id, slug: `e2e-event-${uniqueId()}`, title, event_type: "holiday" })
    .select("id")
    .single();
  if (error) throw error;
  await db.from("event_hosts").insert({ event_id: event.id, user_id: viewer.id, role: "view" }).throwOnError();
  await db.from("gift_exchanges").insert({ event_id: event.id, kind: "draw", budget: "$25", mailed: true }).throwOnError();

  const host = await appAs(request, owner);
  const invite = await host("previewCoHostInvite", event.id, "view");
  expect(invite.error).toBeNull();
  expect(invite.subject).toContain(title);
  expect(invite.html).toContain("Hal Host");

  const draw = await host("previewExchangeDraw", event.id, { again: false });
  expect(draw.subject).toContain(title);
  expect(draw.from).toBe("Hal Host via Regibee");
  // Names aren't drawn yet, so it shows a stand-in.
  expect(draw.html).toContain("[Name]");
  expect(draw.html).toContain("$25");
  const redraw = await host("previewExchangeDraw", event.id, { again: true });
  expect(redraw.subject).not.toBe(draw.subject);

  // Deleting leaves no invitation to link and takes no note. Cancelling has both.
  const cancelled = await host("previewEventCancelled", event.id, "Sorry, snowed in");
  expect(cancelled.html).toContain("Sorry, snowed in");
  expect(cancelled.html).toContain("/e/");
  const deleted = await host("previewEventCancelled", event.id, "Sorry, snowed in", true);
  expect(deleted.subject).toBe(cancelled.subject);
  expect(deleted.html).not.toContain("Sorry, snowed in");
  expect(deleted.html).not.toContain("/e/");

  // Drawing a preview makes no invitation.
  const { count } = await db.from("event_host_invites").select("id", { count: "exact", head: true }).eq("event_id", event.id);
  expect(count).toBe(0);

  for (const account of [viewer, stranger]) {
    const call = await appAs(request, account);
    for (const action of ["previewCoHostInvite", "previewExchangeDraw", "previewEventCancelled"]) {
      const refused = await call(action, event.id, "");
      expect(refused, `${account.name} ${action}`).toEqual({ error: "That event wasn't found, or you can't manage it." });
    }
  }
});

test("a host sees the day-before reminder with the note they're typing, and nothing is saved", async ({ request }) => {
  const owner = await createAccount("Dora Daybefore");
  const coHost = await createAccount("Cole Cohost");
  const viewer = await createAccount("Vera Viewer");
  const stranger = await createAccount("Sam Stranger");
  const makeEvent = async (fields: Record<string, unknown>) => {
    const { data, error } = await db
      .from("events")
      .insert({
        owner_id: owner.id,
        slug: `e2e-event-${uniqueId()}`,
        title: `Picnic ${uniqueId()}`,
        event_date: "2030-06-15",
        location_name: "Emerald Park",
        location_address: "12 Yellow Brick Road",
        ...fields,
      })
      .select("id, title")
      .single();
    if (error) throw error;
    return data;
  };
  const event = await makeEvent({ event_type: "birthday", day_before_note: "Bring a hat." });
  await db
    .from("event_hosts")
    .insert([
      { event_id: event.id, user_id: coHost.id, role: "edit" },
      { event_id: event.id, user_id: viewer.id, role: "view" },
    ])
    .throwOnError();

  const host = await appAs(request, owner);
  const typed = await host("previewDayBeforeReminder", event.id, { note: "  Wear boots, it's muddy.  " });
  expect(typed.error).toBeNull();
  expect(typed.subject).toBe(`Reminder: ${event.title} is tomorrow`);
  expect(typed.html).toContain("Wear boots, it&#39;s muddy.");
  expect(typed.html).toContain("12 Yellow Brick Road");
  // What's typed takes the saved note's place, and an emptied note leaves none.
  expect(typed.html).not.toContain("Bring a hat.");
  expect((await host("previewDayBeforeReminder", event.id, { note: "" })).html).not.toContain("Bring a hat.");
  // Cut where saving cuts it.
  const long = await host("previewDayBeforeReminder", event.id, { note: `${"a".repeat(MAX_DAY_BEFORE_NOTE_LENGTH)}TOOLONG` });
  expect(long.html).toContain("a".repeat(MAX_DAY_BEFORE_NOTE_LENGTH));
  expect(long.html).not.toContain("TOOLONG");
  const { data: after } = await db.from("events").select("day_before_note").eq("id", event.id).single().throwOnError();
  expect(after.day_before_note).toBe("Bring a hat.");

  // It goes in the owner's name, whichever host looks.
  const other = await appAs(request, coHost);
  const theirs = await other("previewDayBeforeReminder", event.id, { note: "Hello" });
  expect(theirs.from).toBe("Dora Daybefore via Regibee");
  expect(theirs.html).not.toContain("Cole Cohost");

  // A meal train's address is only for guests who signed up.
  const meals = await makeEvent({ event_type: "meal_train" });
  const meal = await host("previewDayBeforeReminder", meals.id, { note: "Ring the bell" });
  expect(meal.html).toContain("Ring the bell");
  expect(meal.html).not.toContain("Yellow Brick Road");
  expect(meal.html).not.toContain("Emerald Park");
  // As the guest who signed up gets it: what they bring, and where to.
  const { data: cook } = await db
    .from("event_guests")
    .insert({ event_id: meals.id, name: "Boq Woodsman", email: uniqueEmail("boq"), token: uniqueId(), rsvp_status: "yes" })
    .select("id")
    .single()
    .throwOnError();
  await db.from("signup_sheets").insert({ event_id: meals.id, title: "Meals" }).throwOnError();
  const { data: item } = await db
    .from("signup_items")
    .insert({ event_id: meals.id, label: "Dinner", needed: 1, sort_order: 0 })
    .select("id")
    .single()
    .throwOnError();
  await db.from("signup_claims").insert({ item_id: item.id, guest_id: cook.id }).throwOnError();
  const cooks = await host("previewDayBeforeReminder", meals.id, { note: "Ring the bell", guestIds: [cook.id] });
  expect(cooks.html).toContain("Dinner");
  expect(cooks.html).toContain("12 Yellow Brick Road");

  for (const account of [viewer, stranger]) {
    const call = await appAs(request, account);
    expect(await call("previewDayBeforeReminder", event.id, { note: "Hi" }), account.name).toEqual({
      error: "That event wasn't found, or you can't manage it.",
    });
  }
});

test("a list's manager sees the email that invites another, and a stranger doesn't", async ({ request }) => {
  const owner = await createAccount("Olive Owner");
  const stranger = await createAccount("Sam Stranger");
  const { registry: list } = await createWishlist(owner.id);

  const manager = await appAs(request, owner);
  const invite = await manager("previewManagerInvite", list.id);
  expect(invite.error).toBeNull();
  expect(invite.subject).toContain(list.title);
  const { count } = await db.from("registry_invites").select("id", { count: "exact", head: true }).eq("registry_id", list.id);
  expect(count).toBe(0);

  const other = await appAs(request, stranger);
  expect(await other("previewManagerInvite", list.id)).toEqual({ error: "You don't manage this list." });
  expect(await other("previewManagerInvite", "not-an-id")).toEqual({ error: "You don't manage this list." });
});
