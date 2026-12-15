// Deleting an account from the Account page. The app stores require it, and
// it can't be undone, so this checks exactly what goes and what stays
// (src/lib/account-deletion.ts).

import { expect, test, type Page } from "./test";
import { createClient } from "@supabase/supabase-js";
import {
  createAccount,
  createRegistryWithItem,
  createWishlist,
  db,
  reserveGift,
  signIn,
  uniqueEmail,
  waitForReact,
} from "./fixtures";
import { localSupabase } from "./local-supabase";
import { waitForEmail } from "./mailbox";

test("deleting an account removes its own lists and guests' gifts, and hands a shared list to its co-manager", async ({ page, browser }) => {
  // A registry of their own, with a guest's gift on it.
  const { owner, registry: own, item } = await createRegistryWithItem();
  const guest = await browser.newContext();
  await reserveGift(await guest.newPage(), { slug: own.slug, name: "Glinda Guest", email: uniqueEmail("guest") });
  await guest.close();
  const { data: gift } = await db.from("purchases").select("id").eq("registry_item_id", item.id).single();
  // And a wishlist someone else helps manage.
  const { registry: shared } = await createWishlist(owner.id);
  const casey = await createAccount("Casey Comanager");
  const { error } = await db.from("registry_managers").insert({ registry_id: shared.id, user_id: casey.id, role: "manager" });
  if (error) throw error;

  await signIn(page, owner);
  await page.goto("/dashboard/account");
  // A click before React takes over the page does nothing.
  const deleteAccount = page.getByRole("button", { name: "Delete account" });
  await waitForReact(deleteAccount);
  await deleteAccount.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Delete your account?" })).toBeVisible();
  // It says what will happen before anything does.
  await expect(
    dialog.getByText(`“${own.title}” is deleted, with its items and gift funds, including the gift a guest reserved or gave.`),
  ).toBeVisible();
  await expect(
    dialog.getByText(`“${shared.title}” stays for the people who help manage it. Casey Comanager becomes its owner.`),
  ).toBeVisible();
  // The account has registries, so the button waits for the sentence.
  const deleteButton = dialog.getByRole("button", { name: "Delete account" });
  await expect(deleteButton).toBeDisabled();
  await dialog.getByLabel("Type “I want to delete my account” to confirm").fill("i want to delete my account");
  await deleteButton.click();
  await page.waitForURL((url) => url.pathname === "/");

  // The account, its registry, the item and the guest's gift are gone.
  const { data: user } = await db.auth.admin.getUserById(owner.id);
  expect(user.user).toBeNull();
  const { count: registries } = await db.from("registries").select("id", { count: "exact", head: true }).eq("id", own.id);
  expect(registries).toBe(0);
  const { count: items } = await db.from("registry_items").select("id", { count: "exact", head: true }).eq("id", item.id);
  expect(items).toBe(0);
  // The guest's gift goes too, with their name and email.
  const { count: gifts } = await db.from("purchases").select("id", { count: "exact", head: true }).eq("id", gift!.id);
  expect(gifts).toBe(0);

  // The shared wishlist stays, now Casey's.
  const { data: kept } = await db.from("registries").select("owner_id").eq("id", shared.id).single();
  expect(kept?.owner_id).toBe(casey.id);
  const { data: managers } = await db.from("registry_managers").select("user_id, role").eq("registry_id", shared.id);
  expect(managers).toEqual([{ user_id: casey.id, role: "owner" }]);

  // They can't sign in again.
  const anon = createClient(localSupabase().apiUrl, localSupabase().anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: signInError } = await anon.auth.signInWithPassword({ email: owner.email, password: owner.password });
  expect(signInError?.message).toBe("Invalid login credentials");
});

