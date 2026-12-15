// Sends (src/lib/event-sends.ts): a host picks guests on the guest list and
// emails them a save the date, then an invitation with its own wording,
// marks a guest as invited in person, and schedules a send that the hourly
// job delivers. The Messages tab lists each one.

import { randomUUID } from "node:crypto";
import type { Locator } from "@playwright/test";
import { expect, test, type Page } from "./test";
import { CRON_SECRET, chooseOption, createAccount, createWishlist, db, openComposer, sendFromComposer, signIn, uniqueEmail, uniqueId, waitForReact } from "./fixtures";
import { emailsTo, waitForEmail } from "./mailbox";
import { DAILY_TEST_EMAILS, NO_TESTS_LEFT } from "../src/lib/account-levels";

async function createShower(hostId: string, names: string[]) {
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({
      owner_id: hostId,
      slug: `e2e-sends-${id}`,
      title: `Baby shower for Priya ${id}`,
      event_type: "baby_shower",
      event_date: "2027-03-14",
      rsvp_by: "2027-03-01",
    })
    .select("id, slug, title")
    .single();
  if (error) throw error;
  if (names.length === 0) return { event, guests: [] };
  const { data: guests, error: guestError } = await db
    .from("event_guests")
    .insert(
      names.map((name) => ({
        event_id: event.id,
        name,
        email: uniqueEmail(name.split(" ")[0].toLowerCase()),
        token: randomUUID().replace(/-/g, ""),
      })),
    )
    .select("id, name, email, token");
  if (guestError) throw guestError;
  return { event, guests: guests as { id: string; name: string; email: string; token: string }[] };
}

/** Picks guests on the list with Select, by name. */
async function pick(page: Page, names: string[]) {
  await expect(async () => {
    await page.getByRole("button", { name: "Select", exact: true }).click();
    await expect(page.getByRole("region", { name: "Selected guests" })).toBeVisible({ timeout: 1000 });
  }).toPass();
  for (const name of names) {
    // React Aria's box sits under its label, so the click goes to the label.
    await page.getByRole("checkbox", { name: `Select ${name}` }).locator("xpath=ancestor::label[1]").click();
  }
}

