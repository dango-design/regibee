// Changing the password on an account, from the Account page, and the reset
// link the phone app asks for (src/lib/account-password.ts).

import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "./test";
import { AUTH_EMAILS, AUTH_NOTIFICATIONS } from "../src/lib/auth-email-templates";
import { createAccount, db, signIn, SITE_URL, uniqueEmail, waitForReact } from "./fixtures";
import { localSupabase } from "./local-supabase";
import { linkIn, waitForEmail } from "./mailbox";

/** A client like the phone app's, which keeps its session to itself. */
function appClient() {
  return createClient(localSupabase().apiUrl, localSupabase().anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function signsIn(email: string, password: string) {
  const { error } = await appClient().auth.signInWithPassword({ email, password });
  return error ? error.code : "signed in";
}

async function changePassword(page: Page, passwords: { current: string; next: string; confirm?: string }) {
  const card = page.locator("#password");
  if (!(await card.getByLabel("Current password").isVisible())) {
    const change = card.getByRole("button", { name: "Change password" });
    await waitForReact(change);
    await change.click();
  }
  await card.getByLabel("Current password").fill(passwords.current);
  await card.getByRole("textbox", { name: "New password", exact: true }).fill(passwords.next);
  await card.getByLabel("Confirm new password").fill(passwords.confirm ?? passwords.next);
  await card.getByRole("button", { name: "Change password" }).click();
}

test("someone changes their password, and only this browser stays signed in", async ({ page }) => {
  const account = await createAccount("Pat Password");
  const phone = appClient();
  await phone.auth.signInWithPassword(account);

  await signIn(page, account);
  await page.goto("/dashboard/account");
  const card = page.locator("#password");

  await changePassword(page, { current: "not-my-password", next: "brand-new-password" });
  await expect(card.getByRole("alert")).toHaveText("That's not your current password.");
  expect(await signsIn(account.email, account.password)).toBe("signed in");

  await changePassword(page, { current: account.password, next: "brand-new-password", confirm: "brand-new-passwort" });
  await expect(card.getByRole("alert")).toHaveText("The new passwords don't match.");

  await changePassword(page, { current: account.password, next: "brand-new-password" });
  await expect(card.getByText("Your password was changed.")).toBeVisible();
  expect(await signsIn(account.email, account.password)).toBe("invalid_credentials");
  expect(await signsIn(account.email, "brand-new-password")).toBe("signed in");

  // This browser keeps its session, and the phone loses its own.
  await page.reload();
  await expect(card.getByRole("button", { name: "Change password" })).toBeVisible();
  expect((await phone.auth.getUser()).data.user).toBeNull();

  await waitForEmail(account.email, AUTH_NOTIFICATIONS.password_changed.subject);
});

test("changing the password ends an email address change that was waiting", async ({ page }) => {
  const account = await createAccount("Wes Waiting");
  const newEmail = uniqueEmail("wes-new");
  await signIn(page, account);
  await page.goto("/dashboard/account");
  const change = page.getByRole("button", { name: "Change email address" });
  await waitForReact(change);
  await change.click();
  await page.getByLabel("New email address").fill(newEmail);
  await page.getByRole("button", { name: "Send link" }).click();
  await expect(page.getByText(`We sent a link to ${newEmail}.`)).toBeVisible();

  await changePassword(page, { current: account.password, next: "brand-new-password" });
  await expect(page.getByText("Your password was changed.")).toBeVisible();
  await expect(page.getByText(`The link we sent to ${newEmail} has ended.`)).toBeVisible();
});

test("a reset link asked for in the phone app opens the reset page and works", async ({ page }) => {
  const account = await createAccount("Mo Mobile");
  // As sendPasswordReset does (mobile/src/lib/auth.tsx).
  const { error } = await appClient().auth.resetPasswordForEmail(account.email, {
    redirectTo: `${SITE_URL}/auth/callback?next=/reset-password`,
  });
  expect(error).toBeNull();

  const reset = await waitForEmail(account.email, AUTH_EMAILS.recovery.subject);
  await page.goto(linkIn(reset, /\/auth\/v1\/verify\?.*type=recovery/));
  // The session in the link leaves the address bar.
  await page.waitForURL(/\/reset-password$/);
  await waitForReact(page.locator("form"));
  await page.getByLabel("New password").fill("brand-new-password");
  await page.getByLabel("Confirm password").fill("brand-new-password");
  await page.getByRole("button", { name: "Update password" }).click();
  await page.waitForURL(/\/dashboard$/);
  expect(await signsIn(account.email, "brand-new-password")).toBe("signed in");
});

test("only the website's server can ask whether an account has a password", async () => {
  const account = await createAccount("Ann Asks");
  const { data } = await db.rpc("account_has_password", { p_user_id: account.id });
  expect(data).toBe(true);

  const signedIn = appClient();
  await signedIn.auth.signInWithPassword(account);
  const { error } = await signedIn.rpc("account_has_password", { p_user_id: account.id });
  expect(error?.code).toBe("42501");
});

test("Supabase itself refuses a change without the current password", async () => {
  // As someone who has the account's session, but not its password, would try.
  const account = await createAccount("Dee Direct");
  const client = appClient();
  await client.auth.signInWithPassword(account);
  const { error } = await client.auth.updateUser({ password: "brand-new-password" });
  expect(error?.code).toBe("current_password_required");
  expect(await signsIn(account.email, account.password)).toBe("signed in");
});
