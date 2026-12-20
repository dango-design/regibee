// An invitation tells a signed-in guest which of their friends are going,
// above the names on the guest list. It only names people that guest list
// already names to them, so the host's settings decide. Friends are two
// accounts that follow each other, both approved.

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "./test";
import { createAccount, db, signIn, uniqueEmail, uniqueId } from "./fixtures";
import { localSupabase } from "./local-supabase";

async function createEvent(ownerId: string, fields: Record<string, unknown> = {}) {
  const id = uniqueId();
  const { data, error } = await db
    .from("events")
    .insert({
      owner_id: ownerId,
      slug: `e2e-friends-${id}`,
      title: `Garden Party ${id}`,
      event_type: "gathering",
      show_guest_list: true,
      ...fields,
    })
    .select("id, slug")
    .single();
  if (error) throw error;
  return data;
}

/** Adds a guest and returns the path of their own link. */
async function addGuest(
  event: { id: string; slug: string },
  guest: { name: string; email?: string; profile_id?: string; rsvp_status?: string },
) {
  const token = randomUUID().replace(/-/g, "");
  const { error } = await db.from("event_guests").insert({ event_id: event.id, token, ...guest });
  if (error) throw error;
  return `/e/${event.slug}?g=${token}`;
}

async function follow(followerId: string, followeeId: string, status: "approved" | "pending" = "approved") {
  const { error } = await db.from("follows").insert({ follower_id: followerId, followee_id: followeeId, status });
  if (error) throw error;
}

async function makeFriends(a: string, b: string) {
  await follow(a, b);
  await follow(b, a);
}

/** The line, in the invitation's guest list. Its wording is tested in src/lib/event-guest-list.test.ts. */
const friendsLine = (page: Page) => page.getByRole("region", { name: "Guest list" }).getByText(/ (is|are) going$/);

test("a signed-in guest sees which of their friends are going", async ({ page, browser }) => {
  const host = await createAccount("Hal Host");
  const vera = await createAccount("Vera Viewer");
  const [glinda, oz, maybe, oneWay, asked, blocked] = await Promise.all(
    ["Glinda Good", "Oz Diggs", "Mo Maybe", "Wes Oneway", "Ada Asked", "Bo Blocked"].map((name) => createAccount(name)),
  );
  await Promise.all([glinda, oz, maybe, blocked].map((friend) => makeFriends(vera.id, friend.id)));
  // Vera follows Wes, who doesn't follow back, and Ada hasn't approved Vera.
  await follow(vera.id, oneWay.id);
  await follow(asked.id, vera.id);
  await follow(vera.id, asked.id, "pending");
  // Bo blocked Vera, and the follows are still there.
  await db.from("user_blocks").insert({ blocker_id: blocked.id, blocked_id: vera.id });

  const event = await createEvent(host.id);
  const link = await addGuest(event, { name: "Vera", email: vera.email });
  // Glinda is matched by her account, and Oz by his email address. The line
  // uses the names the guest list has.
  await addGuest(event, { name: "Glinda G", profile_id: glinda.id, rsvp_status: "yes" });
  await addGuest(event, { name: "Oz D", email: oz.email, rsvp_status: "yes" });
  await addGuest(event, { name: "Mo", profile_id: maybe.id, rsvp_status: "maybe" });
  await addGuest(event, { name: "Wes", profile_id: oneWay.id, rsvp_status: "yes" });
  await addGuest(event, { name: "Ada", profile_id: asked.id, rsvp_status: "yes" });
  await addGuest(event, { name: "Bo", profile_id: blocked.id, rsvp_status: "yes" });
  await addGuest(event, { name: "Stranger", email: uniqueEmail("stranger"), rsvp_status: "yes" });

  // Signed out, the same link names nobody as a friend.
  await page.goto(link);
  await expect(page.getByRole("list", { name: "Going" }).getByText("Glinda G")).toBeVisible();
  await expect(friendsLine(page)).toHaveCount(0);

  await signIn(page, vera);
  await page.goto(link);
  await expect(friendsLine(page)).toHaveText("Glinda G and Oz D are going");

  // The phone app's loader sends the same two, as names and photos only. The
  // website's page gets its data from the same loader. Don't look for ids in
  // the page's own HTML: the tests run Next's dev server, which adds debug
  // data to it with everything the server read.
  const { apiUrl, anonKey } = localSupabase();
  const app = createClient(apiUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: session, error } = await app.auth.signInWithPassword({ email: vera.email, password: vera.password });
  if (error || !session.session) throw error ?? new Error("No session");
  const response = await page.request.post("/api/app/data", {
    headers: { Authorization: `Bearer ${session.session.access_token}` },
    data: { loader: "invitationPage", args: [event.slug, new URL(link, "http://localhost").searchParams.get("g")] },
  });
  expect(response.ok()).toBe(true);
  const body = await response.text();
  // No other account's id or email address leaves the server.
  for (const other of [glinda, oz, maybe, oneWay, asked, blocked]) {
    expect(body).not.toContain(other.id);
    expect(body).not.toContain(other.email);
  }
  const { data } = JSON.parse(body) as { data: { guestList: { friendsGoing?: unknown } } };
  expect(data.guestList.friendsGoing).toEqual([
    { name: "Glinda G", photoUrl: null },
    { name: "Oz D", photoUrl: null },
  ]);

  // Signed in, the plain event link opens Vera's own invitation, line and all.
  await page.goto(`/e/${event.slug}`);
  await expect(friendsLine(page)).toHaveText("Glinda G and Oz D are going");

  // Signed out, it shows only counts, so no names and no line.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/e/${event.slug}`);
  await expect(visitor.getByRole("heading", { name: "Guest list" })).toBeVisible();
  await expect(visitor.getByText("Glinda G")).toHaveCount(0);
  await expect(friendsLine(visitor)).toHaveCount(0);
  await visitor.context().close();

  // Wes is going too, and has no friends there.
  const wesPage = await (await browser.newContext()).newPage();
  await signIn(wesPage, oneWay);
  await wesPage.goto(link);
  await expect(wesPage.getByRole("heading", { name: "Guest list" })).toBeVisible();
  await expect(friendsLine(wesPage)).toHaveCount(0);
  await wesPage.context().close();
});

