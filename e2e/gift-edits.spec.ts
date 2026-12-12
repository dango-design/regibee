// Once an item is given, its Edit item dialog shows who gave it, their email
// and when. The list's managers can fix those details or remove the gift, such
// as when a guest made a mistake and asked (src/lib/gifts.ts,
// 20261212045038_edit_gifts.sql).

import { createClient } from "@supabase/supabase-js";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { createAccount, createWishlist, db, signIn, uniqueEmail } from "./fixtures";
import { emailsTo } from "./mailbox";
import { localSupabase } from "./local-supabase";

/** Saves a gift a guest gave, with its count on the item. */
async function giveGift(itemId: string, gift: Record<string, unknown>) {
  const { data, error } = await db
    .from("purchases")
    .insert({ registry_item_id: itemId, buyer_name: "Glinda Guest", quantity: 1, status: "purchased", ...gift })
    .select("id")
    .single();
  if (error) throw error;
  const { error: countError } = await db
    .from("registry_items")
    .update({ quantity_fulfilled: (gift.quantity as number | undefined) ?? 1 })
    .eq("id", itemId);
  if (countError) throw countError;
  return data.id as string;
}

async function readGift(id: string) {
  const { data } = await db
    .from("purchases")
    .select("buyer_name, buyer_email, quantity, message, status, created_at")
    .eq("id", id)
    .single();
  return data!;
}

async function fulfilled(itemId: string) {
  const { data } = await db.from("registry_items").select("quantity_fulfilled").eq("id", itemId).single();
  return data?.quantity_fulfilled;
}

