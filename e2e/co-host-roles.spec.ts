// Co-host roles: a co-host who can only view sees the event's page and guest
// list but can't change anything, through the website, the phone app's
// action route or the anon key. One who can add guests changes only the ones
// they added, and one who can manage guests changes them all but not the
// event. One who can plan changes the plan and nothing else. And the owner
// can hand the event to a co-host. See
// src/lib/event-host-roles.ts.

import { createClient } from "@supabase/supabase-js";
import { expect, test } from "./test";
import type { APIRequestContext } from "@playwright/test";
import { chooseOption, createAccount, db, signIn, uniqueId, waitForReact } from "./fixtures";
import { waitForEmail } from "./mailbox";
import { localSupabase } from "./local-supabase";

const VIEW_ONLY_ERROR = "You can view this event but not change it. Ask the host to let you edit.";

const NOT_YOUR_GUEST_ERROR = "You can only change guests you added.";

async function createEventWithCoHost(role: "edit" | "manage_guests" | "add_guests" | "plan" | "view") {
  const owner = await createAccount("Hal Host");
  const coHost = await createAccount(role === "view" ? "Vera Viewer" : "Eddie Editor");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: owner.id, slug: `e2e-event-${id}`, title: `Game Night ${id}`, event_type: "gathering" })
    .select("id, title, slug")
    .single();
  if (error) throw error;
  const { error: hostError } = await db.from("event_hosts").insert({ event_id: event.id, user_id: coHost.id, role });
  if (hostError) throw hostError;
  const { data: guest, error: guestError } = await db
    .from("event_guests")
    .insert({ event_id: event.id, name: "Gail Guest", email: `gail-${id}@example.com`, token: `token-${id}` })
    .select("id")
    .single();
  if (guestError) throw guestError;
  return { owner, coHost, event, guestId: guest.id as string };
}