test("a host sends a save the date to some guests, then the invitation", async ({ page, browser }) => {
  // Two sends, their emails, and a guest's visit after each. On a slow GitHub
  // machine this takes close to the usual 60 seconds.
  test.setTimeout(90_000);
  const host = await createAccount("Anna Host");
  const { event, guests } = await createShower(host.id, ["Glinda Upland", "Nessa Thropp", "Boq Woodsman"]);
  const [glinda, nessa, boq] = guests;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);

  // A save the date to two of the three, with the host's own subject.
  await pick(page, [glinda.name, nessa.name]);
  const composer = await openComposer(page, "Email 2");
  await composer.getByRole("radio", { name: "Save the date" }).click();
  await composer.getByRole("textbox", { name: "Subject" }).fill("Save March 14 for Priya!");
  await expect(composer.getByText(`"Please reply by`)).toHaveCount(0);
  await composer.getByRole("button", { name: "Send save the date to 2 guests" }).click();
  await expect(composer).toBeHidden();

  const saveTheDate = await waitForEmail(glinda.email, "Save March 14 for Priya!");
  expect(saveTheDate.html).toContain("Hi Glinda,");
  expect(saveTheDate.html).toContain("See the details");
  expect(saveTheDate.html).not.toContain("Please reply by");
  // The design leads the email, as a picture the site draws.
  const card = saveTheDate.html.match(/<img src="([^"]+\/api\/event-card\/[^"]+)"/)?.[1];
  expect(card).toContain(`/api/event-card/${event.id}.png?v=`);
  const picture = await page.request.get(new URL(card!).pathname + new URL(card!).search);
  expect(picture.headers()["content-type"]).toBe("image/png");
  await waitForEmail(nessa.email, "Save March 14 for Priya!");
  expect(await emailsTo(boq.email)).toHaveLength(0);

  const { data: rows } = await db.from("event_guests").select("id, invited_at, save_the_date_at").eq("event_id", event.id);
  const glindaRow = rows!.find((r) => r.id === glinda.id)!;
  expect(glindaRow.save_the_date_at).toBeTruthy();
  expect(glindaRow.invited_at).toBeNull();

  // Glinda's own link says the invitation is coming, and asks for no RSVP yet.
  const guestPage = await browser.newPage();
  await guestPage.goto(`/e/${event.slug}?g=${glinda.token}`);
  await expect(guestPage.getByText("The invitation, with the RSVP, is on its way.")).toBeVisible();
  await expect(guestPage.getByRole("button", { name: "Going" })).toHaveCount(0);

  // The guest list says who got what.
  await page.reload();
  await expect(page.getByRole("table").getByText("Save the date", { exact: true })).toHaveCount(2);

  // Boq is invited in person, so the invitation skips him.
  await page.getByRole("button", { name: `See ${boq.name}` }).click();
  const guestDialog = page.getByRole("dialog");
  await guestDialog.getByRole("button", { name: "Edit", exact: true }).click();
  await chooseOption(guestDialog, "Invited", "In person");
  await guestDialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("table").getByText("In person", { exact: true })).toBeVisible();
  await guestDialog.getByRole("button", { name: "Close" }).first().click();

  // The invitation to everyone, without the reply-by line.
  await pick(page, [glinda.name, nessa.name, boq.name]);
  const invite = await openComposer(page, "Email 3");
  await expect(invite.getByText("1 is invited in person or by mail.")).toBeVisible();
  await invite.getByRole("checkbox", { name: /Please reply by/ }).locator("xpath=ancestor::label[1]").click();
  // The host's own words and From name, with marks that mean something in HTML.
  await invite.getByRole("textbox", { name: "From" }).fill("Priya&Sam 🍼");
  await invite.getByRole("button", { name: "Change other words" }).click();
  await invite.getByRole("textbox", { name: "Title", exact: true }).fill("Tea & <b>tiny</b> socks");
  await invite.getByRole("textbox", { name: "Greeting" }).fill("Dearest [name]!");
  await invite.getByRole("textbox", { name: "Button" }).fill("Count me in");
  await invite.getByRole("button", { name: "Leave out: Line above the title" }).click();
  await sendFromComposer(page, { message: "Brunch, games and a lot of tiny socks." });

  const invitation = await waitForEmail(glinda.email, `You're invited: ${event.title}`);
  expect(invitation.html).toContain("Brunch, games and a lot of tiny socks.");
  expect(invitation.html).not.toContain("Please reply by");
  expect(invitation.from).toContain("Priya&Sam 🍼 via Regibee");
  expect(invitation.html).not.toContain("Priya&amp;Sam 🍼 invited you");
  expect(invitation.html).toContain("Tea &amp; &lt;b&gt;tiny&lt;/b&gt; socks");
  expect(invitation.html).toContain("Dearest Glinda!");
  expect(invitation.html).toContain("Count me in");
  expect(invitation.html).toContain("Reply to reach Anna Host, who invited you on Regibee.");
  await waitForEmail(nessa.email, `You're invited: ${event.title}`);
  expect((await emailsTo(boq.email)).length).toBe(0);

  // Now Glinda's link asks for her RSVP.
  await guestPage.reload();
  await expect(guestPage.getByRole("button", { name: "Going" })).toBeVisible();
  await guestPage.close();

  // Both sends are on the Messages tab.
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  await expect(page.getByText("Save March 14 for Priya!")).toBeVisible();
  await expect(page.getByText(`You're invited: ${event.title}`)).toBeVisible();
});

