// The support team's two actions (see "Support actions" in
// .claude/rules/support-view.md): marking a report handled, and suspending an
// account. Each is recorded in support_actions. A suspended account can't sign
// in, and its profile, lists and invitations stop showing to anyone else.

import { expect, test, type Browser } from "./test";
import { createAccount, createWishlist, db, signIn, uniqueId } from "./fixtures";
import { profilePath } from "../src/lib/profile-link";
import { SUSPENDED_SIGN_IN } from "../src/lib/suspensions";

/** An account on the support team, signed in on a page of its own. */
async function supportPage(browser: Browser) {
  const support = await createAccount("Sid Support");
  const { error } = await db.from("support_emails").insert({ email: support.email.toLowerCase() });
  if (error) throw error;
  const page = await (await browser.newContext()).newPage();
  await signIn(page, support);
  return { support, page };
}

async function supportActions(supportUserId: string) {
  const { data, error } = await db
    .from("support_actions")
    .select("what, account_id, report_id, note")
    .eq("support_user_id", supportUserId)
    .order("id");
  if (error) throw error;
  return data;
}

test("the support team marks a report handled, filters open from handled, and reopens it", async ({ browser }) => {
  const owner = await createAccount("Olive Owner");
  const { registry } = await createWishlist(owner.id);
  const id = uniqueId();
  const titles = { first: `Scam list ${id}`, second: `Other list ${id}` };
  const { data: reports, error } = await db
    .from("content_reports")
    .insert([
      { kind: "list", reason: "scam", reported_user_id: owner.id, registry_id: registry.id, copy: { title: titles.first } },
      { kind: "list", reason: "other", reported_user_id: owner.id, registry_id: registry.id, copy: { title: titles.second } },
    ])
    .select("id, copy");
  if (error) throw error;
  const first = reports.find((r) => (r.copy as { title: string }).title === titles.first)!;

  const { support, page } = await supportPage(browser);
  await page.goto("/support");
  await page.getByRole("link", { name: /^Reports/ }).click();
  await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();
  const row = (title: string) => page.getByRole("listitem").filter({ hasText: title });
  await expect(row(titles.first)).toBeVisible();
  await expect(row(titles.second)).toBeVisible();

  // Mark the first handled, with a note.
  await row(titles.first).getByRole("button", { name: "Mark handled" }).click();
  const dialog = page.getByRole("dialog", { name: "Mark this report handled?" });
  await dialog.getByRole("textbox", { name: "Note (optional)" }).fill("Asked them to take it down.");
  await dialog.getByRole("button", { name: "Mark handled" }).click();
  await expect(dialog).toBeHidden();

  // The open reports no longer have it; the handled ones do, with the note.
  await expect(row(titles.first)).toHaveCount(0);
  await expect(row(titles.second)).toBeVisible();
  await page.getByRole("link", { name: "Handled" }).click();
  await expect(page).toHaveURL(/show=handled/);
  await expect(row(titles.first)).toContainText("Asked them to take it down.");
  await expect(row(titles.first)).toContainText("Handled by Sid Support");
  await expect(row(titles.second)).toHaveCount(0);
  await page.getByRole("link", { name: "All" }).click();
  await expect(row(titles.first)).toBeVisible();
  await expect(row(titles.second)).toBeVisible();

  const { data: saved } = await db.from("content_reports").select("handled_at, handled_by, handled_note").eq("id", first.id).single();
  expect(saved).toMatchObject({ handled_by: support.id, handled_note: "Asked them to take it down." });
  expect(saved!.handled_at).toBeTruthy();

  // Reopening puts it back with the open ones.
  await page.getByRole("link", { name: "Handled" }).click();
  await row(titles.first).getByRole("button", { name: "Reopen" }).click();
  await page.getByRole("dialog", { name: "Reopen this report?" }).getByRole("button", { name: "Reopen" }).click();
  await expect(row(titles.first)).toHaveCount(0);
  await page.getByRole("link", { name: "Open" }).click();
  await expect(row(titles.first)).toBeVisible();

  expect(await supportActions(support.id)).toEqual([
    { what: "report_handled", account_id: owner.id, report_id: first.id, note: "Asked them to take it down." },
    { what: "report_reopened", account_id: owner.id, report_id: first.id, note: null },
  ]);
});