async function accessToken(account: { email: string; password: string }) {
  const client = createClient(localSupabase().apiUrl, localSupabase().anonKey, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword(account);
  if (error || !data.session) throw error ?? new Error("No session");
  return { client, token: data.session.access_token };
}

/** Runs a server action the way the phone app does, and returns its result. */
async function runAction(request: APIRequestContext, token: string, action: string, args: unknown[]) {
  const response = await request.post("/api/app/action", {
    headers: { Authorization: `Bearer ${token}` },
    data: { action, args },
  });
  expect(response.ok(), action).toBe(true);
  return (await response.json()).result as { error: string | null } & Record<string, unknown>;
}

test("a co-host who can only view sees the guest list but is refused every edit", async ({ page, request }) => {
  const { coHost, event, guestId } = await createEventWithCoHost("view");

  await signIn(page, coHost);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  await expect(page.getByRole("heading", { name: event.title })).toBeVisible();
  await expect(page.getByText("Gail Guest")).toBeVisible();
  await expect(page.getByText("You can see this event but not change it.")).toBeVisible();
  // Nothing that only leads to a change.
  await expect(page.getByRole("button", { name: "More actions", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "See Gail Guest" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Add guests" })).toHaveCount(0);
  // Settings shows the values, with nothing to switch or open.
  await page.goto(`/dashboard/events/${event.id}?tab=settings`);
  await expect(page.getByText("Who can RSVP")).toBeVisible();
  await expect(page.getByRole("button", { name: "Invite a co-host" })).toHaveCount(0);
  await expect(page.getByRole("switch")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Edit / })).toHaveCount(0);
  // The edit form isn't theirs to open. The page has a loading screen, so
  // the not-found page streams in after a 200.
  await page.goto(`/dashboard/events/${event.id}/edit`);
  await expect(page.getByText("There's nothing here")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Edit event" })).toHaveCount(0);

  // The phone app runs the same server actions. Each one says no.
  const { client, token } = await accessToken(coHost);
  const calls: [string, unknown[]][] = [
    ["events.setGuestRsvp", [event.id, guestId, "yes"]],
    ["events.removeEventGuest", [event.id, guestId]],
    ["events.inviteCoHost", [event.id, "someone@example.com", "edit"]],
    ["events.createCoHostLink", [event.id, "view"]],
    ["events.planEventAgain", [event.id]],
    ["events.updateEventSettings", [event.id, { $form: { title: "Not theirs to name" } }]],
    ["events.updateExchangeSettings", [event.id, { $form: { exchangeEnabled: "true" } }]],
    ["eventMessages.sendEventMessage", [event.id, { audience: "going", subject: "Hi", body: "Hello" }]],
    ["signups.startSignupSheet", [event.id, "potluck"]],
  ];
  for (const [action, args] of calls) {
    const response = await request.post("/api/app/action", {
      headers: { Authorization: `Bearer ${token}` },
      data: { action, args },
    });
    expect(response.ok(), action).toBe(true);
    expect(await response.json(), action).toEqual({ result: { error: VIEW_ONLY_ERROR } });
  }
  const { data: guest } = await db.from("event_guests").select("rsvp_status").eq("id", guestId).single();
  expect(guest?.rsvp_status).toBe("pending");
  const { count: invites } = await db.from("event_host_invites").select("id", { count: "exact", head: true }).eq("event_id", event.id);
  expect(invites).toBe(0);

  // The anon key can't upload an invitation picture for them either.
  const { error: uploadError } = await client.storage
    .from("event-images")
    .upload(`${event.id}/${uniqueId()}.png`, new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }));
  expect(uploadError).not.toBeNull();
});

test("a co-host who can plan starts and changes the plan, but not the guests or the event", async ({ page, request }) => {
  const { coHost, event, guestId } = await createEventWithCoHost("plan");
  const PLAN_ONLY_ERROR = "You can change the plan but not the guests or the event. Ask the host to let you do more.";

  await signIn(page, coHost);
  await page.goto(`/dashboard/events/${event.id}`);
  await expect(page.getByText("You can change the plan, but not the guests or the event.")).toBeVisible();
  // The Planning tab is there before anyone starts a plan, and nothing is saved by opening it.
  const planningTab = page.getByRole("link", { name: "Planning" });
  await waitForReact(planningTab);
  await planningTab.click();
  await expect(page).toHaveURL(/tab=planning/);
  await expect(page.getByRole("navigation", { name: "Planning" })).toBeVisible();
  const plan = async () => (await db.from("event_plans").select("hidden").eq("event_id", event.id).maybeSingle()).data;
  expect(await plan()).toBeNull();
  const { token: planToken } = await accessToken(coHost);
  expect((await runAction(request, planToken, "eventPlanning.showPlanningTab", [event.id, true])).error).toBeNull();
  expect(await plan()).toEqual({ hidden: false });

  // The guest list is to look at.
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  await expect(page.getByText("Gail Guest")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Add guests" })).toHaveCount(0);

  // The guests and the event aren't theirs to change, through the app's route either.
  const { client, token } = await accessToken(coHost);
  const calls: [string, unknown[]][] = [
    ["events.setGuestRsvp", [event.id, guestId, "yes"]],
    ["events.updateEventSettings", [event.id, { $form: { title: "Not theirs to name" } }]],
    ["eventMessages.sendEventMessage", [event.id, { audience: "going", subject: "Hi", body: "Hello" }]],
  ];
  for (const [action, args] of calls) {
    expect((await runAction(request, token, action, args)).error, action).toBe(PLAN_ONLY_ERROR);
  }
  const { data: guest } = await db.from("event_guests").select("rsvp_status").eq("id", guestId).single();
  expect(guest?.rsvp_status).toBe("pending");

  // A plan's board has pictures, so they can upload one to the event's folder.
  const { error: uploadError } = await client.storage
    .from("event-images")
    .upload(`${event.id}/${uniqueId()}.png`, new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }));
  expect(uploadError).toBeNull();
});

