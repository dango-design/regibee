// Changing the email address on an account, from the Account page. Supabase
// emails a link to the new address, and the address changes when it's opened
// (src/lib/account-email.ts). Like the sign-up emails, these come from local
// Supabase itself and land in Mailpit.

import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { AUTH_EMAILS, AUTH_NOTIFICATIONS } from "../src/lib/auth-email-templates";
import { createAccount, db, signIn, uniqueEmail, uniqueId, waitForReact } from "./fixtures";
import { linkIn, waitForEmail } from "./mailbox";

async function askForChange(page: Page, address: string) {
  const change = page.getByRole("button", { name: "Change email address" });
  if (await change.isVisible()) {
    await waitForReact(change);
    await change.click();
  }
  await page.getByLabel("New email address").fill(address);
  await page.getByRole("button", { name: "Send link" }).click();
}

async function accountEmailOf(userId: string) {
  const { data, error } = await db.auth.admin.getUserById(userId);
  if (error) throw error;
  return data.user.email;
}

test("someone changes their email address, signs in with it, and sees an invitation sent to it", async ({ page, browser }) => {
  const host = await createAccount("Hal Host");
  const account = await createAccount("Edie Email");
  const newEmail = uniqueEmail("edie-new");
  const id = uniqueId();

  // A co-host invitation emailed to the new address, before the account has it.
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-event-${id}`, title: `Game Night ${id}`, event_type: "gathering" })
    .select("id, title")
    .single();
  if (error) throw error;
  const { error: inviteError } = await db.from("event_host_invites").insert({
    event_id: event.id,
    invited_by: host.id,
    email: newEmail,
    token: randomUUID().replace(/-/g, ""),
  });
  if (inviteError) throw inviteError;
  // And a guest row made from a follow, which keeps a copy of the account's address.
  const { data: other, error: otherError } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-event-${uniqueId()}`, title: `Picnic ${id}`, event_type: "gathering" })
    .select("id")
    .single();
  if (otherError) throw otherError;
  const { data: guest, error: guestError } = await db
    .from("event_guests")
    .insert({
      event_id: other.id,
      token: randomUUID().replace(/-/g, ""),
      name: "Edie",
      email: account.email.toLowerCase(),
      profile_id: account.id,
    })
    .select("id")
    .single();
  if (guestError) throw guestError;

  await signIn(page, account);
  await page.goto("/dashboard/events");
  await expect(page.getByRole("region", { name: "Co-host invitations" })).toHaveCount(0);

  await page.goto("/dashboard/account");
  await askForChange(page, newEmail);
  await expect(page.getByText(`We sent a link to ${newEmail}. Your email address changes when you open it.`)).toBeVisible();
  // Nothing changes until the link is opened.
  expect(await accountEmailOf(account.id)).toBe(account.email);
  // The Account page still says it's waiting after a reload.
  await page.reload();
  await expect(page.getByText(`We sent a link to ${newEmail}.`)).toBeVisible();

  const confirm = await waitForEmail(newEmail, AUTH_EMAILS.email_change.subject);
  expect(confirm.html).toContain(">Change email address</a>");
  expect(confirm.html).toContain(account.email);
  expect(confirm.html).toContain(newEmail);
  await page.goto(linkIn(confirm, /\/auth\/v1\/verify\?.*type=email_change/));
  await page.waitForURL(/\/email-changed\?here=1$/);
  await expect(page.getByText("Your email address was changed")).toBeVisible();
  await expect(page.getByText(newEmail)).toBeVisible();
  expect(await accountEmailOf(account.id)).toBe(newEmail);

  // The old address hears about it.
  const notice = await waitForEmail(account.email, AUTH_NOTIFICATIONS.email_changed.subject);
  expect(notice.html).toContain(newEmail);

  // The Account page shows the new address, with nothing waiting.
  await page.getByRole("link", { name: "Go to your account" }).click();
  await page.waitForURL(/\/dashboard\/account/);
  await expect(page.getByRole("button", { name: "Change email address" })).toBeVisible();
  await expect(page.locator("#email")).toContainText(newEmail);

  // The invitation sent to the new address now shows.
  await page.goto("/dashboard/events");
  await expect(page.getByRole("region", { name: "Co-host invitations" })).toContainText(
    `Hal Host asked you to co-host ${event.title}`,
  );

  // The guest row's copy of the address moved too, so its emails follow.
  const { data: moved } = await db.from("event_guests").select("email").eq("id", guest.id).single();
  expect(moved?.email).toBe(newEmail);

  // Only the new address signs in, in a browser that was never signed in.
  const fresh = await browser.newContext();
  const freshPage = await fresh.newPage();
  for (const [email, works] of [
    [account.email, false],
    [newEmail, true],
  ] as const) {
    await freshPage.goto("/login");
    await waitForReact(freshPage.locator("form"));
    await freshPage.getByLabel("Email").fill(email);
    await freshPage.getByLabel("Password").fill(account.password);
    await freshPage.getByRole("button", { name: "Sign in" }).click();
    if (works) {
      await freshPage.waitForURL(/\/dashboard$/);
    } else {
      await expect(freshPage.getByText("That email and password don't match.")).toBeVisible();
    }
  }
  await fresh.close();
});

test("another account's address is refused, and a cancelled change's link stops working", async ({ page, browser }) => {
  const account = await createAccount("Cal Cancel");
  const taken = await createAccount("Tia Taken");
  const newEmail = uniqueEmail("cal-new");

  await signIn(page, account);
  await page.goto("/dashboard/account");
  await askForChange(page, taken.email);
  await expect(page.getByRole("alert").filter({ hasText: "That address can't be used for this account." })).toBeVisible();

  await askForChange(page, newEmail);
  await expect(page.getByText(`We sent a link to ${newEmail}.`)).toBeVisible();
  const confirm = await waitForEmail(newEmail, AUTH_EMAILS.email_change.subject);

  await page.getByRole("button", { name: "Cancel change" }).click();
  await expect(page.getByRole("button", { name: "Change email address" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Change email address" })).toBeVisible();
  await expect(page.getByText(newEmail)).toHaveCount(0);

  // Opened in a browser that isn't signed in, the link says it didn't work
  // and changes nothing.
  const fresh = await browser.newContext();
  const freshPage = await fresh.newPage();
  await freshPage.goto(linkIn(confirm, /\/auth\/v1\/verify\?.*type=email_change/));
  await freshPage.waitForURL(/\/email-changed\?failed=1$/);
  await expect(freshPage.getByText("That link didn't work")).toBeVisible();
  await expect(freshPage.getByRole("link", { name: "Sign in" })).toBeVisible();
  await fresh.close();
  expect(await accountEmailOf(account.id)).toBe(account.email);
});
