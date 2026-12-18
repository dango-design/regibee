// Co-host roles: a co-host who can only view sees the event's page and guest
// list but can't change anything, through the website, the phone app's
// action route or the anon key. And the owner can hand the event to a
// co-host. See src/lib/event-host-roles.ts.

import { createClient } from "@supabase/supabase-js";
import { expect, test } from "./test";
import { createAccount, db, signIn, uniqueId, waitForReact } from "./fixtures";
import { waitForEmail } from "./mailbox";
import { localSupabase } from "./local-supabase";

const VIEW_ONLY_ERROR = "You can view this event but not change it. Ask the host to let you edit.";

async function createEventWithCoHost(role: "edit" | "view") {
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