test("the owner makes a co-host the owner, and stays on as a co-host who can edit", async ({ page }) => {
  const { owner, coHost, event } = await createEventWithCoHost("view");

  await signIn(page, owner);
  await page.goto(`/dashboard/events/${event.id}?tab=settings`);
  const menu = page.getByRole("button", { name: `More actions for ${coHost.name}` });
  await waitForReact(menu);
  await menu.click();
  await page.getByRole("menuitem", { name: "Make owner" }).click();
  const dialog = page.getByRole("dialog", { name: `Make ${coHost.name} the owner?` });
  await expect(dialog).toContainText("Only the owner can cancel or delete the event");
  await dialog.getByRole("button", { name: "Make owner" }).click();
  await expect(dialog).toHaveCount(0);

  const { data: after } = await db.from("events").select("owner_id").eq("id", event.id).single();
  expect(after?.owner_id).toBe(coHost.id);
  const { data: hosts } = await db.from("event_hosts").select("user_id, role").eq("event_id", event.id);
  expect(hosts).toEqual([{ user_id: owner.id, role: "edit" }]);

  // Hal can still edit, but can't delete it anymore.
  await page.reload();
  // The Settings rows change only for hosts who can edit.
  await expect(page.getByRole("button", { name: /^Edit Event guest limit/ })).toBeVisible();
  await expect(page.getByText(`${coHost.name} · Owner`)).toBeVisible();

  await waitForEmail(coHost.email, `${owner.name} made you the host of ${event.title}`);
});

