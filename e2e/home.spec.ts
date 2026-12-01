// Home's sections past the lists: what happened lately on the person's lists,
// and what people they follow added (src/lib/home-feed-server.ts). The rules
// that matter most: nothing about gifts to an owner who hides them, and only
// the followed lists the person may see on that profile.

import { expect, test } from "@playwright/test";
import { createAccount, createWishlist, db, signIn, uniqueId } from "./fixtures";

async function addItem(registryId: string, title: string, addedBy?: string) {
  const { data, error } = await db
    .from("registry_items")
    .insert({ registry_id: registryId, title, price: 20, quantity_needed: 1, ...(addedBy ? { added_by: addedBy } : {}) })
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

async function follow(followerId: string, followeeId: string) {
  const { error } = await db.from("follows").insert({ follower_id: followerId, followee_id: followeeId, status: "approved" });
  if (error) throw error;
}

test("Home shows gifts, a co-manager's new item and a suggestion, but no gifts the owner hides", async ({ page }) => {
  const owner = await createAccount("Olive Owner");
  const helper = await createAccount("Hank Helper");
  const id = uniqueId();

  const { registry: list, item } = await createWishlist(owner.id);
  const { error: managerError } = await db
    .from("registry_managers")
    .insert({ registry_id: list.id, user_id: helper.id, role: "manager" });
  if (managerError) throw managerError;
  const { error: giftError } = await db
    .from("purchases")
    .insert({ registry_item_id: item.id, buyer_name: "Priya", buyer_email: "priya@example.com", status: "purchased" });
  if (giftError) throw giftError;
  await addItem(list.id, `Stand Mixer ${id}`, helper.id);
  const { error: suggestionError } = await db
    .from("suggestions")
    .insert({ registry_id: list.id, title: `Bath Toys ${id}`, suggested_by_name: "Jo" });
  if (suggestionError) throw suggestionError;

  // A second list hides what's been reserved from its owner.
  const { registry: surprise, item: surpriseItem } = await createWishlist(owner.id, { settings: { hide_reservations: true } });
  const { error: hiddenError } = await db
    .from("purchases")
    .insert({ registry_item_id: surpriseItem.id, buyer_name: "Sid", buyer_email: "sid@example.com", status: "purchased" });
  if (hiddenError) throw hiddenError;

  await signIn(page, owner);
  await page.goto("/dashboard");
  const updates = page.getByRole("region", { name: "On your lists" });
  await expect(updates).toContainText(`Priya is giving ${item.title} from ${list.title}`);
  await expect(updates).toContainText(`Hank Helper added Stand Mixer ${id} to ${list.title}`);
  await expect(updates).toContainText(`Jo suggested Bath Toys ${id} for ${list.title}`);
  await expect(updates).not.toContainText(surprise.title);
  await expect(updates).not.toContainText("Sid");
});

test("Home shows what people you follow added, only on lists you may see on their profile", async ({ page }) => {
  const me = await createAccount("Fay Follower");
  const maya = await createAccount("Maya Maker");
  await follow(me.id, maya.id);
  const id = uniqueId();

  // On her profile for everyone: shown.
  const { registry: open } = await createWishlist(maya.id);
  // On her profile for friends only, and Maya doesn't follow back: left out.
  const { registry: friendsOnly } = await createWishlist(maya.id);
  // Private: left out.
  const { registry: hidden } = await createWishlist(maya.id);
  const { error } = await db
    .from("registries")
    .update({ listed_on_profile: true, profile_audience: "everyone" })
    .eq("id", open.id);
  if (error) throw error;
  await db.from("registries").update({ listed_on_profile: true, profile_audience: "friends" }).eq("id", friendsOnly.id);
  await db.from("registries").update({ is_private: true, is_public: false, listed_on_profile: true }).eq("id", hidden.id);
  await addItem(friendsOnly.id, `Friends Gift ${id}`);
  await addItem(hidden.id, `Private Gift ${id}`);

  await signIn(page, me);
  await page.goto("/dashboard");
  const following = page.getByRole("region", { name: "From people you follow" });
  // createWishlist adds one item to each list.
  await expect(following).toContainText(`Maya Maker added Wool Scarf`);
  await expect(following).toContainText(open.title);
  await expect(following).not.toContainText(friendsOnly.title);
  await expect(following).not.toContainText(hidden.title);
  await expect(following.getByRole("link", { name: new RegExp(open.title) })).toHaveAttribute("href", `/r/${open.slug}`);
});
