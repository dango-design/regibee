// A guest asks for the address of a list that has none. The owner gets an
// email, sends it from /address-request/<id>, and it goes to the guest's email
// and nowhere else (see "Asking for an address" in CLAUDE.md).

import { expect, test, type Page } from "./test";
import { createAccount, createWishlist, db, signIn, SITE_URL, uniqueEmail, waitForReact } from "./fixtures";
import { emailsTo, linkIn, waitForEmail } from "./mailbox";

const ADDRESS = "Maya Ortiz\n9 Elm Street\nReno, NV 89501";

async function ask(page: Page, opts: { slug: string; name: string; email: string }) {
  await page.goto(`/r/${opts.slug}`);
  const giftThis = page.getByRole("button", { name: "Gift this" });
  await waitForReact(giftThis);
  await giftThis.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Ask Maya for their address" }).click();
  await dialog.getByLabel("Your Name").fill(opts.name);
  await dialog.getByLabel("Your Email").fill(opts.email);
  await expect(dialog.getByText("By sending this, you agree to our terms of use.")).toBeVisible();
  await dialog.getByRole("button", { name: "Ask for address" }).click();
  await expect(dialog.getByRole("heading", { name: "We asked Maya" })).toBeVisible();
  return dialog;
}

test("a guest asks for an address, and the owner sends it and saves it for next time", async ({ page, browser }) => {
  const owner = await createAccount("Maya Ortiz");
  const { registry, item } = await createWishlist(owner.id, { settings: { shipping_address: null } });
  const guest = uniqueEmail("alex");

  const dialog = await ask(page, { slug: registry.slug, name: "Alex Kim", email: guest });
  await dialog.getByRole("button", { name: "Back to the gift" }).click();
  await expect(dialog.getByText(`If they send it, it goes to ${guest}.`)).toBeVisible();

  // The owner may hide gifts from themselves, so the email doesn't name this one.
  const request = await waitForEmail(owner.email, "Alex Kim asked for your address");
  expect(request.html).toContain(guest);
  expect(request.html).not.toContain(item.title);
  const answerUrl = linkIn(request, /\/address-request\/[0-9a-f-]+$/);

  // The link alone doesn't say who asked.
  await page.goto(answerUrl);
  await expect(page.getByRole("heading", { name: "Someone asked for your address" })).toBeVisible();
  await expect(page.getByText("Alex Kim")).toHaveCount(0);

  const context = await browser.newContext();
  try {
    const ownerPage = await context.newPage();
    await signIn(ownerPage, owner);
    await ownerPage.goto("/dashboard");
    await ownerPage.getByRole("link", { name: /Alex Kim asked for your address/ }).click();
    await expect(ownerPage.getByRole("heading", { name: "Alex Kim asked where to send you a gift" })).toBeVisible();
    const name = ownerPage.getByRole("textbox", { name: "Name" });
    await waitForReact(name);
    await name.fill("Maya Ortiz");
    await ownerPage.getByRole("combobox", { name: "Street address" }).fill("9 Elm Street");
    await ownerPage.getByRole("textbox", { name: "City" }).fill("Reno");
    await ownerPage.getByRole("textbox", { name: "State" }).fill("NV");
    await ownerPage.getByRole("textbox", { name: "ZIP code" }).fill("89501");
    await ownerPage.getByRole("button", { name: "Send address" }).click();
    await expect(ownerPage.getByRole("heading", { name: "Address sent" })).toBeVisible();

    const sent = await waitForEmail(guest, "Maya sent you their address");
    expect(sent.html).toContain("9 Elm Street");
    expect(sent.links).toContain(`${SITE_URL}/r/${registry.slug}`);

    // Saved, so the next request is filled in. It isn't on the list's page.
    await ask(page, { slug: registry.slug, name: "Bo Lee", email: uniqueEmail("bo") });
    expect(await page.content()).not.toContain("9 Elm Street");
    const next = await waitForEmail(owner.email, "Bo Lee asked for your address");
    await ownerPage.goto(linkIn(next, /\/address-request\/[0-9a-f-]+$/));
    await expect(ownerPage.getByRole("textbox", { name: "Name" })).toHaveValue("Maya Ortiz");
    await expect(ownerPage.getByRole("combobox", { name: "Street address" })).toHaveValue("9 Elm Street");
    await expect(ownerPage.getByRole("textbox", { name: "City" })).toHaveValue("Reno");
    await expect(ownerPage.getByRole("textbox", { name: "ZIP code" })).toHaveValue("89501");
    const { data: profile } = await db.from("profiles").select("shipping_address").eq("id", owner.id).single();
    expect(profile?.shipping_address).toBe(ADDRESS);
  } finally {
    await context.close();
  }
});