test("a co-host who can add guests changes only the ones they added", async ({ page, request }) => {
  const { owner, coHost, event, guestId } = await createEventWithCoHost("add_guests");
  const { token } = await accessToken(coHost);
  const run = (action: string, ...args: unknown[]) => runAction(request, token, action, args);

  // They add a guest, who's theirs to change.
  const email = `mia-${uniqueId()}@example.com`;
  expect(await run("events.addEventGuests", event.id, [{ name: "Mia Mine", email }])).toMatchObject({ error: null, added: 1 });
  const { data: mine } = await db.from("event_guests").select("id, invited_by").eq("event_id", event.id).eq("email", email).single();
  expect(mine?.invited_by).toBe(coHost.id);
  expect((await run("events.updateEventGuest", event.id, mine!.id, { name: "Mia Mineral", email })).error).toBeNull();

  // Gail isn't, however they ask.
  const refused: [string, unknown[]][] = [
    ["events.updateEventGuest", [event.id, guestId, { name: "Changed", email: null }]],
    ["events.setGuestRsvp", [event.id, guestId, "yes"]],
    ["events.removeEventGuest", [event.id, guestId]],
    ["events.combineGuests", [event.id, [mine!.id, guestId]]],
    ["events.addToFamily", [event.id, guestId, [{ name: "Extra" }]]],
    ["events.markTextInvited", [event.id, guestId]],
    ["guestTags.tagGuests", [event.id, [mine!.id, guestId], "Family"]],
    ["eventSends.setGuestInviteMethod", [event.id, guestId, "mail"]],
    ["eventSends.sendEventEmail", [event.id, { kind: "invitation", content: {}, guestIds: [mine!.id, guestId] }]],
  ];
  for (const [action, args] of refused) {
    expect(await run(action, ...args), action).toEqual({ error: NOT_YOUR_GUEST_ERROR });
  }
  // What's for the whole list or the event says no too.
  const notAllowed: [string, unknown[]][] = [
    ["events.moveGuestInList", [event.id, mine!.id, { end: true }]],
    ["events.inviteCoHost", [event.id, "someone@example.com", "edit"]],
    ["eventMessages.sendEventMessage", [event.id, { audience: "going", subject: "Hi", body: "Hello", guestId: mine!.id }]],
    // A message, or a send to a group, which holds everyone's guests.
    ["eventSends.sendEventEmail", [event.id, { kind: "message", content: { message: "Hello" }, guestIds: [mine!.id] }]],
    ["eventSends.sendEventEmail", [event.id, { kind: "reminder", content: {}, guestIds: [], to: { group: "pending", tagId: null } }]],
    ["eventSends.saveSendDraft", [event.id, { kind: "message", content: { message: "Hello" }, guestIds: [mine!.id] }]],
    ["eventSends.saveDayBeforeReminder", [event.id, { on: false }]],
    ["signups.startSignupSheet", [event.id, "potluck"]],
  ];
  for (const [action, args] of notAllowed) {
    expect((await run(action, ...args)).error, action).toContain("You can only add guests");
  }

  // Sending invitations to everyone reaches only their guest.
  expect(await run("events.sendEventInvites", event.id)).toMatchObject({ error: null, sent: 1 });
  const { data: gail } = await db.from("event_guests").select("name, rsvp_status, invited_at, household_id").eq("id", guestId).single();
  expect(gail).toEqual({ name: "Gail Guest", rsvp_status: "pending", invited_at: null, household_id: null });
  // And that email isn't what the owner's next one, or the automatic reminder, starts from.
  const { data: sends } = await db.from("event_sends").select("own_guests_only").eq("event_id", event.id);
  expect(sends).toEqual([{ own_guests_only: true }]);

  // The page opens their guest and only lists the other.
  await signIn(page, coHost);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  await expect(page.getByText("You can add guests and change the ones you added.")).toBeVisible();
  await expect(page.getByRole("button", { name: "See Mia Mineral" })).toBeVisible();
  await expect(page.getByText("Gail Guest").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "See Gail Guest" })).toHaveCount(0);
  // New message offers what they can send, and messages aren't it.
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const newMessage = page.getByRole("button", { name: "New message" });
  await waitForReact(newMessage);
  await newMessage.click();
  await expect(page.getByRole("menuitem", { name: /^Invitation/ })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /^Message/ })).toHaveCount(0);

  // The server sends neither Gail's RSVP link nor who added anyone.
  const loaded = await request.post("/api/app/data", {
    headers: { Authorization: `Bearer ${token}` },
    data: { loader: "eventPage", args: [event.id] },
  });
  const body = await loaded.text();
  expect(loaded.ok()).toBe(true);
  expect(body).toContain("Gail Guest");
  expect(body).not.toContain("invited_by");
  const { data: gailRow } = await db.from("event_guests").select("token").eq("id", guestId).single();
  expect(body).not.toContain(gailRow!.token);

  // If they leave, the guest stays, for the owner to change.
  await db.from("event_hosts").delete().eq("event_id", event.id).eq("user_id", coHost.id);
  const { token: ownerToken } = await accessToken(owner);
  expect((await runAction(request, ownerToken, "events.setGuestRsvp", [event.id, mine!.id, "yes"])).error).toBeNull();
});

