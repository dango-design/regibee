// "Friends with Glinda and Oz" on a profile: the people who are friends with
// both the signed-in viewer and the profile's person. It tells people who
// follows whom, so most of this checks who must not see it, and who must not
// be named. Each account can turn it off.

import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "./test";
import { createAccount, db, signIn, waitForReact } from "./fixtures";
import { localSupabase } from "./local-supabase";
import { SHOW_BY_DEFAULT } from "../src/lib/friends-in-common";

async function follow(followerId: string, followeeId: string, status: "approved" | "pending" = "approved") {
  const { error } = await db.from("follows").insert({ follower_id: followerId, followee_id: followeeId, status });
  if (error) throw error;
}

async function makeFriends(a: string, b: string) {
  await follow(a, b);
  await follow(b, a);
}

async function choose(accountId: string, show: boolean | null) {
  const { error } = await db.from("profiles").update({ show_friends_in_common: show }).eq("id", accountId);
  if (error) throw error;
}

async function openProfile(page: Page, account: { id: string; name: string }) {
  const { data } = await db.from("profiles").select("public_id").eq("id", account.id).single();
  await page.goto(`/u/${data!.public_id}`);
  await expect(page.getByRole("heading", { name: account.name, level: 1 })).toBeVisible();
}

async function account(name: string) {
  const created = await createAccount(name);
  await choose(created.id, true);
  return { ...created, name };
}

const line = (page: Page) => page.getByText(/^Friends with /);

test("a friend sees who is friends with both of you, and nobody else is named", async ({ page, browser }) => {
  const [vera, pat, glinda, oz] = await Promise.all(
    ["Vera Viewer", "Pat Person", "Glinda Good", "Oz Diggs"].map(account),
  );
  await makeFriends(vera.id, pat.id);
  for (const friend of [glinda, oz]) {
    await makeFriends(vera.id, friend.id);
    await makeFriends(pat.id, friend.id);
  }
  // None of these may be named. Mine is only Vera's friend and Theirs only
  // Pat's. Pat follows Wes, who doesn't follow back, and Ada hasn't approved
  // Pat. Bo blocked Pat and Cy blocked Vera, with the follows still there.
  // Olive turned it off.
  const [mine, theirs, oneWay, asked, blockedPat, blockedVera, optedOut] = await Promise.all(
    ["Mina Mine", "Theo Theirs", "Wes Oneway", "Ada Asked", "Bo Blocker", "Cy Blocker", "Olive Out"].map(account),
  );
  await makeFriends(vera.id, mine.id);
  await makeFriends(pat.id, theirs.id);
  for (const friend of [oneWay, asked, blockedPat, blockedVera, optedOut]) await makeFriends(vera.id, friend.id);
  await follow(pat.id, oneWay.id);
  await follow(asked.id, pat.id);
  await follow(pat.id, asked.id, "pending");
  for (const friend of [blockedPat, blockedVera, optedOut]) await makeFriends(pat.id, friend.id);
  await db.from("user_blocks").insert([
    { blocker_id: blockedPat.id, blocked_id: pat.id },
    { blocker_id: blockedVera.id, blocked_id: vera.id },
  ]);
  await choose(optedOut.id, false);

  await signIn(page, vera);
  await openProfile(page, pat);
  await expect(line(page)).toHaveText("Friends with Glinda Good and Oz Diggs");

  // The phone app's profile screen gets the same two names from the loader,
  // and nobody's account id or email address.
  const { apiUrl, anonKey } = localSupabase();
  const app = createClient(apiUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: session, error } = await app.auth.signInWithPassword({ email: vera.email, password: vera.password });
  if (error || !session.session) throw error ?? new Error("No session");
  const { data: patProfile } = await db.from("profiles").select("public_id").eq("id", pat.id).single();
  const response = await page.request.post("/api/app/data", {
    headers: { Authorization: `Bearer ${session.session.access_token}` },
    data: { loader: "profilePage", args: [patProfile!.public_id] },
  });
  expect(response.ok()).toBe(true);
  const body = await response.text();
  for (const other of [pat, glinda, oz, mine, theirs, oneWay, asked, blockedPat, blockedVera, optedOut]) {
    expect(body).not.toContain(other.id);
    expect(body).not.toContain(other.email);
  }
  const { data: loaded } = JSON.parse(body) as { data: { friendsInCommon: { full_name: string }[] } };
  expect(loaded.friendsInCommon.map((friend) => friend.full_name)).toEqual(["Glinda Good", "Oz Diggs"]);

  // A name opens that person's profile, which says the same about Pat.
  await line(page).getByRole("link", { name: "Glinda Good" }).click();
  await expect(page.getByRole("heading", { name: "Glinda Good", level: 1 })).toBeVisible();
  await expect(line(page)).toHaveText("Friends with Pat Person");

  // Pat turns it off: nothing on Pat's profile, and Glinda's doesn't name Pat.
  await choose(pat.id, false);
  await openProfile(page, pat);
  await expect(line(page)).toHaveCount(0);
  await expect(page.getByText(/Glinda|Oz/)).toHaveCount(0);
  await openProfile(page, glinda);
  await expect(line(page)).toHaveCount(0);
  await choose(pat.id, true);

  // Signed out, and for someone who only follows Pat, there's nothing. Nor is
  // there on Pat's own profile.
  const guestPage = await (await browser.newContext()).newPage();
  await openProfile(guestPage, pat);
  await expect(line(guestPage)).toHaveCount(0);
  await guestPage.context().close();

  const fan = await account("Fay Follower");
  await follow(fan.id, pat.id);
  await makeFriends(fan.id, glinda.id);
  const fanPage = await (await browser.newContext()).newPage();
  await signIn(fanPage, fan);
  await openProfile(fanPage, pat);
  await expect(line(fanPage)).toHaveCount(0);
  await fanPage.context().close();

  const patPage = await (await browser.newContext()).newPage();
  await signIn(patPage, pat);
  await openProfile(patPage, pat);
  await expect(line(patPage)).toHaveCount(0);
  await patPage.context().close();
});

test("the account setting saves, and starts as the default says", async ({ page }) => {
  const [vera, pat, glinda] = await Promise.all(["Vera Viewer", "Pat Person", "Glinda Good"].map(account));
  await makeFriends(vera.id, pat.id);
  await makeFriends(vera.id, glinda.id);
  await makeFriends(pat.id, glinda.id);
  await choose(pat.id, null);

  await signIn(page, pat);
  await page.goto("/dashboard/account");
  const setting = page.getByRole("checkbox", { name: /Show friends in common/ });
  await expect(setting).toBeChecked({ checked: SHOW_BY_DEFAULT });
  await waitForReact(setting);
  const saved = async () =>
    (await db.from("profiles").select("show_friends_in_common").eq("id", pat.id).single()).data?.show_friends_in_common;
  await setting.click({ force: true });
  await expect.poll(saved).toBe(!SHOW_BY_DEFAULT);
  await page.reload();
  await expect(setting).toBeChecked({ checked: !SHOW_BY_DEFAULT });
});