test("a guest who was turned down isn't told, and can't ask again", async ({ page, browser }) => {
  const owner = await createAccount("Maya Ortiz");
  const { registry } = await createWishlist(owner.id, { settings: { shipping_address: null } });
  const guest = uniqueEmail("sam");
  await ask(page, { slug: registry.slug, name: "Sam Stranger", email: guest });
  const request = await waitForEmail(owner.email, "Sam Stranger asked for your address");

  const context = await browser.newContext();
  try {
    const ownerPage = await context.newPage();
    await signIn(ownerPage, owner);
    await ownerPage.goto(linkIn(request, /\/address-request\/[0-9a-f-]+$/));
    const decline = ownerPage.getByRole("button", { name: "Don't send" });
    await waitForReact(decline);
    await decline.click();
    await expect(ownerPage.getByRole("heading", { name: "Address not sent" })).toBeVisible();
  } finally {
    await context.close();
  }

  // Long enough ago that an unanswered request would email the owner again.
  await db
    .from("address_requests")
    .update({ asked_at: "2026-01-01T00:00:00Z" })
    .eq("registry_id", registry.id);
  await ask(page, { slug: registry.slug, name: "Sam Stranger", email: guest });
  await page.waitForTimeout(3000);
  expect(await emailsTo(owner.email)).toHaveLength(1);
  expect(await emailsTo(guest)).toHaveLength(0);
});

test("a guest can still ask when the list is renamed while they have it open", async ({ page }) => {
  const owner = await createAccount("Maya Ortiz");
  const { registry } = await createWishlist(owner.id, { settings: { shipping_address: null } });
  await page.goto(`/r/${registry.slug}`);
  const giftThis = page.getByRole("button", { name: "Gift this" });
  await waitForReact(giftThis);

  // The rename keeps the code at the end of the link (src/lib/link-names.ts).
  const code = (registry.slug as string).split("-").pop();
  const { error } = await db.from("registries").update({ slug: `renamed-list-${code}` }).eq("id", registry.id);
  if (error) throw error;

  await giftThis.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Ask Maya for their address" }).click();
  await dialog.getByLabel("Your Name").fill("Alex Kim");
  await dialog.getByLabel("Your Email").fill(uniqueEmail("alex"));
  await dialog.getByRole("button", { name: "Ask for address" }).click();
  await expect(dialog.getByRole("heading", { name: "We asked Maya" })).toBeVisible();
  await waitForEmail(owner.email, "Alex Kim asked for your address");
});

test("another account can't see or answer a request", async ({ page }) => {
  const owner = await createAccount("Maya Ortiz");
  const { registry } = await createWishlist(owner.id, { settings: { shipping_address: null } });
  await ask(page, { slug: registry.slug, name: "Alex Kim", email: uniqueEmail("alex") });
  const request = await waitForEmail(owner.email, "Alex Kim asked for your address");

  const other = await createAccount("Nosy Neighbor");
  await signIn(page, other);
  await page.goto(linkIn(request, /\/address-request\/[0-9a-f-]+$/));
  await expect(page.getByRole("heading", { name: "This request isn't here" })).toBeVisible();
  await expect(page.getByText("Alex Kim")).toHaveCount(0);
});