test("a suspended account can't sign in, and its profile, list and invitation are hidden until it's lifted", async ({ browser }) => {
  test.slow();
  const target = await createAccount("Tess Target");
  const { registry } = await createWishlist(target.id);
  const { error: listedError } = await db
    .from("registries")
    .update({ listed_on_profile: true, profile_audience: "everyone" })
    .eq("id", registry.id);
  if (listedError) throw listedError;
  const { data: event, error: eventError } = await db
    .from("events")
    .insert({ owner_id: target.id, slug: `e2e-suspend-${uniqueId()}`, event_type: "birthday", title: `Tess's Party ${uniqueId()}` })
    .select("id, slug")
    .single();
  if (eventError) throw eventError;
  const { data: profile } = await db.from("profiles").select("public_id, full_name").eq("id", target.id).single();
  const profileLink = profilePath(profile!);

  // Someone who follows Tess sees her on their Friends tab.
  const friend = await createAccount("Fern Friend");
  const { error: followError } = await db
    .from("follows")
    .insert({ follower_id: friend.id, followee_id: target.id, status: "approved", approved_at: new Date().toISOString() });
  if (followError) throw followError;
  const friendPage = await (await browser.newContext()).newPage();
  await signIn(friendPage, friend);
  await friendPage.goto("/dashboard/following?show=lists");
  await expect(friendPage.getByText(registry.title)).toBeVisible();

  // Tess is signed in somewhere before she's suspended.
  const targetPage = await (await browser.newContext()).newPage();
  await signIn(targetPage, target);

  // A visitor can open all three now.
  const visitor = await (await browser.newContext()).newPage();
  expect((await visitor.goto(profileLink))?.status()).toBe(200);
  expect((await visitor.goto(`/r/${registry.slug}`))?.status()).toBe(200);
  expect((await visitor.goto(`/e/${event.slug}`))?.status()).toBe(200);

  // The support team suspends her, with a reason.
  const { support, page } = await supportPage(browser);
  await page.goto(`/support/users/${target.id}`);
  await page.getByRole("button", { name: "Suspend account" }).click();
  const dialog = page.getByRole("dialog", { name: "Suspend this account?" });
  // A reason is required.
  await dialog.getByRole("button", { name: "Suspend" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Write a reason.");
  await dialog.getByRole("textbox", { name: "Reason" }).fill("Scam list asking guests for money.");
  await dialog.getByRole("button", { name: "Suspend" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Scam list asking guests for money.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Lift suspension" })).toBeVisible();

  const { data: banned } = await db.auth.admin.getUserById(target.id);
  expect(Date.parse(banned.user!.banned_until!)).toBeGreaterThan(Date.now());

  // Her profile, list and invitation are not found for everyone else.
  expect((await visitor.goto(profileLink))?.status()).toBe(404);
  expect((await visitor.goto(`/r/${registry.slug}`))?.status()).toBe(404);
  expect((await visitor.goto(`/e/${event.slug}`))?.status()).toBe(404);
  await friendPage.goto("/dashboard/following?show=lists");
  await expect(friendPage.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(friendPage.getByText(registry.title)).toHaveCount(0);

  // Her open session is treated as signed out, and signing in again says why it fails.
  await targetPage.goto("/dashboard/account");
  await expect(targetPage).toHaveURL(/\/login/);
  const fresh = await (await browser.newContext()).newPage();
  await fresh.goto("/login");
  await fresh.getByLabel("Email").fill(target.email);
  await fresh.getByLabel("Password").fill(target.password);
  await fresh.getByRole("button", { name: "Sign in" }).click();
  await expect(fresh.getByText(SUSPENDED_SIGN_IN)).toBeVisible();

  // Lifting it brings everything back.
  await page.getByRole("button", { name: "Lift suspension" }).click();
  await page.getByRole("dialog", { name: "Lift this suspension?" }).getByRole("button", { name: "Lift suspension" }).click();
  await expect(page.getByRole("button", { name: "Suspend account" })).toBeVisible();
  expect((await visitor.goto(profileLink))?.status()).toBe(200);
  expect((await visitor.goto(`/r/${registry.slug}`))?.status()).toBe(200);
  expect((await visitor.goto(`/e/${event.slug}`))?.status()).toBe(200);
  await signIn(fresh, target);

  expect(await supportActions(support.id)).toEqual([
    { what: "suspend", account_id: target.id, report_id: null, note: "Scam list asking guests for money." },
    { what: "unsuspend", account_id: target.id, report_id: null, note: null },
  ]);
  const { count } = await db.from("account_suspensions").select("user_id", { count: "exact", head: true }).eq("user_id", target.id);
  expect(count).toBe(0);
});