/** Deletes the account from its Account page, typing the sentence when it has lists. */
async function deleteFromAccountPage(page: Page, account: { email: string; password: string }) {
  await signIn(page, account);
  await page.goto("/dashboard/account");
  const open = page.getByRole("button", { name: "Delete account" });
  await waitForReact(open);
  await open.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Type “I want to delete my account” to confirm").fill("i want to delete my account");
  await dialog.getByRole("button", { name: "Delete account" }).click();
  await page.waitForURL((url) => url.pathname === "/");
}

async function addManager(registryId: string, name: string) {
  const person = await createAccount(name);
  const { error } = await db.from("registry_managers").insert({ registry_id: registryId, user_id: person.id, role: "manager" });
  if (error) throw error;
  return person;
}

test("an item from a deleted list that's also on a handed-over list keeps its gifts", async ({ page, browser }) => {
  const { owner, registry: own, item } = await createRegistryWithItem();
  const { registry: shared } = await createWishlist(owner.id);
  await addManager(shared.id, "Casey Comanager");
  await db.from("registry_item_placements").insert({ item_id: item.id, registry_id: shared.id });
  const guest = await browser.newContext();
  await reserveGift(await guest.newPage(), { slug: own.slug, name: "Glinda Guest", email: uniqueEmail("guest") });
  await guest.close();

  await deleteFromAccountPage(page, owner);

  // The item lives on the shared list now, and Glinda's gift is still on it.
  const { data: kept } = await db.from("registry_items").select("registry_id, quantity_fulfilled").eq("id", item.id).single();
  expect(kept).toEqual({ registry_id: shared.id, quantity_fulfilled: 1 });
  // The cleanup runs after the account is gone, so give it time to finish.
  await page.waitForTimeout(1000);
  const { data: gifts } = await db.from("purchases").select("buyer_name").eq("registry_item_id", item.id);
  expect(gifts).toEqual([{ buyer_name: "Glinda Guest" }]);
});

test("an account with an item on two of its lists can be deleted, whichever list was made first", async ({ page }) => {
  const maya = await createAccount("Maya Owner");
  const { registry: first, item: firstItem } = await createWishlist(maya.id);
  const { registry: second, item: secondItem } = await createWishlist(maya.id);
  const { error } = await db.from("registry_item_placements").insert([
    { item_id: firstItem.id, registry_id: second.id },
    { item_id: secondItem.id, registry_id: first.id },
  ]);
  if (error) throw error;

  await deleteFromAccountPage(page, maya);

  const { data: user } = await db.auth.admin.getUserById(maya.id);
  expect(user.user).toBeNull();
  const { count } = await db
    .from("registry_items")
    .select("id", { count: "exact", head: true })
    .in("id", [firstItem.id, secondItem.id]);
  expect(count).toBe(0);
});

