// A profile in the phone app: the app's screen loads the same page loader as
// the website (src/lib/profile-page.ts), through /api/app/data. Who sees
// which lists and which parts of the gift profile is decided there, so each
// kind of viewer gets only what the website would show them.

import { createClient } from "@supabase/supabase-js";
import type { APIRequestContext } from "@playwright/test";
import type { ProfilePageData } from "../src/lib/profile-page-types";
import { expect, test } from "./test";
import { createAccount, createWishlist, db } from "./fixtures";
import { localSupabase } from "./local-supabase";

type Account = Awaited<ReturnType<typeof createAccount>>;

async function token(account: Account): Promise<string> {
  const client = createClient(localSupabase().apiUrl, localSupabase().anonKey, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword(account);
  if (error || !data.session) throw error ?? new Error("No session");
  return data.session.access_token;
}

/** The profile as the app loads it for this account, or signed out. Null when it isn't found. */
async function appProfile(request: APIRequestContext, publicId: string, as: Account | null): Promise<ProfilePageData | null> {
  const response = await request.post("/api/app/data", {
    headers: as ? { Authorization: `Bearer ${await token(as)}` } : {},
    data: { loader: "profilePage", args: [publicId] },
  });
  expect(response.ok()).toBe(true);
  return ((await response.json()) as { data?: ProfilePageData }).data ?? null;
}

async function follow(follower: Account, followee: Account) {
  await db
    .from("follows")
    .insert({ follower_id: follower.id, followee_id: followee.id, status: "approved", approved_at: new Date().toISOString() })
    .throwOnError();
}

test("the app shows each viewer only what a profile's owner shows them", async ({ request }) => {
  const owner = await createAccount("Olive Owner");
  const friend = await createAccount("Fran Friend");
  const follower = await createAccount("Fay Follower");
  const blocked = await createAccount("Bo Blocked");
  await follow(friend, owner);
  await follow(owner, friend);
  await follow(follower, owner);
  await db.from("user_blocks").insert({ blocker_id: owner.id, blocked_id: blocked.id }).throwOnError();

  const titles: Record<string, string> = {};
  for (const audience of ["everyone", "followers", "friends"]) {
    const { registry } = await createWishlist(owner.id);
    titles[audience] = registry.title;
    await db.from("registries").update({ listed_on_profile: true, profile_audience: audience }).eq("id", registry.id).throwOnError();
  }
  // A list that isn't on the profile never shows.
  const { registry: unlisted } = await createWishlist(owner.id);
  await db.from("registries").update({ listed_on_profile: false }).eq("id", unlisted.id).throwOnError();
  await db
    .from("profiles")
    .update({
      gift_profile: {
        birthday: { month: 3, day: 4 },
        sizes: { shoes: "9" },
        likes: ["Tea"],
        audience: { birthday: "followers", sizes: "friends", likes: "everyone" },
      },
    })
    .eq("id", owner.id)
    .throwOnError();
  const { data: profile } = await db.from("profiles").select("public_id").eq("id", owner.id).single();
  const publicId = profile!.public_id as string;
  const shown = (page: ProfilePageData | null) => page!.registries.map((r) => r.title).sort();

  const visitor = await appProfile(request, publicId, null);
  expect(visitor!.relation.state).toBe("signed-out");
  expect(shown(visitor)).toEqual([titles.everyone]);
  expect(visitor!.giftProfile).toEqual({ likes: ["Tea"] });

  const asFollower = await appProfile(request, publicId, follower);
  expect(asFollower!.relation).toEqual({ state: "approved", followsYou: false });
  expect(shown(asFollower)).toEqual([titles.everyone, titles.followers].sort());
  expect(asFollower!.giftProfile).toEqual({ likes: ["Tea"], birthday: { month: 3, day: 4 } });

  const asFriend = await appProfile(request, publicId, friend);
  expect(asFriend!.relation).toEqual({ state: "approved", followsYou: true });
  expect(shown(asFriend)).toEqual(Object.values(titles).sort());
  expect(asFriend!.giftProfile.sizes).toEqual({ shoes: "9" });
  // The owner's choices of who sees each part are the owner's own.
  expect(asFriend!.giftProfile.audience).toBeUndefined();

  const own = await appProfile(request, publicId, owner);
  expect(own!.isOwnProfile).toBe(true);
  expect(own!.giftProfile.audience).toBeDefined();

  // Someone the owner blocked finds nothing, as for a link that was never right.
  expect(await appProfile(request, publicId, blocked)).toBeNull();
  expect(await appProfile(request, "nobody-aaaaaaaaaa", null)).toBeNull();

  // Nothing in any answer names the owner's account or email.
  const raw = JSON.stringify([visitor, asFollower, asFriend]);
  expect(raw).not.toContain(owner.id);
  expect(raw).not.toContain(owner.email);
});
