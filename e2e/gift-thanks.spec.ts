// A list's manager thanks someone for a gift (src/lib/gift-thanks.ts): the
// giver gets an email, and a push if they have the app, and sees it beside the
// gift on Saved → Given. Nothing lets an owner thank someone for a gift they
// hid from themselves, or reach a giver whose address they shouldn't have. A
// gift a manager marked can be thanked when they typed the giver's email.

import { createClient } from "@supabase/supabase-js";
import { expect, test } from "./test";
import { createAccount, createWishlist, db, signIn, uniqueEmail } from "./fixtures";
import { localSupabase } from "./local-supabase";
import { emailsTo, linkCalled, waitForEmail } from "./mailbox";
import { addPhone, pushesTo, waitForPush } from "./pushes";

type Account = Awaited<ReturnType<typeof createAccount>>;

async function giveGift(itemId: string, gift: Record<string, unknown>) {
  const { data, error } = await db
    .from("purchases")
    .insert({ registry_item_id: itemId, buyer_name: "Glinda Guest", quantity: 1, status: "purchased", ...gift })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

const thanksFor = async (purchaseId: string) =>
  (await db.from("gift_thanks").select("name, body, author_id").eq("purchase_id", purchaseId)).data ?? [];

/** Sends a thank-you the way the phone app does. */
async function thankAs(account: Account, purchaseId: string, registryId: string, body = "Thanks!") {
  const { apiUrl, anonKey } = localSupabase();
  const client = createClient(apiUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInWithPassword({ email: account.email, password: account.password });
  if (error) throw error;
  const response = await fetch("http://localhost:3100/api/app/action", {
    method: "POST",
    headers: { authorization: `Bearer ${data.session.access_token}`, "content-type": "application/json" },
    body: JSON.stringify({ action: "giftThanks.sendGiftThanks", args: [purchaseId, registryId, { body }] }),
  });
  return ((await response.json()) as { result: { error: string | null } }).result;
}

test("an owner thanks a guest, who gets an email and a push and sees it on Given", async ({ page, browser }) => {
  const owner = await createAccount("Remi Owner");
  const giver = await createAccount("Glinda Guest");
  const phone = await addPhone(giver.id);
  const { registry, item } = await createWishlist(owner.id);
  // Saved with other capitals than the account's, as a guest may type it.
  const giftId = await giveGift(item.id, { buyer_email: giver.email.toUpperCase(), message: "Happy birthday!" });

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}?tab=purchases`);
  const dialog = page.getByRole("dialog", { name: "Thank Glinda Guest" });
  await expect(async () => {
    await page.getByRole("button", { name: "Say thanks to Glinda Guest" }).click();
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  // What Glinda wrote, and the email as it's typed.
  await expect(dialog.getByText("“Happy birthday!”").first()).toBeVisible();
  await dialog.getByRole("textbox", { name: /^Message/ }).fill("We use it every day.");
  // The inbox line hidden at the top of the email says it too.
  await expect(dialog.frameLocator("iframe").getByText("We use it every day.").last()).toBeVisible();
  await dialog.getByRole("button", { name: "Send" }).click();
  await expect(dialog).toBeHidden();

  // The button gives way to what was sent.
  await expect(page.getByText("You said thanks")).toBeVisible();
  await expect(page.getByText("We use it every day.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Say thanks/ })).toHaveCount(0);
  expect(await thanksFor(giftId)).toEqual([{ name: "Remi Owner", body: "We use it every day.", author_id: owner.id }]);

  const subject = `Remi Owner says thank you for “${item.title}”`;
  const email = await waitForEmail(giver.email.toUpperCase(), subject);
  expect(email.html).toContain("We use it every day.");
  expect(email.html).toContain("Happy birthday!");
  expect(email.replyTo).toEqual([owner.email]);
  expect(linkCalled(email, "See the list")).toContain(`/r/${registry.slug}`);
  const push = await waitForPush(phone, `❤️ ${subject}`);
  expect(push.body).toBe("We use it every day.");
  expect(push.data).toEqual({ path: "/saved", opens: "/saved?tab=given" });

  const giverPage = await (await browser.newContext()).newPage();
  await signIn(giverPage, giver);
  await giverPage.goto("/dashboard/saved/given");
  const gift = giverPage.getByRole("list", { name: `Gifts on ${registry.title}` }).getByRole("listitem");
  await expect(gift.getByText("Remi Owner said thanks")).toBeVisible();
  await expect(gift.getByText("We use it every day.")).toBeVisible();
  await expect(gift.getByText("“Happy birthday!”")).toBeVisible();
  await giverPage.context().close();

  // Each gift gets one.
  expect((await thankAs(owner, giftId, registry.id)).error).toContain("already said thanks");
  expect(await emailsTo(giver.email.toUpperCase())).toHaveLength(1);
});

test("a heart alone goes out from the item's own window", async ({ page }) => {
  const owner = await createAccount("Remi Owner");
  const giverEmail = uniqueEmail("glinda");
  const { registry, item } = await createWishlist(owner.id);
  await db.from("registry_items").update({ quantity_fulfilled: 1 }).eq("id", item.id);
  const giftId = await giveGift(item.id, { buyer_email: giverEmail });

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  await page.getByRole("heading", { name: item.title }).click();
  const edit = page.getByRole("dialog", { name: "Edit item" });
  await edit.getByRole("button", { name: "Say thanks to Glinda Guest" }).click();
  await page.getByRole("dialog", { name: "Thank Glinda Guest" }).getByRole("button", { name: "Send" }).click();
  // The item's window is still open behind it.
  await expect(edit.getByText("You said thanks")).toBeVisible();
  expect(await thanksFor(giftId)).toEqual([{ name: "Remi Owner", body: null, author_id: owner.id }]);
  await waitForEmail(giverEmail, `Remi Owner says thank you for “${item.title}”`);
});

test("a gift the owner marked can be thanked by email, without the owner's note or a push", async ({ page }) => {
  const owner = await createAccount("Remi Owner");
  const giver = await createAccount("June Grandma");
  const phone = await addPhone(giver.id);
  const { registry, item } = await createWishlist(owner.id);
  await db.from("registry_items").update({ quantity_fulfilled: 1 }).eq("id", item.id);
  const giftId = await giveGift(item.id, {
    buyer_name: "June Grandma",
    buyer_email: giver.email,
    message: "Opened at the party",
    recorded_by: owner.id,
  });

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}?tab=purchases`);
  const dialog = page.getByRole("dialog", { name: "Thank June Grandma" });
  await expect(async () => {
    await page.getByRole("button", { name: "Say thanks to June Grandma" }).click();
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  await dialog.getByRole("textbox", { name: /^Message/ }).fill("We love it.");
  await dialog.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("You said thanks")).toBeVisible();

  const email = await waitForEmail(giver.email, `Remi Owner says thank you for “${item.title}”`);
  expect(email.html).toContain("We love it.");
  // The note is the owner's own, not something June wrote.
  expect(email.html).not.toContain("Opened at the party");
  expect(email.html).toContain("Remi Owner added your gift to");
  expect(await thanksFor(giftId)).toEqual([{ name: "Remi Owner", body: "We love it.", author_id: owner.id }]);
  // The push would open Saved → Given, which doesn't show marked gifts.
  await page.waitForTimeout(1000);
  expect(await pushesTo(phone)).toHaveLength(0);
});

test("a gift the owner hid, a reservation and a Secret Santa's can't be thanked", async ({ page }) => {
  const owner = await createAccount("Remi Owner");
  const stranger = await createAccount("Stan Stranger");
  const giverEmail = uniqueEmail("glinda");
  const { registry, item } = await createWishlist(owner.id);
  const gifts = {
    reserved: await giveGift(item.id, {
      buyer_email: giverEmail,
      status: "reserved",
      reserved_until: new Date(Date.now() + 86_400_000).toISOString(),
    }),
    secret: await giveGift(item.id, { buyer_email: giverEmail, hide_giver: true }),
    // Marked by the owner, but with no email to send it to.
    recorded: await giveGift(item.id, { buyer_email: null, recorded_by: owner.id }),
  };
  for (const id of Object.values(gifts)) {
    expect((await thankAs(owner, id, registry.id)).error).toContain("can't be thanked");
  }
  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}?tab=purchases`);
  await expect(page.getByText("Secret Santa").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^Say thanks/ })).toHaveCount(0);

  // On a list that hides gifts from its owner, the answer is the same as for
  // a gift that isn't there.
  const hidden = await createWishlist(owner.id, { settings: { gift_visibility: "hidden", hide_reservations: true } });
  const hiddenGift = await giveGift(hidden.item.id, { buyer_email: giverEmail });
  const answer = await thankAs(owner, hiddenGift, hidden.registry.id);
  expect(answer.error).toContain("can't be thanked");
  expect(answer.error).toBe((await thankAs(owner, "00000000-0000-4000-8000-000000000000", hidden.registry.id)).error);

  // Nor can someone who doesn't manage the list.
  const open = await giveGift(item.id, { buyer_email: giverEmail });
  expect((await thankAs(stranger, open, registry.id)).error).toContain("can't be thanked");
  expect(await emailsTo(giverEmail)).toHaveLength(0);
});