test("lists that share items and go to different people get an item each, unless it has a gift", async ({ page, browser }) => {
  const maya = await createAccount("Maya Owner");
  const { registry: one, item: plain } = await createWishlist(maya.id);
  const { registry: two, item: own } = await createWishlist(maya.id);
  const casey = await addManager(one.id, "Casey Comanager");
  const dana = await addManager(two.id, "Dana Comanager");
  const { data: gifted, error } = await db
    .from("registry_items")
    .insert({ registry_id: one.id, title: "Gifted Kettle", price: 30, quantity_needed: 1 })
    .select("id")
    .single();
  if (error) throw error;
  const { error: placeError } = await db.from("registry_item_placements").insert([
    { item_id: plain.id, registry_id: two.id },
    { item_id: gifted.id, registry_id: two.id },
  ]);
  if (placeError) throw placeError;
  await db.from("registries").update({ item_order: [plain.id, own.id, gifted.id] }).eq("id", two.id);
  const { error: giftError } = await db
    .from("purchases")
    .insert({ registry_item_id: gifted.id, buyer_name: "Glinda Guest", quantity: 1, status: "purchased" });
  if (giftError) throw giftError;

  await deleteFromAccountPage(page, maya);

  const { data: lists } = await db.from("registries").select("id, owner_id").in("id", [one.id, two.id]);
  expect(Object.fromEntries((lists ?? []).map((l) => [l.id, l.owner_id]))).toEqual({ [one.id]: casey.id, [two.id]: dana.id });
  // Dana has her own copy of the item nobody has given, in the same place on the list.
  await expect
    .poll(async () => (await db.from("registry_items").select("id").eq("registry_id", two.id).eq("title", plain.title)).data?.length)
    .toBe(1);
  const { data: copy } = await db
    .from("registry_items")
    .select("id, price, quantity_fulfilled")
    .eq("registry_id", two.id)
    .eq("title", plain.title)
    .single();
  expect(copy).toMatchObject({ price: 40, quantity_fulfilled: 0 });
  expect(copy!.id).not.toBe(plain.id);
  await expect
    .poll(async () => (await db.from("registries").select("item_order").eq("id", two.id).single()).data?.item_order)
    .toEqual([copy!.id, own.id, gifted.id]);
  // The one with a gift stays shared, so nobody buys it twice.
  const { data: placements } = await db.from("registry_item_placements").select("item_id").eq("registry_id", two.id);
  expect(placements).toEqual([{ item_id: gifted.id }]);

  // Each of them can change their own.
  const context = await browser.newContext();
  const danaPage = await context.newPage();
  await signIn(danaPage, dana);
  await danaPage.goto(`/dashboard/registry/${two.id}`);
  await expect(danaPage.getByText(plain.title).first()).toBeVisible();
  await context.close();
});

test("deleting an account calls off the group gifts it organized and emails who chipped in", async ({ page }) => {
  const maya = await createAccount("Maya Owner");
  const oz = await createAccount("Oz Organizer");
  const { registry, item } = await createWishlist(maya.id);

  // A group gift Oz started, as src/lib/actions/group-gifts.ts starts one: a
  // reservation in his name, and someone chipping in. The action holds it for
  // a year, which the reserve function itself doesn't allow.
  const guest = createClient(localSupabase().apiUrl, localSupabase().anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: anonError } = await guest.auth.signInAnonymously();
  if (anonError) throw anonError;
  const { data: reservationId, error: reserveError } = await guest.rpc("reserve_registry_item", {
    p_item_id: item.id,
    p_buyer_name: "Oz and others",
    p_buyer_email: oz.email,
    p_message: null,
    p_hold_days: 30,
  });
  if (reserveError) throw reserveError;
  const token = crypto.randomUUID().replace(/-/g, "");
  const { data: groupGift, error: giftError } = await db
    .from("group_gifts")
    .insert({ token, registry_id: registry.id, item_id: item.id, purchase_id: reservationId, organizer_id: oz.id })
    .select("id")
    .single();
  if (giftError) throw giftError;
  const pledgerEmail = uniqueEmail("scarecrow");
  const { error: pledgeError } = await db.from("group_gift_pledges").insert({
    group_gift_id: groupGift.id,
    token: crypto.randomUUID().replace(/-/g, ""),
    name: "Scarecrow",
    email: pledgerEmail,
    amount: 10,
  });
  if (pledgeError) throw pledgeError;

  // Oz has nothing of his own, so two buttons are enough.
  await signIn(page, oz);
  await page.goto("/dashboard/account");
  const open = page.getByRole("button", { name: "Delete account" });
  await waitForReact(open);
  await open.click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete account" }).click();
  await page.waitForURL((url) => url.pathname === "/");

  // The item is open to gifts again, not held for a year (#149).
  await expect
    .poll(async () => (await db.from("purchases").select("status").eq("id", reservationId).single()).data?.status)
    .not.toBe("reserved");
  const { data: itemRow } = await db.from("registry_items").select("quantity_fulfilled").eq("id", item.id).single();
  expect(itemRow?.quantity_fulfilled).toBe(0);

  // Scarecrow hears it's called off, and why.
  const email = await waitForEmail(pledgerEmail, `The group gift of "${item.title}" was called off`);
  expect(email.html).toContain("Oz Organizer deleted their Regibee account");
});
