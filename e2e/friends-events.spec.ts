// "Coming up together" on the Friends tab: the next event someone and each of
// their friends are both going to. Friends are two accounts that follow each
// other, both approved, and going means hosting or having said yes. Anything
// else must show nothing.

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test } from "./test";
import { createAccount, db, signIn, uniqueId } from "./fixtures";
import { localSupabase } from "./local-supabase";

type Account = Awaited<ReturnType<typeof createAccount>>;

/** YYYY-MM-DD in UTC, `days` from today, as the tab counts. */
function inDays(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function createEvent(ownerId: string, title: string, eventDate: string | null) {
  const { data, error } = await db
    .from("events")
    .insert({ owner_id: ownerId, slug: `e2e-together-${uniqueId()}`, title, event_type: "birthday", event_date: eventDate })
    .select("id, slug, title")
    .single();
  if (error) throw error;
  return data;
}

async function addGuest(
  eventId: string,
  guest: { name: string; email?: string | null; profile_id?: string; rsvp_status?: string },
) {
  const token = randomUUID().replace(/-/g, "");
  const { error } = await db.from("event_guests").insert({ event_id: eventId, token, ...guest });
  if (error) throw error;
  return token;
}

async function follow(followerId: string, followeeId: string, status: "approved" | "pending" = "approved") {
  const { error } = await db.from("follows").insert({ follower_id: followerId, followee_id: followeeId, status });
  if (error) throw error;
}

async function makeFriends(a: string, b: string) {
  await follow(a, b);
  await follow(b, a);
}

const yes = (account: Account, name: string) => ({ name, email: account.email, rsvp_status: "yes" });

test("the Friends tab shows the next event you have with each friend", async ({ page }) => {
  const id = uniqueId();
  const host = await createAccount("Hal Host");
  const vera = await createAccount("Vera Viewer");
  const glinda = await createAccount("Glinda Good");
  const oz = await createAccount("Oz Diggs");
  await makeFriends(vera.id, glinda.id);
  await makeFriends(vera.id, oz.id);

  // Glinda's next: matched by her account, and Vera by her email address.
  const dinner = await createEvent(host.id, `Dinner ${id}`, inDays(5));
  const dinnerToken = await addGuest(dinner.id, yes(vera, "Vera"));
  await addGuest(dinner.id, { name: "G", profile_id: glinda.id, rsvp_status: "yes" });
  // Oz's next, which Vera hosts. Glinda goes too.
  const party = await createEvent(vera.id, `Party ${id}`, inDays(9));
  await addGuest(party.id, yes(oz, "Oz"));
  await addGuest(party.id, yes(glinda, "Glinda"));
  // Later than both friends' next, so it isn't shown.
  const later = await createEvent(host.id, `Later ${id}`, inDays(30));
  await addGuest(later.id, yes(vera, "Vera"));
  await addGuest(later.id, yes(oz, "Oz"));

  await signIn(page, vera);
  await page.goto("/dashboard/following");
  const section = page.getByRole("region", { name: "Coming up together" });
  const cards = section.getByRole("listitem");
  await expect(cards).toHaveCount(2);
  await expect(cards.nth(0)).toContainText(dinner.title);
  await expect(cards.nth(0)).toContainText("Glinda Good is going");
  await expect(cards.nth(1)).toContainText(party.title);
  await expect(cards.nth(1)).toContainText(/(Glinda Good and Oz Diggs|Oz Diggs and Glinda Good) are going/);
  // Each opens Vera's own part: her guest link, and her event's page.
  await expect(cards.nth(0).getByRole("link")).toHaveAttribute("href", `/e/${dinner.slug}?g=${dinnerToken}`);
  await expect(cards.nth(1).getByRole("link")).toHaveAttribute("href", `/dashboard/events/${party.id}`);
  await expect(page.getByText(later.title)).toHaveCount(0);

  // The phone app's loader sends the same two, with no other account's id,
  // email address or guest link. The page's own HTML can't be checked for
  // these: the tests run Next's dev server, which adds debug data to it.
  const { apiUrl, anonKey } = localSupabase();
  const app = createClient(apiUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: session, error } = await app.auth.signInWithPassword({ email: vera.email, password: vera.password });
  if (error || !session.session) throw error ?? new Error("No session");
  const response = await page.request.post("/api/app/data", {
    headers: { Authorization: `Bearer ${session.session.access_token}` },
    data: { loader: "followingTab", args: [] },
  });
  expect(response.ok()).toBe(true);
  const body = await response.text();
  for (const other of [host, glinda, oz]) {
    expect(body).not.toContain(other.id);
    expect(body).not.toContain(other.email);
  }
  const { data } = JSON.parse(body) as { data: { eventsTogether: { title: string }[] } };
  expect(data.eventsTogether.map((event) => event.title)).toEqual([dinner.title, party.title]);
});

test("nothing shows for replies that aren't yes, past or cancelled events, and people who aren't friends", async ({
  page,
}) => {
  const id = uniqueId();
  const host = await createAccount("Hal Host");
  const vera = await createAccount("Vera Viewer");
  const [friend, oneWay, asked, blocked, stranger] = await Promise.all(
    ["Fran Friend", "Wes Oneway", "Ada Asked", "Bo Blocked", "Stan Stranger"].map((name) => createAccount(name)),
  );
  await makeFriends(vera.id, friend.id);
  // Vera follows Wes, who doesn't follow back. Ada hasn't approved Vera.
  await follow(vera.id, oneWay.id);
  await follow(asked.id, vera.id);
  await follow(vera.id, asked.id, "pending");
  // Bo blocked Vera, and the follows are still there.
  await makeFriends(vera.id, blocked.id);
  await db.from("user_blocks").insert({ blocker_id: blocked.id, blocked_id: vera.id });

  /** An event Vera answered, with a yes unless `reply` says otherwise. */
  const withVera = async (title: string, date: string | null, reply = "yes") => {
    const event = await createEvent(host.id, `${title} ${id}`, date);
    await addGuest(event.id, { name: "Vera", email: vera.email, rsvp_status: reply });
    return event;
  };
  // Vera and people who aren't her friends.
  const gala = await withVera("Gala", inDays(3));
  for (const other of [oneWay, asked, blocked, stranger]) await addGuest(gala.id, yes(other, "Guest"));
  // Fran hasn't said yes to any of these.
  for (const [title, reply] of [["Maybe", "maybe"], ["Declined", "no"], ["Waiting", "pending"]]) {
    const event = await withVera(title, inDays(4));
    await addGuest(event.id, { name: "Fran", email: friend.email, rsvp_status: reply });
  }
  // Fran did, and it's over, has no date, or is cancelled.
  for (const [title, date] of [["Past", inDays(-2)], ["Undated", null], ["Cancelled", inDays(4)]] as const) {
    const event = await withVera(title, date);
    await addGuest(event.id, yes(friend, "Fran"));
    if (title === "Cancelled") {
      await db.from("events").update({ cancelled_at: new Date().toISOString() }).eq("id", event.id);
    }
  }
  // Fran is going, and Vera isn't: no invitation, and a maybe.
  const secret = await createEvent(host.id, `Secret ${id}`, inDays(4));
  await addGuest(secret.id, yes(friend, "Fran"));
  const unsure = await withVera("Unsure", inDays(4), "maybe");
  await addGuest(unsure.id, yes(friend, "Fran"));

  await signIn(page, vera);
  await page.goto("/dashboard/following");
  await expect(page.getByRole("link", { name: "Fran Friend, friends" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Coming up together" })).toHaveCount(0);
  await expect(page.getByText(id)).toHaveCount(0);

  // Fran changes the maybe to a yes, and that one shows, naming only Fran.
  const { data: maybe } = await db.from("events").select("id").eq("title", `Maybe ${id}`).single();
  await db.from("event_guests").update({ rsvp_status: "yes" }).eq("event_id", maybe!.id);
  await page.reload();
  const section = page.getByRole("region", { name: "Coming up together" });
  await expect(section.getByRole("listitem")).toHaveCount(1);
  await expect(section).toContainText(`Maybe ${id}`);
  await expect(section).toContainText("Fran Friend is going");
});