test("the friends line follows the host's guest list settings", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const vera = await createAccount("Vera Viewer");
  const glinda = await createAccount("Glinda Good");
  await makeFriends(vera.id, glinda.id);
  const event = await createEvent(host.id);
  const link = await addGuest(event, { name: "Vera", profile_id: vera.id });
  await addGuest(event, { name: "Glinda", profile_id: glinda.id, rsvp_status: "yes" });
  const change = async (fields: Record<string, unknown>) => {
    const { error } = await db.from("events").update(fields).eq("id", event.id);
    if (error) throw error;
    await page.goto(link);
    await expect(page.getByRole("heading", { name: /Garden Party/ }).first()).toBeVisible();
  };

  await signIn(page, vera);
  await change({});
  await expect(friendsLine(page)).toHaveText("Glinda is going");

  // The host hides the guest list. A guest limit still makes the page read
  // the guests, and nobody is named.
  await change({ show_guest_list: false, capacity: 10 });
  await expect(page.getByRole("heading", { name: "Guest list" })).toHaveCount(0);
  await expect(page.getByText(/Glinda/)).toHaveCount(0);

  // The list is on, without the guests who are going.
  await change({ show_guest_list: true, capacity: null, guest_list_groups: ["maybe", "invited"] });
  const guestList = page.getByRole("region", { name: "Guest list" });
  await expect(guestList).toBeVisible();
  await expect(guestList.getByText(/going|Glinda/)).toHaveCount(0);

  // Names show only after an answer, and Vera hasn't answered.
  await change({ guest_list_groups: ["yes", "maybe"], guest_list_after_rsvp: true });
  await expect(page.getByText("RSVP to see who's coming.")).toBeVisible();
  await expect(friendsLine(page)).toHaveCount(0);
  await db.from("event_guests").update({ rsvp_status: "maybe" }).eq("event_id", event.id).eq("profile_id", vera.id);
  await change({});
  await expect(friendsLine(page)).toHaveText("Glinda is going");

  // A cancelled event shows none.
  await change({ cancelled_at: new Date().toISOString() });
  await expect(friendsLine(page)).toHaveCount(0);
  await expect(page.getByText("Glinda is going")).toHaveCount(0);
});