test("the email's gift link opens the list, or the gifts on the invitation when there are several", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const host = await createAccount("Anna Host");
  const { event, guests } = await createShower(host.id, ["Glinda Upland", "Nessa Thropp"]);
  const [glinda, nessa] = guests;
  const link = async (registryId: string, sort_order: number) => {
    const { error } = await db.from("event_registries").insert({ event_id: event.id, registry_id: registryId, linked_by: host.id, sort_order });
    if (error) throw error;
  };
  const { registry } = await createWishlist(host.id);
  await link(registry.id, 0);
  const giftLinkIn = (html: string, words: string) =>
    html.match(new RegExp(`<a href="([^"]+)"[^>]*>${words}</a>`))?.[1].replaceAll("&amp;", "&") ?? "";

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  await pick(page, [glinda.name]);
  await openComposer(page, "Email 1");
  await sendFromComposer(page);

  // One list: straight to it, with the guest remembered for their gift.
  const first = await waitForEmail(glinda.email, `You're invited: ${event.title}`);
  const toList = new URL(giftLinkIn(first.html, "See the wishlist"));
  expect(toList.pathname + toList.search).toBe(`/e/${event.slug}/gifts?g=${glinda.token}&to=${registry.slug}`);
  const guestContext = await browser.newContext();
  const guestPage = await guestContext.newPage();
  await guestPage.goto(toList.pathname + toList.search);
  await expect(guestPage).toHaveURL(new RegExp(`/r/${registry.slug}$`));
  expect((await guestContext.cookies()).some((cookie) => cookie.name === "regibee_event_guest")).toBe(true);

  // Two lists: the gifts on the guest's own invitation, where each has its link.
  const { registry: books } = await createWishlist(host.id);
  await link(books.id, 1);
  await page.reload();
  await pick(page, [nessa.name]);
  await openComposer(page, "Email 1");
  await sendFromComposer(page);
  const second = await waitForEmail(nessa.email, `You're invited: ${event.title}`);
  const toGifts = new URL(giftLinkIn(second.html, "See the wishlists"));
  expect(toGifts.pathname + toGifts.search + toGifts.hash).toBe(`/e/${event.slug}?g=${nessa.token}#gifts`);
  await guestPage.setViewportSize({ width: 390, height: 500 });
  await guestPage.goto(toGifts.pathname + toGifts.search + toGifts.hash);
  await expect(guestPage.getByRole("link", { name: books.title })).toBeInViewport();

  // Glinda's link from before: once the host takes that list off the event, it opens her invitation.
  const { error } = await db.from("event_registries").delete().eq("event_id", event.id).eq("registry_id", registry.id);
  if (error) throw error;
  await guestPage.goto(toList.pathname + toList.search);
  await expect(guestPage).toHaveURL(new RegExp(`/e/${event.slug}\\?g=${glinda.token}$`));
  await guestContext.close();
});

/** Sends the open composer's email as a test, to the address in the field or the one given. */
async function sendTest(composer: Locator, to?: string) {
  await composer.getByRole("button", { name: "Send a test" }).click();
  const field = composer.getByRole("textbox", { name: "Send a test to" });
  if (to) await field.fill(to);
  await composer.getByRole("button", { name: "Send test" }).click();
}

/** Logs that the account already sent this many tests today. */
async function alreadyTested(userId: string, tests: number) {
  const { error } = await db.from("test_email_sends").insert(Array.from({ length: tests }, () => ({ user_id: userId })));
  if (error) throw error;
}

test("a host with no guests writes the invitation and sends themself a test", async ({ page }) => {
  const host = await createAccount("Tess Tester", { star: false });
  const { event } = await createShower(host.id, []);

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const composer = await openComposer(page, "Write an invitation");
  await expect(composer.getByRole("button", { name: "Send invitation", exact: true })).toBeDisabled();
  await composer.getByRole("textbox", { name: "Message" }).fill("Not saved anywhere yet.");
  await sendTest(composer);
  await expect(page.getByText(`Sent a test to ${host.email}`)).toBeVisible();

  const email = await waitForEmail(host.email, `[Test] You're invited: ${event.title}`);
  expect(email.from).toContain("Tess Tester via Regibee");
  expect(email.html).toContain("Hi Tess,");
  expect(email.html).toContain("Not saved anywhere yet.");
  // The event's plain link, and no tracking image.
  expect(email.links.filter((link) => link.includes(`/e/${event.slug}`)).length).toBeGreaterThan(0);
  expect(email.links.filter((link) => link.includes("?g="))).toHaveLength(0);
  expect(email.html).not.toContain("/api/email/open/");

  // It saved no send, and didn't use the day's emails.
  const { data: sends } = await db.from("event_sends").select("id").eq("event_id", event.id);
  expect(sends).toHaveLength(0);
  const { data: counted } = await db.from("email_sends").select("id").eq("user_id", host.id);
  expect(counted).toHaveLength(0);

  // A basic account stops at its daily limit.
  await alreadyTested(host.id, DAILY_TEST_EMAILS.basic - 1);
  await sendTest(composer);
  await expect(composer.getByText(NO_TESTS_LEFT)).toBeVisible();
});

