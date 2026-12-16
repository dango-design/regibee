// A group gift in the phone app: its screen loads the website's page loader
// (src/lib/group-gift-page.ts) and runs the website's actions, signed in or
// not. These check what each person gets through the app's routes: the
// list's owner learns nothing, only the organizer sees amounts and emails,
// and a guest can change only their own pledge.

import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import type { APIRequestContext } from "@playwright/test";
import type { GroupGiftPageData } from "../src/lib/group-gift-page-types";
import { expect, test } from "./test";
import { createAccount, createWishlist, db, uniqueEmail } from "./fixtures";
import { localSupabase } from "./local-supabase";

type Page = Extract<GroupGiftPageData, { surprise: false }>;
const secret = () => randomBytes(24).toString("base64url");
const anon = () => createClient(localSupabase().apiUrl, localSupabase().anonKey, { auth: { persistSession: false } });

async function accountToken(account: { email: string; password: string }) {
  const { data, error } = await anon().auth.signInWithPassword(account);
  if (error || !data.session) throw error ?? new Error("No session");
  return data.session.access_token;
}

/** The phone's own anonymous session, which the app makes for a signed-out guest. */
async function guestToken() {
  const { data, error } = await anon().auth.signInAnonymously();
  if (error || !data.session) throw error ?? new Error("No session");
  return data.session.access_token;
}

async function load(request: APIRequestContext, token: string, opts: { as?: string; pledge?: string } = {}) {
  const response = await request.post("/api/app/data", {
    headers: opts.as ? { Authorization: `Bearer ${opts.as}` } : {},
    data: { loader: "groupGiftPage", args: [token, opts.pledge ?? null] },
  });
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { data?: GroupGiftPageData }).data ?? null;
}

async function run(request: APIRequestContext, as: string, action: string, ...args: unknown[]) {
  const response = await request.post("/api/app/action", {
    headers: { Authorization: `Bearer ${as}` },
    data: { action: `groupGifts.${action}`, args },
  });
  return { status: response.status(), result: (await response.json()).result as { error?: string; pledgeToken?: string } | undefined };
}

async function createGroupGift() {
  const owner = await createAccount("Olive Owner");
  const organizer = await createAccount("Glinda Good");
  const { registry, item } = await createWishlist(owner.id);
  const { data: purchase } = await db
    .from("purchases")
    .insert({ registry_item_id: item.id, buyer_name: "Glinda and others", buyer_email: organizer.email, quantity: 1, status: "reserved" })
    .select("id")
    .single()
    .throwOnError();
  const token = secret();
  await db
    .from("group_gifts")
    .insert({ token, registry_id: registry.id, item_id: item.id, purchase_id: purchase!.id, organizer_id: organizer.id, goal_amount: 100 })
    .throwOnError();
  return { owner, organizer, registry, token };
}

test("a signed-out guest chips in, changes it and takes it back from the app", async ({ request }) => {
  const { token } = await createGroupGift();
  const before = (await load(request, token)) as Page;
  expect(before.viewer).toMatchObject({ role: "visitor", signedIn: false, myPledge: null });

  const phone = await guestToken();
  const email = uniqueEmail("pat");
  const pledged = await run(request, phone, "pledgeToGroupGift", { token, amount: 25, name: "Pat Guest", email });
  const pledge = pledged.result!.pledgeToken!;
  expect(pledge).toBeTruthy();

  // With the pledge's token, the page knows them. Without it, it doesn't, and shows nobody's amount.
  const mine = (await load(request, token, { pledge })) as Page;
  expect(mine.viewer.myPledge).toMatchObject({ amount: 25, paid: false });
  const other = (await load(request, token)) as Page;
  expect(other.viewer.myPledge).toBeNull();
  expect(other.view.pledged).toBe(25);
  expect(other.view.pledges).toEqual([{ id: null, name: "Pat Guest", amount: null, email: null, paid: false, isMine: false }]);

  // The same email from another phone is refused, unless it holds the pledge.
  const otherPhone = await guestToken();
  const again = { token, amount: 40, name: "Pat Guest", email };
  expect((await run(request, otherPhone, "pledgeToGroupGift", again)).result?.error).toContain("already chipped in with this email");
  expect((await run(request, otherPhone, "pledgeToGroupGift", { ...again, pledgeToken: secret() })).result?.error).toContain("already chipped in");
  expect((await run(request, phone, "pledgeToGroupGift", { ...again, pledgeToken: pledge })).result?.error).toBeUndefined();

  expect((await run(request, phone, "changePledge", token, pledge, 30)).result?.error).toBeUndefined();
  expect(((await load(request, token, { pledge })) as Page).viewer.myPledge?.amount).toBe(30);
  expect((await run(request, otherPhone, "changePledge", token, secret(), 5)).result?.error).toBe("We couldn't find your pledge.");

  // What only the organizer does needs an account.
  for (const [action, ...args] of [["setPledgePaid", token, "x", true], ["markGroupGiftBought", token], ["callOffGroupGift", token]] as [string, ...unknown[]][]) {
    expect((await run(request, phone, action, ...args)).status, action).toBe(403);
  }

  expect((await run(request, phone, "withdrawPledge", token, pledge)).result?.error).toBeUndefined();
  expect(((await load(request, token)) as Page).view.pledges).toEqual([]);
});

test("the organizer sees every pledge, and the list's owner only a surprise", async ({ request }) => {
  const { owner, organizer, registry, token } = await createGroupGift();
  const email = uniqueEmail("pat");
  await run(request, await guestToken(), "pledgeToGroupGift", { token, amount: 25, name: "Pat Guest", email });

  // Not the item, the organizer, or that anyone chipped in.
  expect(await load(request, token, { as: await accountToken(owner) })).toEqual({ surprise: true, listSlug: registry.slug });

  const as = await accountToken(organizer);
  const page = (await load(request, token, { as })) as Page;
  expect(page.viewer.role).toBe("organizer");
  expect(page.view.pledges).toMatchObject([{ name: "Pat Guest", amount: 25, email, paid: false }]);
  expect((await run(request, as, "setPledgePaid", token, page.view.pledges[0].id, true)).result?.error).toBeUndefined();
  expect(((await load(request, token, { as })) as Page).view.pledges[0].paid).toBe(true);
  expect((await run(request, as, "callOffGroupGift", token)).result?.error).toBeUndefined();
  expect(((await load(request, token)) as Page).view.status).toBe("ended");

  expect(await load(request, secret())).toBeNull();
});
