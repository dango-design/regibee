// Reporting a profile, a comment, an invitation or a list (see "Reports" in
// .claude/rules/reports.md). Each report is saved in content_reports and
// emailed to the support team, signed in or out, and the person reported
// is never told.

import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "./test";
import { createAccount, createWishlist, db, signIn, uniqueId } from "./fixtures";
import { emailsTo, linkCalled, type ReceivedEmail } from "./mailbox";
import { profilePath } from "../src/lib/profile-link";
import { DAILY_REPORTS_PER_ACCOUNT, REPORTS_EMAIL } from "../src/lib/reports";

/** The email to the support team that mentions this text, once it arrives. */
async function reportEmailAbout(text: string): Promise<ReceivedEmail> {
  let found: ReceivedEmail | undefined;
  await expect
    .poll(
      async () => {
        found = (await emailsTo(REPORTS_EMAIL)).find((email) => email.html.includes(text));
        return Boolean(found);
      },
      { timeout: 20_000 },
    )
    .toBe(true);
  return found!;
}

async function reportsAbout(column: "registry_id" | "event_id" | "reported_user_id", id: string) {
  const { data, error } = await db.from("content_reports").select("*").eq(column, id);
  if (error) throw error;
  return data;
}

/** Picks a reason, writes a note and sends the form that's open. */
async function fillAndSend(page: Page, reason: string, note: string) {
  const form = page.getByRole("dialog");
  await form.getByRole("radio", { name: reason }).check();
  await form.getByRole("textbox", { name: "Note (optional)" }).fill(note);
  await form.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Report sent")).toBeVisible();
}