test("a host sends a test to someone else, which uses one of the day's emails", async ({ page }) => {
  // A star account, so this can't run into the limit all basic accounts share.
  const host = await createAccount("Tilda Tester");
  const { event } = await createShower(host.id, []);
  const coHost = uniqueEmail("cohost");
  const another = uniqueEmail("another");

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const composer = await openComposer(page, "Write an invitation");
  await sendTest(composer, "not an address");
  await expect(composer.getByText("Check the email address.")).toBeVisible();

  // The field is still open, with what they typed.
  await composer.getByRole("textbox", { name: "Send a test to" }).fill(coHost);
  await composer.getByRole("button", { name: "Send test" }).click();
  await expect(page.getByText(`Sent a test to ${coHost}`)).toBeVisible();
  const email = await waitForEmail(coHost, `[Test] You're invited: ${event.title}`);
  expect(email.html).toContain("Hi there,");
  expect(email.links.filter((link) => link.includes("?g="))).toHaveLength(0);
  expect(await emailsTo(host.email)).toHaveLength(0);
  const sentToday = () => db.from("email_sends").select("kind, emails").eq("user_id", host.id);
  expect((await sentToday()).data).toEqual([{ kind: "test", emails: 1 }]);

  // Past the basic limit, a star account still sends.
  await alreadyTested(host.id, DAILY_TEST_EMAILS.basic);
  await sendTest(composer, another);
  await expect(page.getByText(`Sent a test to ${another}`)).toBeVisible();

  // At its own limit nothing goes, and no daily email is used up.
  await alreadyTested(host.id, DAILY_TEST_EMAILS.star);
  await sendTest(composer, uniqueEmail("toomany"));
  await expect(composer.getByText(NO_TESTS_LEFT)).toBeVisible();
  expect((await sentToday()).data).toHaveLength(2);
});

test("a scheduled send waits, can become a draft, and goes when it's due", async ({ page }) => {
  const host = await createAccount("Sam Scheduler");
  const { event, guests } = await createShower(host.id, ["Fiyero Tigelaar"]);
  const [fiyero] = guests;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  const composer = await openComposer(page, "Send invitations");
  await composer.getByRole("radio", { name: "Later" }).click();
  await composer.getByRole("button", { name: "Schedule" }).click();
  await expect(composer).toBeHidden();
  await expect(page.getByText(/Scheduled for/)).toBeVisible();

  const { data: scheduled } = await db.from("event_sends").select("id, status, send_at").eq("event_id", event.id).single();
  expect(scheduled?.status).toBe("scheduled");
  expect(await emailsTo(fiyero.email)).toHaveLength(0);

  // The host changes their mind: it goes back to being a draft.
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  // A click before React takes over the page does nothing.
  const sendMenu = page.getByRole("button", { name: /More actions for "You're invited/ });
  await waitForReact(sendMenu);
  await sendMenu.click();
  await page.getByRole("menuitem", { name: "Don't send, keep as a draft" }).click();
  await expect(page.getByText("Invitation · Draft")).toBeVisible();

  // Scheduled again, and now due: the hourly job sends it.
  await db
    .from("event_sends")
    .update({ status: "scheduled", send_at: new Date(Date.now() - 60_000).toISOString() })
    .eq("id", scheduled!.id);
  const job = await page.request.get("/api/cron/gift-holds", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  expect(job.ok()).toBe(true);
  expect((await job.json()).sends.sends).toBe(1);
  await waitForEmail(fiyero.email, `You're invited: ${event.title}`);
  const { data: sent } = await db.from("event_sends").select("status, sent_count").eq("id", scheduled!.id).single();
  expect(sent).toEqual({ status: "sent", sent_count: 1 });

  // Running the job again sends nothing twice.
  const again = await page.request.get("/api/cron/gift-holds", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  expect((await again.json()).sends.sends).toBe(0);
  expect(await emailsTo(fiyero.email)).toHaveLength(1);
});