test("a co-host who can manage guests changes them all, but not the event", async ({ page, request }) => {
  const { coHost, event, guestId } = await createEventWithCoHost("manage_guests");
  const { client, token } = await accessToken(coHost);

  expect((await runAction(request, token, "events.setGuestRsvp", [event.id, guestId, "yes"])).error).toBeNull();
  const { data: guest } = await db.from("event_guests").select("rsvp_status").eq("id", guestId).single();
  expect(guest?.rsvp_status).toBe("yes");
  for (const [action, args] of [
    ["events.inviteCoHost", [event.id, "someone@example.com", "edit"]],
    ["events.planEventAgain", [event.id]],
    ["events.setEventImage", [event.id, null]],
    ["eventSends.saveReplyReminder", [event.id, { on: false }]],
    ["eventSends.dismissSuggestion", [event.id, "signup"]],
    ["signups.startSignupSheet", [event.id, "potluck"]],
  ] as [string, unknown[]][]) {
    expect((await runAction(request, token, action, args)).error, action).toContain("You can manage the guests but not change the event");
  }

  // They can message guests, and the message goes once its undo wait is over.
  const held = (await runAction(request, token, "eventMessages.holdEventMessage", [
    event.id,
    { audience: "going", subject: "Parking", body: "Park behind the barn." },
  ])) as { error: string | null; heldId?: string };
  expect(held.error).toBeNull();
  await expect(async () => {
    expect(await runAction(request, token, "eventMessages.deliverHeldEmail", [event.id, held.heldId])).toMatchObject({ error: null, posted: true });
  }).toPass();
  const { data: messages } = await db.from("event_messages").select("subject, sent_by").eq("event_id", event.id);
  expect(messages).toEqual([{ subject: "Parking", sent_by: coHost.id }]);
  // One written in the composer goes to a group.
  expect(
    await runAction(request, token, "eventSends.saveSendDraft", [
      event.id,
      { kind: "message", content: { message: "Bring a chair." }, guestIds: [], to: { group: "going", tagId: null } },
    ]),
  ).toMatchObject({ error: null });
  // An editor's held email about a new date isn't theirs to stop.
  const { data: change, error: changeError } = await db
    .from("held_guest_emails")
    .insert({ event_id: event.id, kind: "change", input: {}, send_at: new Date(Date.now() + 3_600_000).toISOString(), created_by: coHost.id })
    .select("id")
    .single();
  if (changeError) throw changeError;
  expect((await runAction(request, token, "eventMessages.undoHeldEmail", [event.id, change.id])).error).toContain("not change the event");
  // They can plan too, and a plan's board has pictures, so they can upload
  // one to the event's folder. Putting it on the invitation still takes editing.
  const { error: uploadError } = await client.storage
    .from("event-images")
    .upload(`${event.id}/${uniqueId()}.png`, new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }));
  expect(uploadError).toBeNull();

  await signIn(page, coHost);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  await expect(page.getByRole("button", { name: "See Gail Guest" })).toBeVisible();
  await expect(page.getByRole("button", { name: "More actions", exact: true })).toHaveCount(0);
});

test("the owner picks a level, and an invitation only ever raises one", async ({ page, request }) => {
  const { owner, coHost, event } = await createEventWithCoHost("view");
  await signIn(page, owner);
  await page.goto(`/dashboard/events/${event.id}?tab=settings`);
  const menu = page.getByRole("button", { name: `More actions for ${coHost.name}` });
  await waitForReact(menu);
  await menu.click();
  await page.getByRole("menuitem", { name: "Let them add guests" }).click();
  await expect(page.getByText(`${coHost.name} · Can add guests`)).toBeVisible();

  const invited = `pat-${uniqueId()}@example.com`;
  await page.getByRole("button", { name: "Invite a co-host" }).click();
  await chooseOption(page, /What co-hosts you invite can do/, "Can manage guests");
  await page.getByRole("textbox", { name: "Email" }).fill(invited);
  await page.getByRole("button", { name: "Send invite" }).click();
  await expect(page.getByText("Invited · Can manage guests")).toBeVisible();

  const { token } = await accessToken(coHost);
  const roleNow = async () =>
    (await db.from("event_hosts").select("role").eq("event_id", event.id).eq("user_id", coHost.id).single()).data?.role;
  const accept = async (role: string) => {
    const inviteToken = `invite-${uniqueId()}`;
    const { error } = await db.from("event_host_invites").insert({ event_id: event.id, invited_by: owner.id, token: inviteToken, role });
    if (error) throw error;
    expect((await runAction(request, token, "events.acceptCoHostInvite", [inviteToken])).error).toBeNull();
    return roleNow();
  };
  expect(await accept("view")).toBe("add_guests");
  expect(await accept("manage_guests")).toBe("manage_guests");
  expect(await accept("add_guests")).toBe("manage_guests");
  expect(await accept("edit")).toBe("edit");
});