async function openItem(page: Page, title: string) {
  await page.getByRole("heading", { name: title }).click();
  const dialog = page.getByRole("dialog", { name: "Edit item" });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** Runs updateGift as an account, the way the phone app does. */
async function updateAs(request: APIRequestContext, account: { email: string; password: string }, args: unknown[]) {
  const client = createClient(localSupabase().apiUrl, localSupabase().anonKey, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword(account);
  if (error) throw error;
  const response = await request.post("/api/app/action", {
    headers: { Authorization: `Bearer ${data.session.access_token}` },
    data: { action: "registry.updateGift", args },
  });
  return (await response.json()) as { result: { error?: string; success?: true } };
}

test("an owner sees who gave an item, fixes the details, and can remove the gift", async ({ page }) => {
  const owner = await createAccount("Remi Owner");
  const { registry, item } = await createWishlist(owner.id);
  await db.from("registry_items").update({ quantity_needed: 3 }).eq("id", item.id);
  const wrong = uniqueEmail("glidna");
  const right = uniqueEmail("glinda");
  const giftId = await giveGift(item.id, {
    buyer_email: wrong,
    message: "Happy birthday!",
    created_at: "2026-11-20T18:00:00Z",
  });

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  let dialog = await openItem(page, item.title);
  await expect(dialog.getByText("Glinda Guest")).toBeVisible();
  await expect(dialog.getByText(wrong)).toBeVisible();
  await expect(dialog.getByText("Nov 20, 2026")).toBeVisible();
  await expect(dialog.getByText("Happy birthday!")).toBeVisible();

  // Glinda mistyped her email, and gave two.
  await dialog.getByRole("button", { name: "Change Glinda Guest's gift" }).click();
  await page.getByRole("menuitem", { name: "Edit gift details" }).click();
  const edit = page.getByRole("dialog", { name: "Edit gift details" });
  // With nothing changed, there's nothing to save.
  await edit.getByRole("button", { name: "Review changes" }).click();
  await expect(edit.getByText("Nothing has changed.")).toBeVisible();
  await edit.getByRole("textbox", { name: /^Their email/ }).fill(right);
  await edit.getByRole("textbox", { name: /^How many/ }).fill("2");
  await edit.getByLabel(/^Given on/).fill("2026-11-18");
  // A double-click doesn't skip the review.
  await edit.getByRole("button", { name: "Review changes" }).dblclick();
  const review = page.getByRole("dialog", { name: "Save these changes?" });
  await expect(review.getByText(wrong)).toBeVisible();
  await expect(review.getByText(right)).toBeVisible();
  await expect(review.getByText("Nov 18, 2026")).toBeVisible();
  expect((await readGift(giftId)).buyer_email).toBe(wrong);
  await page.waitForTimeout(700);
  await review.getByRole("button", { name: "Save changes" }).click();
  await expect(review).toBeHidden();

  // The item's dialog is still open behind it, with the new details.
  dialog = page.getByRole("dialog", { name: "Edit item" });
  await expect(dialog.getByText(right)).toBeVisible();
  expect(await readGift(giftId)).toMatchObject({
    buyer_name: "Glinda Guest",
    buyer_email: right,
    quantity: 2,
    message: "Happy birthday!",
    status: "purchased",
  });
  expect((await readGift(giftId)).created_at).toContain("2026-11-18");
  expect(await fulfilled(item.id)).toBe(2);

  // Removing it takes a typed sentence, and puts the item back on the list.
  await dialog.getByRole("button", { name: "Change Glinda Guest's gift" }).click();
  await page.getByRole("menuitem", { name: "Remove gift" }).click();
  const confirm = page.getByRole("dialog", { name: "Remove Glinda Guest's gift?" });
  const remove = confirm.getByRole("button", { name: "Remove gift" });
  await expect(remove).toBeDisabled();
  await confirm.getByRole("textbox").fill("I want to remove this gift");
  await remove.click();
  await expect(confirm).toBeHidden();
  await expect(dialog.getByText("Glinda Guest")).toHaveCount(0);
  expect((await readGift(giftId)).status).toBe("cancelled");
  expect(await fulfilled(item.id)).toBe(0);

  // Nobody heard about either.
  await page.waitForTimeout(2000);
  expect(await emailsTo(wrong)).toHaveLength(0);
  expect(await emailsTo(right)).toHaveLength(0);
});

test("only a gift the list's page shows its manager can change", async ({ request }) => {
  const owner = await createAccount("Remi Owner");
  const stranger = await createAccount("Sal Stranger");
  const edit = { name: "Someone Else", email: "", note: "" };
  const gone = "This gift isn't on the list anymore.";

  // Someone else's list, and a gift named with a list it isn't on.
  const { registry, item } = await createWishlist(owner.id);
  const giftId = await giveGift(item.id, {});
  const { registry: theirs } = await createWishlist(stranger.id);
  expect((await updateAs(request, stranger, [giftId, registry.id, edit])).result.error).toBe("Not authorized");
  expect((await updateAs(request, stranger, [giftId, theirs.id, edit])).result.error).toBe(gone);

  // More than the item asks for, and a secret giver's gift.
  expect((await updateAs(request, owner, [giftId, registry.id, { ...edit, quantity: 2 }])).result.error).toBe("It can be 1 at most.");
  const { registry: secretList, item: secretItem } = await createWishlist(owner.id);
  const secretId = await giveGift(secretItem.id, { hide_giver: true });
  expect((await updateAs(request, owner, [secretId, secretList.id, edit])).result.error).toContain("secret giver");

  // The owner hides gifts from themselves, and this one hasn't been revealed.
  const { registry: hiding, item: hiddenItem } = await createWishlist(owner.id, {
    settings: { gift_visibility: "hidden", hide_reservations: true },
  });
  const hiddenId = await giveGift(hiddenItem.id, {});
  expect((await updateAs(request, owner, [hiddenId, hiding.id, edit])).result.error).toBe(gone);
  // Once it's revealed, they can fix the name but not the count or the day.
  await db.from("gift_reveals").insert({ registry_id: hiding.id, revealed_at: new Date(Date.now() - 1000).toISOString() });
  await db.from("purchases").update({ created_at: "2026-11-20T18:00:00Z" }).eq("id", hiddenId);
  expect((await updateAs(request, owner, [hiddenId, hiding.id, { ...edit, givenAt: "2026-11-01T12:00:00Z" }])).result.error).toContain(
    "hidden from you",
  );
  expect((await updateAs(request, owner, [hiddenId, hiding.id, edit])).result.success).toBe(true);
  expect((await readGift(hiddenId)).buyer_name).toBe("Someone Else");

  for (const id of [giftId, secretId]) expect((await readGift(id)).buyer_name).toBe("Glinda Guest");
});

test("a gift toward an item the owner bought leaves the item's count alone", async ({ request }) => {
  const owner = await createAccount("Remi Owner");
  const { registry, item } = await createWishlist(owner.id);
  await db.from("registry_items").update({ quantity_needed: 2, is_parent_purchased: true }).eq("id", item.id);
  const giftId = await giveGift(item.id, {});
  await db.from("registry_items").update({ quantity_fulfilled: 2 }).eq("id", item.id);

  const edit = { name: "Glinda Guest", email: "", note: "" };
  expect((await updateAs(request, owner, [giftId, registry.id, { ...edit, quantity: 3 }])).result.error).toBe("It can be 2 at most.");
  expect((await updateAs(request, owner, [giftId, registry.id, { ...edit, quantity: 2 }])).result.success).toBe(true);
  expect((await readGift(giftId)).quantity).toBe(2);
  expect(await fulfilled(item.id)).toBe(2);
});
