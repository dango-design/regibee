// The What's new feed on the Friends tab (src/lib/friends-feed.ts): what the
// people someone follows added and started, birthdays soon and follow
// requests. The rule that matters most: only lists the person may see on
// their owner's profile, and nothing about gifts.

import { expect, test } from "./test";
import { createAccount, createWishlist, db, signIn, uniqueId, waitForReact } from "./fixtures";
import { addDays } from "../src/lib/gift-profile";

const DAY_MS = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString();

async function follow(followerId: string, followeeId: string, status: "pending" | "approved" = "approved", approvedAt = daysAgo(0)) {
  const { error } = await db.from("follows").insert({
    follower_id: followerId,
    followee_id: followeeId,
    status,
    approved_at: status === "approved" ? approvedAt : null,
  });
  if (error) throw error;
}

/** A list made two months ago with nothing added since, on its owner's profile unless `sharing` says otherwise. */
async function oldList(ownerId: string, title: string, sharing: Record<string, unknown>) {
  const { registry } = await createWishlist(ownerId);
  const { data, error } = await db
    .from("registries")
    .update({ title, created_at: daysAgo(60), listed_on_profile: true, ...sharing })
    .eq("id", registry.id)
    .select("id, slug, title")
    .single();
  if (error) throw error;
  await db.from("registry_items").update({ created_at: daysAgo(60) }).eq("registry_id", registry.id);
  return data as { id: string; slug: string; title: string };
}

async function addItem(registryId: string, title: string, createdAt: string) {
  const { data, error } = await db
    .from("registry_items")
    .insert({ registry_id: registryId, title, price: 20, quantity_needed: 1, created_at: createdAt })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

test("the feed shows what people you follow added, only on lists you may see, with filters", async ({ page }) => {
  const id = uniqueId();
  const me = await createAccount("Fay Follower");
  const maya = await createAccount("Maya Maker");
  await follow(me.id, maya.id);

  const open = await oldList(maya.id, `Open List ${id}`, { profile_audience: "everyone" });
  // Maya doesn't follow back, so a list for friends isn't Fay's to see.
  const friendsOnly = await oldList(maya.id, `Friends List ${id}`, { profile_audience: "friends" });
  // The database won't let a private list be on a profile.
  const hidden = await oldList(maya.id, `Private List ${id}`, {
    is_private: true,
    is_public: false,
    listed_on_profile: false,
  });

  // Two added together this morning, and one a week before.
  const itemId = await addItem(open.id, `Teapot ${id}`, daysAgo(0.1));
  await addItem(open.id, `Kettle ${id}`, daysAgo(0.2));
  await addItem(open.id, `Trivet ${id}`, daysAgo(7.5));
  await addItem(friendsOnly.id, `Friends Gift ${id}`, daysAgo(0.1));
  await addItem(hidden.id, `Private Gift ${id}`, daysAgo(0.1));
  const { error } = await db
    .from("purchases")
    .insert({ registry_item_id: itemId, buyer_name: "Priya Giver", buyer_email: "priya@example.com", status: "purchased" });
  if (error) throw error;

  await signIn(page, me);
  await page.goto("/dashboard/following");
  const feed = page.getByRole("list", { name: "What's new" });
  await expect(feed).toContainText(`Maya Maker added 2 items to Open List ${id}`);
  await expect(feed).toContainText(`Maya Maker added an item to Open List ${id}`);
  await expect(feed.getByRole("link", { name: new RegExp(`Teapot ${id}`) })).toHaveAttribute(
    "href",
    `/r/${open.slug}?item=${itemId}`,
  );
  await expect(page.getByRole("link", { name: "Maya Maker, something new" })).toBeVisible();
  for (const secret of [friendsOnly.title, `Friends Gift ${id}`, hidden.title, `Private Gift ${id}`, "Priya"]) {
    await expect(page.getByText(secret)).toHaveCount(0);
  }

  // The Lists filter shows the list itself, stays after a reload, and still
  // hides the others.
  const lists = page.getByRole("button", { name: "Lists", exact: true });
  await waitForReact(lists);
  await lists.click();
  await expect(feed).toHaveCount(0);
  await expect(page.getByRole("link", { name: new RegExp(open.title) })).toBeVisible();
  await expect(page).toHaveURL(/\?show=lists$/);
  await page.reload();
  await expect(page.getByRole("link", { name: new RegExp(open.title) })).toBeVisible();
  await expect(page.getByText(friendsOnly.title)).toHaveCount(0);
  await expect(page.getByText(hidden.title)).toHaveCount(0);
});

test("a new list, a new friend and a birthday show in the feed, and a request can be answered there", async ({ page }) => {
  const id = uniqueId();
  const me = await createAccount("Remi Reader");
  const leo = await createAccount(`Leo ${id}`);
  const dot = await createAccount(`Dot ${id}`);
  await follow(me.id, leo.id, "approved", daysAgo(3));
  await follow(leo.id, me.id, "approved", daysAgo(2));
  await follow(dot.id, me.id, "pending");

  const birthday = addDays(new Date().toISOString().slice(0, 10), 6);
  await db
    .from("profiles")
    .update({ gift_profile: { birthday: { month: Number(birthday.slice(5, 7)), day: Number(birthday.slice(8, 10)) } } })
    .eq("id", leo.id);
  const { registry } = await createWishlist(leo.id);
  // Friends see a list shown only to friends.
  await db.from("registries").update({ listed_on_profile: true, profile_audience: "friends" }).eq("id", registry.id);

  await signIn(page, me);
  await page.goto("/dashboard/following");
  const feed = page.getByRole("list", { name: "What's new" });
  await expect(feed).toContainText(`Leo ${id}'s birthday is in 6 days`);
  await expect(feed).toContainText(`Leo ${id} started a wishlist`);
  await expect(feed).toContainText(registry.title);
  await expect(feed).toContainText(`You and Leo ${id} are friends now`);
  await expect(page.getByRole("link", { name: `Leo ${id}, friends, birthday soon` })).toBeVisible();

  const requests = page.getByRole("region", { name: "Want to follow you" });
  await expect(requests).toContainText(`Dot ${id} wants to follow you`);
  const approve = requests.getByRole("button", { name: "Approve" });
  await waitForReact(approve);
  await approve.click();
  await expect(requests).toHaveCount(0);
  // Remi has no photo, so the page asks for one now that Dot can see the account.
  await expect(page.getByText(`Add a photo so Dot ${id} can see it's you.`)).toBeVisible();
  const { data } = await db.from("follows").select("status").eq("follower_id", dot.id).eq("followee_id", me.id).single();
  expect(data?.status).toBe("approved");
});

test("with nothing new, the lists show straight away", async ({ page }) => {
  const id = uniqueId();
  const me = await createAccount("Quinn Quiet");
  const maya = await createAccount("Maya Still");
  await follow(me.id, maya.id, "approved", daysAgo(60));
  const list = await oldList(maya.id, `Old List ${id}`, { profile_audience: "everyone" });

  await signIn(page, me);
  await page.goto("/dashboard/following");
  await expect(page.getByText("Nothing new in the last month.")).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(list.title) })).toBeVisible();
  await expect(page.getByRole("button", { name: "Everything" })).toHaveCount(0);
});