test("someone signed out reports a list from its footer, and the team gets an email", async ({ page }) => {
  const owner = await createAccount("Olive Owner");
  const { registry } = await createWishlist(owner.id);

  await page.goto(`/r/${registry.slug}`);
  const footer = page.getByRole("contentinfo");
  // Before the page's scripts load the button does nothing, so try until the form opens.
  await expect(async () => {
    await footer.getByRole("button", { name: "Report" }).click();
    await expect(page.getByRole("dialog", { name: "Report list" })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(page.getByText("The list's owners won't be told.")).toBeVisible();
  await fillAndSend(page, "Scam", `Looks like a scam ${registry.id}`);

  const [report] = await reportsAbout("registry_id", registry.id);
  expect(report).toMatchObject({
    kind: "list",
    reason: "scam",
    reporter_id: null,
    reported_user_id: owner.id,
    copy: { title: registry.title, name: "Olive Owner" },
  });

  const email = await reportEmailAbout(registry.id);
  expect(email.subject).toBe("New report: a list, scam");
  expect(email.html).toContain(registry.title);
  // Nobody to reply to.
  expect(email.replyTo).toEqual([]);
  expect(linkCalled(email, "See the report")).toMatch(/\/support\/reports$/);
  // The owner hears nothing.
  expect(await emailsTo(owner.email)).toEqual([]);
});

test("the list's owner has no Report on their own list", async ({ page }) => {
  const owner = await createAccount("Olive Owner");
  const { registry } = await createWishlist(owner.id);
  await signIn(page, owner);
  await page.goto(`/r/${registry.slug}`);
  await expect(page.getByRole("contentinfo").getByRole("link", { name: "Privacy" })).toBeVisible();
  await expect(page.getByRole("contentinfo").getByRole("button", { name: "Report" })).toHaveCount(0);
});

test("a signed-in visitor reports a profile from its menu, then blocks them", async ({ page }) => {
  const person = await createAccount("Dana Whitfield");
  const visitor = await createAccount("Vic Visitor");
  const { data: profile } = await db.from("profiles").select("public_id, full_name").eq("id", person.id).single();

  await signIn(page, visitor);
  await page.goto(profilePath(profile!));
  await expect(async () => {
    await page.getByRole("button", { name: "More actions for Dana Whitfield" }).click();
    await page.getByRole("menuitem", { name: "Report" }).click({ timeout: 1000 });
  }).toPass();
  await expect(page.getByRole("dialog", { name: "Report Dana Whitfield" })).toBeVisible();
  await expect(page.getByText("Dana won't be told.")).toBeVisible();
  const note = `Pretending to be someone ${uniqueId()}`;
  await fillAndSend(page, "Something else", note);

  const [report] = await reportsAbout("reported_user_id", person.id);
  expect(report).toMatchObject({ kind: "profile", reason: "other", note, reporter_id: visitor.id, address_hash: null });
  const email = await reportEmailAbout(note);
  expect(email.subject).toBe("New report: a profile, something else");
  expect(email.replyTo).toEqual([visitor.email]);

  // The thank-you offers to block them.
  await page.getByRole("button", { name: "Block Dana" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect
    .poll(async () => (await db.from("user_blocks").select("blocker_id").eq("blocker_id", visitor.id).eq("blocked_id", person.id)).data?.length)
    .toBe(1);
  expect(await emailsTo(person.email)).toEqual([]);
});

test("a guest reports another guest's comment on the invitation", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const id = uniqueId();
  const { data: event } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-report-${id}`, title: `Party ${id}`, event_type: "gathering", allow_comments: true })
    .select("id, slug, title")
    .single()
    .throwOnError();
  const token = randomUUID().replace(/-/g, "");
  const { data: guests } = await db
    .from("event_guests")
    .insert([
      { event_id: event!.id, name: "Gail Guest", token, rsvp_status: "yes" },
      { event_id: event!.id, name: "Theo Marsh", token: randomUUID().replace(/-/g, ""), rsvp_status: "yes" },
    ])
    .select("id, name")
    .throwOnError();
  const theo = guests!.find((g) => g.name === "Theo Marsh")!;
  const body = `A comment someone shouldn't have posted ${id}`;
  await db.from("event_comments").insert({ event_id: event!.id, guest_id: theo.id, name: "Theo Marsh", body }).throwOnError();

  await page.goto(`/e/${event!.slug}?g=${token}`);
  const comments = page.getByRole("region", { name: "Comments" });
  await expect(comments.getByText(body)).toBeVisible();
  // The "…" shows when the pointer is on the comment. Playwright points at it before clicking.
  await expect(async () => {
    await comments.getByRole("button", { name: "More actions for the comment from Theo Marsh" }).click();
    await page.getByRole("menuitem", { name: "Report comment" }).click({ timeout: 1000 });
  }).toPass();
  await expect(page.getByText("Theo won't be told.")).toBeVisible();
  await fillAndSend(page, "Harassment or hate", "This keeps happening.");

  const [report] = await reportsAbout("event_id", event!.id);
  expect(report).toMatchObject({
    kind: "comment",
    reason: "harassment",
    reporter_id: null,
    reported_user_id: null,
    copy: { text: body, name: "Theo Marsh", title: event!.title },
  });
  expect(report.comment_id).toBeTruthy();
  // The email escapes the apostrophe, so look for the part of the words without one.
  const email = await reportEmailAbout(`posted ${id}`);
  expect(email.subject).toBe("New report: a comment, harassment or hate");
  expect(email.html).toContain(event!.title);

  // The plain invitation link shows no comments, so a comment can't be reported from it.
  await page.goto(`/e/${event!.slug}`);
  await expect(page.getByRole("region", { name: "Comments" })).toHaveCount(0);
});

test("an account that sent many reports today is asked to email instead", async ({ page }) => {
  const owner = await createAccount("Olive Owner");
  const visitor = await createAccount("Vic Visitor");
  const { registry } = await createWishlist(owner.id);
  await db
    .from("content_reports")
    .insert(Array.from({ length: DAILY_REPORTS_PER_ACCOUNT }, () => ({ kind: "list", reason: "other", reporter_id: visitor.id })))
    .throwOnError();

  await signIn(page, visitor);
  await page.goto(`/r/${registry.slug}`);
  await expect(async () => {
    await page.getByRole("contentinfo").getByRole("button", { name: "Report" }).click();
    await expect(page.getByRole("dialog", { name: "Report list" })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.getByRole("radio", { name: "Scam" }).check();
  await page.getByRole("button", { name: "Send report" }).click();
  // Next.js has an empty alert of its own on every page, so look in the form.
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(`Email ${REPORTS_EMAIL} instead.`);
  expect(await reportsAbout("registry_id", registry.id)).toEqual([]);
});

test("the support team reads reports at /support/reports", async ({ page }) => {
  const owner = await createAccount("Olive Owner");
  const support = await createAccount("Sam Support");
  await db.from("support_emails").insert({ email: support.email.toLowerCase() }).throwOnError();
  const { registry } = await createWishlist(owner.id);
  const note = `Reported for the support page ${uniqueId()}`;
  await db
    .from("content_reports")
    .insert({ kind: "list", reason: "scam", note, registry_id: registry.id, reported_user_id: owner.id, copy: { title: registry.title, name: "Olive Owner" } })
    .throwOnError();

  await signIn(page, support);
  await page.goto("/support/reports");
  await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();
  await expect(page.getByText(note, { exact: false })).toBeVisible();
  await page.getByRole("link", { name: registry.title }).click();
  await expect(page).toHaveURL(new RegExp(`/support/lists/${registry.id}$`));
});
