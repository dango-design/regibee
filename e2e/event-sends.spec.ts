// Sends (src/lib/event-sends.ts): a host picks guests on the guest list and
// emails them a save the date, then an invitation with its own wording,
// marks a guest as invited in person, and schedules a send that the hourly
// job delivers. The Messages tab lists each one.

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Locator, type Page } from "./test";
import { CRON_SECRET, chooseOption, confirmSend, createAccount, createWishlist, db, newMessage, openComposer, sendFromComposer, signIn, uniqueEmail, uniqueId, waitForReact } from "./fixtures";
import { localSupabase } from "./local-supabase";
import { emailsTo, linkCalled, waitForEmail } from "./mailbox";
import { DAILY_TEST_EMAILS, NO_TESTS_LEFT } from "../src/lib/account-levels";
import { formatShortEventDate } from "../src/lib/events";

/** Logs that the account already sent this many tests today. */
async function alreadyTested(userId: string, tests: number) {
  const { error } = await db.from("test_email_sends").insert(Array.from({ length: tests }, () => ({ user_id: userId })));
  if (error) throw error;
}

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

/** An email's words as someone reads them, with the spacing evened out. */
async function wordsOf(email: Locator): Promise<string> {
  return (await email.innerText()).replace(/\s+/g, " ").trim();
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
  await chooseOption(composer, /What to send$/, "Save the date");
  await composer.getByRole("textbox", { name: "Subject" }).fill("Save March 14 for Priya!");
  await expect(composer.getByText(`"Please reply by`)).toHaveCount(0);
  await composer.getByRole("button", { name: "Send save the date to 2 guests" }).click();
  // It asks first, naming who gets it.
  const confirm = page.getByRole("dialog", { name: "Send this save the date to 2 guests?" });
  await expect(confirm).toContainText(glinda.name);
  await expect(confirm).toContainText(nessa.name);
  await confirmSend(page);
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
  await expect(page.getByRole("list", { name: "Sent" }).getByText("Invitation", { exact: true })).toBeVisible();
});

test("the next email opens exactly as the host left the last one", async ({ page }) => {
  test.setTimeout(90_000);
  const host = await createAccount("Hana Host");
  const { event, guests } = await createShower(host.id, ["Glinda Upland", "Nessa Thropp"]);
  const [glinda, nessa] = guests;
  await db.from("events").update({ hosted_by: "Hana & Grandma Jo" }).eq("id", event.id);

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);

  // The first group: the host's own From name and words, without three of the lines.
  await pick(page, [glinda.name]);
  const first = await openComposer(page, "Email 1");
  await first.getByRole("textbox", { name: "From" }).fill("Hana");
  await first.getByRole("checkbox", { name: /Please reply by/ }).locator("xpath=ancestor::label[1]").click();
  await expect(first.getByRole("checkbox", { name: '"Hosted by Hana & Grandma Jo"' })).toBeChecked();
  await first.getByRole("checkbox", { name: '"Hosted by Hana & Grandma Jo"' }).locator("xpath=ancestor::label[1]").click();
  await first.getByRole("button", { name: "Change other words" }).click();
  await first.getByRole("textbox", { name: "Title", exact: true }).fill("Tea for Priya");
  await first.getByRole("button", { name: "Leave out: Line above the title" }).click();
  await sendFromComposer(page, { message: "Cake at three." });
  const sent = await waitForEmail(glinda.email, `You're invited: ${event.title}`);
  expect(sent.html).not.toContain("Hosted by");
  // The design on top is drawn without it too.
  const card = sent.html.match(/<img src="([^"]+\/api\/event-card\/[^"]+)"/)![1].replace(/&amp;/g, "&");
  expect(card).toContain("&hosts=0");
  const address = new URL(card);
  const without = await (await page.request.get(address.pathname + address.search)).body();
  address.searchParams.delete("hosts");
  const withHosts = await (await page.request.get(address.pathname + address.search)).body();
  expect(without.equals(withHosts)).toBe(false);
  expect(sent.html).toContain("Tea for Priya");

  // The second group starts on who hasn't had it, with the same email.
  await page.reload();
  const second = await openComposer(page, "Send invitations");
  await second.getByRole("button", { name: "Change guests" }).click();
  await expect(second.getByRole("button", { name: "Not sent yet (1)" })).toHaveAttribute("aria-pressed", "true");
  await expect(second.getByRole("checkbox", { name: nessa.name })).toBeChecked();
  await expect(second.getByRole("checkbox", { name: glinda.name })).toHaveCount(0);
  await second.getByRole("button", { name: "Done" }).click();
  await expect(second.getByRole("textbox", { name: "From" })).toHaveValue("Hana");
  await expect(second.getByRole("textbox", { name: "Message" })).toHaveValue("Cake at three.");
  await expect(second.getByRole("checkbox", { name: /Please reply by/ })).not.toBeChecked();
  await expect(second.getByRole("checkbox", { name: /Hosted by/ })).not.toBeChecked();

  // Closing with changes asks first. "Keep editing" goes back to it.
  await second.getByRole("textbox", { name: "Message" }).fill("Cake at four.");
  await second.getByRole("button", { name: "Close" }).click();
  const asks = page.getByRole("dialog", { name: "Save this as a draft?" });
  await asks.getByRole("button", { name: "Keep editing" }).click();
  await expect(asks).toBeHidden();
  await expect(second.getByRole("textbox", { name: "Message" })).toHaveValue("Cake at four.");
  await page.keyboard.press("Escape");
  await asks.getByRole("button", { name: "Save draft" }).click();
  await expect(second).toBeHidden();
  const { data: kept } = await db.from("event_sends").select("id, guest_ids").eq("event_id", event.id).eq("status", "draft");
  expect(kept).toHaveLength(1);
  expect(kept![0].guest_ids).toEqual([nessa.id]);

  // The draft is on the Messages tab, with its guest.
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const next = page.getByRole("list", { name: "Coming up" });
  await expect(next).toContainText(nessa.name);
  const third = page.getByRole("dialog", { name: "Email guests" });
  await expect(async () => {
    await next.getByRole("button", { name: "Invitation", exact: true }).click();
    await expect(third).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(third.getByRole("textbox", { name: "Message" })).toHaveValue("Cake at four.");
  await third.getByRole("button", { name: "Change other words" }).click();
  await expect(third.getByRole("textbox", { name: "Title", exact: true })).toHaveValue("Tea for Priya");
  await expect(third.getByRole("button", { name: "Add: Line above the title" })).toBeVisible();
  await sendFromComposer(page);
  const again = await waitForEmail(nessa.email, `You're invited: ${event.title}`);
  expect(again.html).toContain("Cake at four.");
  expect(again.html).toContain("Tea for Priya");
  expect(again.html).not.toContain("Hosted by");

  // Sending took the place of the copy it was kept as.
  const { data: left } = await db.from("event_sends").select("id").eq("event_id", event.id).eq("status", "draft");
  expect(left).toHaveLength(0);
});

test("a line the event gains after the invitations went out is on in the next one", async ({ page }) => {
  const host = await createAccount("Nora Host");
  const { event, guests } = await createShower(host.id, ["Glinda Upland", "Nessa Thropp"]);
  const [glinda, nessa] = guests;
  await db.from("events").update({ rsvp_by: null }).eq("id", event.id);

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  await pick(page, [glinda.name]);
  const first = await openComposer(page, "Email 1");
  await expect(first.getByRole("checkbox", { name: /Please reply by/ })).toHaveCount(0);
  await sendFromComposer(page, { message: "Cake at three." });
  expect((await waitForEmail(glinda.email, `You're invited: ${event.title}`)).html).not.toContain("Please reply by");

  // Now the event has a reply-by date. Everything else is as the host left it.
  await db.from("events").update({ rsvp_by: "2027-03-01" }).eq("id", event.id);
  await page.reload();
  const second = await openComposer(page, "Send invitations");
  await expect(second.getByRole("textbox", { name: "Message" })).toHaveValue("Cake at three.");
  await expect(second.getByRole("checkbox", { name: /Please reply by/ })).toBeChecked();
  await sendFromComposer(page);
  expect((await waitForEmail(nessa.email, `You're invited: ${event.title}`)).html).toContain("Please reply by");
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

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  await pick(page, [glinda.name]);
  await openComposer(page, "Email 1");
  await sendFromComposer(page);

  // One list: straight to it, with the guest remembered for their gift.
  const first = await waitForEmail(glinda.email, `You're invited: ${event.title}`);
  const toList = new URL(linkCalled(first, "See the wishlist"));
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
  const toGifts = new URL(linkCalled(second, "See the wishlists"));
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

test("a host can mention the gift list without linking to it, or leave it out", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const host = await createAccount("Anna Host");
  const { event, guests } = await createShower(host.id, ["Glinda Upland", "Nessa Thropp", "Boq Mulgrew"]);
  const [glinda, nessa, boq] = guests;
  const { registry } = await createWishlist(host.id);
  const { error } = await db.from("event_registries").insert({ event_id: event.id, registry_id: registry.id, linked_by: host.id, sort_order: 0 });
  if (error) throw error;
  const subject = `You're invited: ${event.title}`;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  await pick(page, [glinda.name]);
  const composer = await openComposer(page, "Email 1");
  await expect(composer.getByRole("radio", { name: "Link", exact: true })).toBeChecked();
  await composer.getByRole("radio", { name: "Mention", exact: true }).click();
  await sendFromComposer(page);

  // It says there's a list, and opens the gifts on the guest's own invitation.
  const mentioned = await waitForEmail(glinda.email, subject);
  expect(mentioned.html).not.toContain("See the wishlist");
  expect(mentioned.html).not.toContain(registry.slug);
  const toGifts = new URL(linkCalled(mentioned, "The wishlist is on the invitation"));
  expect(toGifts.pathname + toGifts.search + toGifts.hash).toBe(`/e/${event.slug}?g=${glinda.token}#gifts`);
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 500 } });
  const guestPage = await guestContext.newPage();
  await guestPage.goto(toGifts.pathname + toGifts.search + toGifts.hash);
  await expect(guestPage.getByRole("link", { name: registry.title })).toBeInViewport();
  await guestContext.close();

  // The next email opens the same way, and the host leaves the list out of it.
  await page.reload();
  await pick(page, [nessa.name]);
  const next = await openComposer(page, "Email 1");
  await expect(next.getByRole("radio", { name: "Mention", exact: true })).toBeChecked();
  await next.getByRole("radio", { name: "Leave out", exact: true }).click();
  await sendFromComposer(page);
  expect((await waitForEmail(nessa.email, subject)).html).not.toContain("wishlist");

  // At a potluck, where guests don't usually bring gifts, the list is mentioned without the host asking.
  const { error: changed } = await db.from("events").update({ event_type: "potluck" }).eq("id", event.id);
  if (changed) throw changed;
  const { error: cleared } = await db.from("event_sends").delete().eq("event_id", event.id);
  if (cleared) throw cleared;
  await page.reload();
  await pick(page, [boq.name]);
  await openComposer(page, "Email 1");
  await sendFromComposer(page);
  linkCalled(await waitForEmail(boq.email, subject), "The wishlist is on the invitation");
});

test("a host with no guests writes the invitation and sends a test to themself and to a friend", async ({ page }) => {
  const host = await createAccount("Tess Tester", { star: false });
  const { event } = await createShower(host.id, []);

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const composer = await newMessage(page, "Invitation");
  await expect(composer.getByRole("button", { name: "Send invitation", exact: true })).toBeDisabled();
  await composer.getByRole("textbox", { name: "Message" }).fill("Not saved anywhere yet.");
  await composer.getByRole("button", { name: "Send a test" }).click();
  await expect(composer.getByRole("textbox", { name: "Send a test to" })).toHaveValue(host.email);
  await composer.getByRole("button", { name: "Send test" }).click();
  await expect(page.getByText(`Sent a test to ${host.email}`)).toBeVisible();

  const email = await waitForEmail(host.email, `[Test] You're invited: ${event.title}`);
  expect(email.from).toBe("Tess Tester via Regibee <regibee@invites.regibee.com>");
  expect(email.replyTo).toEqual([host.email]);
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

  // One to somebody else counts, since the host typed the address.
  const friend = uniqueEmail("friend");
  await composer.getByRole("checkbox", { name: "You", exact: true }).locator("xpath=ancestor::label[1]").click();
  await composer.getByRole("textbox", { name: "Send a test to" }).fill(friend);
  await composer.getByRole("button", { name: "Send test" }).click();
  const toFriend = await waitForEmail(friend, `[Test] You're invited: ${event.title}`);
  expect(toFriend.html).toContain("Hi there,");
  expect(toFriend.replyTo).toEqual(["notifications@regibee.com"]);
  expect(toFriend.html).toContain("Replies to this email won&#39;t reach them.");
  const { data: countedNow } = await db.from("email_sends").select("kind, emails").eq("user_id", host.id);
  expect(countedNow).toEqual([{ kind: "test", emails: 1 }]);

  // With those two, a basic account is at its daily limit.
  await alreadyTested(host.id, DAILY_TEST_EMAILS.basic - 2);
  await composer.getByRole("button", { name: "Send test" }).click();
  await expect(composer.getByText(NO_TESTS_LEFT)).toBeVisible();
});

test("a star account can send more tests in a day, up to its own limit", async ({ page }) => {
  const host = await createAccount("Tilda Tester");
  const { event } = await createShower(host.id, []);
  const coHost = uniqueEmail("cohost");

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const composer = await newMessage(page, "Invitation");
  await composer.getByRole("button", { name: "Send a test" }).click();
  await composer.getByRole("textbox", { name: "Send a test to" }).fill(coHost);

  // Past the basic limit, it still goes.
  await alreadyTested(host.id, DAILY_TEST_EMAILS.basic);
  await composer.getByRole("button", { name: "Send test" }).click();
  await expect(page.getByText(`Sent a test to ${coHost}`)).toBeVisible();

  // At its own limit nothing goes, and no daily email is used up.
  await alreadyTested(host.id, DAILY_TEST_EMAILS.star);
  await composer.getByRole("button", { name: "Send test" }).click();
  await expect(composer.getByText(NO_TESTS_LEFT)).toBeVisible();
  const { data: counted } = await db.from("email_sends").select("kind, emails").eq("user_id", host.id);
  expect(counted).toEqual([{ kind: "test", emails: 1 }]);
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
  await confirmSend(page);
  await expect(composer).toBeHidden();
  await expect(page.getByText(/Scheduled for/)).toBeVisible();

  const { data: scheduled } = await db.from("event_sends").select("id, status, send_at").eq("event_id", event.id).single();
  expect(scheduled?.status).toBe("scheduled");
  expect(await emailsTo(fiyero.email)).toHaveLength(0);

  // The host changes their mind: it goes back to being a draft.
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  // A click before React takes over the page does nothing.
  const sendMenu = page.getByRole("button", { name: 'More actions for "Invitation"' });
  await waitForReact(sendMenu);
  await sendMenu.click();
  await page.getByRole("menuitem", { name: "Don't send, keep as a draft" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Invitation" }).getByText("Draft", { exact: true }).last()).toBeVisible();

  // Scheduled again, and now due: the hourly job sends it.
  await db
    .from("event_sends")
    .update({ status: "scheduled", send_at: new Date(Date.now() - 60_000).toISOString() })
    .eq("id", scheduled!.id);
  const job = await page.request.get("/api/cron/gift-holds", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  expect(job.ok()).toBe(true);
  // The job sends what's due for every event, so other tests' sends can be in its count.
  expect((await job.json()).sends.sends).toBeGreaterThanOrEqual(1);
  await waitForEmail(fiyero.email, `You're invited: ${event.title}`);
  const { data: sent } = await db.from("event_sends").select("status, sent_count").eq("id", scheduled!.id).single();
  expect(sent).toEqual({ status: "sent", sent_count: 1 });

  // Running the job again sends nothing twice.
  const again = await page.request.get("/api/cron/gift-holds", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  expect(again.ok()).toBe(true);
  expect(await emailsTo(fiyero.email)).toHaveLength(1);
});

test("writing the message changes the preview in place, without loading the email again", async ({ page }) => {
  const host = await createAccount("Paula Preview");
  const { event } = await createShower(host.id, ["Glinda Upland"]);

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  // The picture fails the first time. The preview asks for it again by itself.
  await page.route("**/api/event-card/**", (route) => route.abort(), { times: 1 });
  const composer = await openComposer(page, "Send invitations");
  const email = composer.frameLocator('iframe[title="Email preview"]');
  const picture = email.getByRole("img", { name: /invitation$/ });
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  // The host scrolled down to read the end of the email, then types.
  const scrolled = () => email.locator("html").evaluate((html) => html.ownerDocument.defaultView!.scrollY);
  await email.locator("html").evaluate((html) => html.ownerDocument.defaultView!.scrollTo(0, 120));
  expect(await scrolled()).toBe(120);
  let loads = 0;
  page.on("request", (request) => {
    if (request.url().includes("/api/event-card/")) loads += 1;
  });
  await composer.getByRole("textbox", { name: "Message" }).pressSequentially("Cake at three, games at four.", { delay: 40 });

  await expect(email.getByText("Cake at three, games at four.")).toBeVisible();
  expect(loads).toBe(0);
  expect(await scrolled()).toBe(120);
  expect(await picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

// ── The timeline, messages and Regibee's own reminders ───────

async function createPotluck(hostId: string, changes: Record<string, unknown> = {}) {
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({
      owner_id: hostId,
      slug: `e2e-potluck-${id}`,
      title: `Potluck ${id}`,
      event_type: "potluck",
      event_date: "2027-03-14",
      ...changes,
    })
    .select("id, slug, title")
    .single();
  if (error) throw error;
  const invited_at = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
  const { data: guests, error: guestError } = await db
    .from("event_guests")
    .insert(
      (["yes", "yes", "pending"] as const).map((rsvp_status, i) => ({
        event_id: event.id,
        name: ["Glinda Upland", "Nessa Thropp", "Boq Woodsman"][i],
        email: uniqueEmail(["glinda", "nessa", "boq"][i]),
        token: randomUUID().replace(/-/g, ""),
        rsvp_status,
        invited_at,
      })),
    )
    .select("id, name, email, token");
  if (guestError) throw guestError;
  return { event, guests: guests as { id: string; name: string; email: string; token: string }[] };
}

const runHourlyJob = (page: Page) =>
  page.request.get("/api/cron/gift-holds", { headers: { authorization: `Bearer ${CRON_SECRET}` } });

test("a message scheduled for everyone going reaches whoever is going when it goes, once", async ({ page }) => {
  const host = await createAccount("Mona Messenger");
  const { event, guests } = await createPotluck(host.id);
  const [glinda, nessa, boq] = guests;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const composer = await newMessage(page, "Message");
  await expect(composer.getByRole("button", { name: /Send to$/ })).toContainText("Everyone going · 2");
  await composer.getByRole("textbox", { name: "Subject" }).fill("Where to park");
  await composer.getByRole("textbox", { name: "Message" }).fill("Parking is behind the barn.");
  await composer.getByRole("radio", { name: "Later" }).click();
  await composer.getByRole("button", { name: "Schedule" }).click();
  await expect(page.getByRole("dialog", { name: "Schedule this message?" })).toContainText("Everyone going, 2 now");
  await confirmSend(page);
  await expect(composer).toBeHidden();
  await expect(page.getByRole("list", { name: "Coming up" }).getByText("Where to park")).toBeVisible();

  // Before it goes, Nessa drops out and Boq says yes.
  await db.from("event_guests").update({ rsvp_status: "no" }).eq("id", nessa.id);
  await db.from("event_guests").update({ rsvp_status: "yes" }).eq("id", boq.id);
  const { error } = await db.from("event_sends").update({ send_at: new Date(Date.now() - 60_000).toISOString() }).eq("event_id", event.id);
  if (error) throw error;
  expect((await runHourlyJob(page)).ok()).toBe(true);

  const email = await waitForEmail(glinda.email, "Where to park");
  expect(email.html).toContain("Parking is behind the barn.");
  expect(email.html).toContain("A message from Mona Messenger");
  expect(email.replyTo).toEqual([host.email]);
  await waitForEmail(boq.email, "Where to park");
  expect(await emailsTo(nessa.email)).toHaveLength(0);
  expect((await runHourlyJob(page)).ok()).toBe(true);
  expect(await emailsTo(glinda.email)).toHaveLength(1);

  // It's one row on the timeline, and it's on the invitation.
  await page.reload();
  const sent = page.getByRole("list", { name: "Sent" });
  await expect(sent.getByRole("button", { name: "Where to park", exact: true })).toHaveCount(1);
  // Guests added at the same moment have no set order.
  await expect(sent).toContainText(/Everyone going: (Glinda Upland and Boq Woodsman|Boq Woodsman and Glinda Upland)/);
  await page.goto(`/e/${event.slug}`);
  await expect(page.getByRole("region", { name: "Updates from the host" }).getByText("Parking is behind the barn.")).toBeVisible();
});

test("changing a scheduled message changes it, and doesn't send a second one", async ({ page }) => {
  const host = await createAccount("Edie Editor");
  const { event, guests } = await createPotluck(host.id);
  await db.from("event_sends").insert({
    event_id: event.id,
    created_by: host.id,
    kind: "message",
    status: "scheduled",
    content: { subject: "Where to park", message: "Out front." },
    send_to: { group: "going", tagId: null },
    send_at: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
  });

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const composer = page.getByRole("dialog", { name: "Email guests" });
  await expect(async () => {
    await page.getByRole("button", { name: 'More actions for "Where to park"' }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click({ timeout: 1000 });
    await expect(composer).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(composer.getByRole("radio", { name: "Later" })).toBeChecked();
  await composer.getByRole("textbox", { name: "Message" }).fill("Behind the barn.");
  await composer.getByRole("radio", { name: "Now" }).click();
  await sendFromComposer(page);
  expect((await waitForEmail(guests[0].email, "Where to park")).html).toContain("Behind the barn.");
  // The send is marked as sent just after its email arrives.
  await expect
    .poll(async () => (await db.from("event_sends").select("status").eq("event_id", event.id)).data)
    .toEqual([{ status: "sent" }]);
  expect(await emailsTo(guests[0].email)).toHaveLength(1);
});

test("a potluck suggests a nudge to the guests coming who haven't signed up", async ({ page }) => {
  const host = await createAccount("Sid Signup");
  const { event, guests } = await createPotluck(host.id);
  const [glinda, nessa] = guests;
  const { error: sheetError } = await db.from("signup_sheets").insert({ event_id: event.id, title: "Food" });
  if (sheetError) throw sheetError;
  const { data: item, error: itemError } = await db
    .from("signup_items")
    .insert({ event_id: event.id, label: "Dessert", needed: 3, sort_order: 0 })
    .select("id")
    .single();
  if (itemError) throw itemError;
  const { error: claimError } = await db.from("signup_claims").insert({ item_id: item.id, guest_id: glinda.id });
  if (claimError) throw claimError;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  await expect(page.getByText("1 guest is going and hasn't signed up")).toBeVisible();
  const composer = await openComposer(page, "Write sign-up reminder");
  // It suggests a week before the event. The host sends it now instead.
  await expect(composer.getByLabel("Day")).toHaveValue("2027-03-07");
  await composer.getByRole("radio", { name: "Now" }).click();
  await sendFromComposer(page);
  const email = await waitForEmail(nessa.email, `What can you bring to ${event.title}?`);
  expect(email.html).toContain("Pick something");
  expect(await emailsTo(glinda.email)).toHaveLength(0);
  await expect(page.getByText("1 guest is going and hasn't signed up")).toHaveCount(0);

  // It's only emailed: it would be stale on her invitation once she signs up.
  await page.goto(`/e/${event.slug}?g=${nessa.token}`);
  await expect(page.getByRole("heading", { name: event.title, level: 1 })).toBeVisible();
  await expect(page.getByText("We still need a few things.")).toHaveCount(0);
});

test("the host changes the reminder Regibee sends, and it goes on the new day in their words", async ({ page }) => {
  const host = await createAccount("Remy Reminder");
  const day = (n: number) => new Date(Date.now() + n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { event, guests } = await createPotluck(host.id, { rsvp_by: day(9), event_date: day(30), time_zone: "UTC" });
  const [, , boq] = guests;
  const { data: avaric, error: addError } = await db
    .from("event_guests")
    .insert({
      event_id: event.id,
      name: "Avaric Tenmeadows",
      email: uniqueEmail("avaric"),
      token: randomUUID().replace(/-/g, ""),
      rsvp_status: "pending",
      invited_at: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    })
    .select("id, name, email")
    .single();
  if (addError) throw addError;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const composer = page.getByRole("dialog", { name: "Reminder to reply" });
  // A click anywhere on the card opens it, with who it would go to now.
  await expect(async () => {
    await page.getByText("Guests who haven't replied, 2 now").click({ force: true });
    await expect(composer).toBeVisible({ timeout: 1000 });
  }).toPass();
  await composer.getByRole("button", { name: /When$/ }).click();
  await page.getByRole("option", { name: /7 days before/ }).click();
  await composer.getByRole("textbox", { name: "Message" }).fill("We need a headcount for chairs.");
  await composer.getByRole("button", { name: "Change guests" }).click();
  await composer.getByRole("checkbox", { name: avaric.name }).locator("xpath=ancestor::label[1]").click();
  await composer.getByRole("button", { name: "Done" }).click();
  await expect(composer.getByText("You left out 1 guest.")).toBeVisible();
  await composer.getByRole("button", { name: "Save" }).click();
  await expect(composer).toBeHidden();
  await expect(page.getByText("7 days before the RSVP deadline")).toBeVisible();
  await expect(page.getByText("Guests who haven't replied, 1 now, 1 left out")).toBeVisible();

  // Two days on, it's that day. The daily job reads the dates, so move them instead of the clock.
  const { error } = await db.from("events").update({ rsvp_by: day(7) }).eq("id", event.id);
  if (error) throw error;
  const job = await page.request.get("/api/cron/event-reminders", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  expect(job.ok()).toBe(true);
  const email = await waitForEmail(boq.email, `Reminder: will you be at ${event.title}?`);
  expect(email.html).toContain("We need a headcount for chairs.");
  expect(await emailsTo(guests[0].email)).toHaveLength(0);
  expect(await emailsTo(avaric.email)).toHaveLength(0);
});

test("the day-before reminder has the host's note, and skips a guest they left out", async ({ page }) => {
  const host = await createAccount("Dana Daybefore");
  const day = (n: number) => new Date(Date.now() + n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  // Not tomorrow yet: another test can run the daily job, which covers every event.
  const { event, guests } = await createPotluck(host.id, { event_date: day(5), time_zone: "UTC" });

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const dialog = page.getByRole("dialog", { name: "Event reminder" });
  await expect(async () => {
    await page.getByRole("button", { name: "Edit event reminder" }).click();
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  await dialog.getByRole("textbox", { name: "Your note" }).fill("Wear boots, it's muddy.");
  await chooseOption(dialog, /When$/, `${formatShortEventDate(day(2))}, 3 days before`);
  await dialog.getByRole("button", { name: "Change guests" }).click();
  await dialog.getByRole("checkbox", { name: guests[1].name }).locator("xpath=ancestor::label[1]").click();
  // Closing with changes asks, and saves them.
  await dialog.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Your note: Wear boots, it's muddy.")).toBeVisible();
  await expect(page.getByText("3 days before the event")).toBeVisible();
  // The event moves to tomorrow. The day they picked has passed, so it goes the day before.

  const { error } = await db.from("events").update({ event_date: day(1) }).eq("id", event.id);
  if (error) throw error;
  const job = await page.request.get("/api/cron/event-reminders", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  expect(job.ok()).toBe(true);
  const email = await waitForEmail(guests[0].email, `Reminder: ${event.title} is tomorrow`);
  expect(email.html).toContain("Wear boots, it&#39;s muddy.");
  expect(await emailsTo(guests[1].email)).toHaveLength(0);
});

// The website draws this preview itself, from the page's data, so it's checked
// against the email the daily job really sends. The co-host isn't the one it's from.
for (const type of ["potluck", "meal_train"] as const) {
  test(`a co-host sees the day-before reminder as guests get it (${type})`, async ({ page, browser }) => {
    const owner = await createAccount("Olive Owner");
    const coHost = await createAccount("Cole Cohost");
    const day = (n: number) => new Date(Date.now() + n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const { data: event } = await db
      .from("events")
      .insert({
        owner_id: owner.id,
        slug: `e2e-sends-${uniqueId()}`,
        title: `Supper ${uniqueId()}`,
        event_type: type,
        // Not tomorrow: another test can run the daily job, which covers every event.
        event_date: day(5),
        start_time: "18:00",
        time_zone: "UTC",
        location_name: "Emerald Hall",
        location_address: "12 Yellow Brick Road",
        day_before_note: "Ring the bell twice.",
        rsvp_by: day(4),
      })
      .select("id, title")
      .single()
      .throwOnError();
    await db.from("event_hosts").insert({ event_id: event.id, user_id: coHost.id, role: "edit" }).throwOnError();
    const { data: guest } = await db
      .from("event_guests")
      .insert({ event_id: event.id, name: "Boq Woodsman", email: uniqueEmail("boq"), token: uniqueId(), rsvp_status: "yes" })
      .select("id, email")
      .single()
      .throwOnError();
    await db.from("signup_sheets").insert({ event_id: event.id, title: "Food" }).throwOnError();
    const { data: item } = await db
      .from("signup_items")
      .insert({ event_id: event.id, label: "Dinner", needed: 1, sort_order: 0 })
      .select("id")
      .single()
      .throwOnError();
    await db.from("signup_claims").insert({ item_id: item.id, guest_id: guest.id }).throwOnError();

    await signIn(page, coHost);
    await page.goto(`/dashboard/events/${event.id}?tab=messages`);

    // The reminder to reply goes in the owner's name too.
    const reply = page.getByRole("dialog", { name: "Reminder to reply" });
    await expect(async () => {
      await page.getByRole("button", { name: "Edit reminder to reply" }).click();
      await expect(reply).toBeVisible({ timeout: 1000 });
    }).toPass();
    await expect(reply.getByText("Olive Owner via Regibee").first()).toBeVisible();
    await expect(reply.getByText("Cole Cohost via Regibee")).toHaveCount(0);
    await expect(reply.getByText("Replies go to Olive Owner.")).toBeVisible();
    await reply.getByRole("button", { name: "Close" }).click();
    await expect(reply).toBeHidden();

    await page.getByRole("button", { name: "Edit event reminder" }).click();
    const dialog = page.getByRole("dialog", { name: "Event reminder" });
    await expect(dialog.getByText("Olive Owner via Regibee")).toBeVisible();
    const preview = dialog.frameLocator('iframe[title="Email preview"]').locator("body");
    await expect(preview).toContainText("Ring the bell twice.");
    const shown = await wordsOf(preview);

    // The date is the only thing that changes between the preview and the email.
    await db.from("events").update({ event_date: day(1) }).eq("id", event.id).throwOnError();
    const job = await page.request.get("/api/cron/event-reminders", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
    expect(job.ok()).toBe(true);
    const email = await waitForEmail(guest.email, `Reminder: ${event.title} is tomorrow`);
    const inbox = await browser.newPage();
    await inbox.setContent(email.html);
    const longDay = (date: string) =>
      new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
    expect(shown).toContain(longDay(day(5)));
    expect(shown.replace(longDay(day(5)), longDay(day(1)))).toBe(await wordsOf(inbox.locator("body")));
    for (const words of ["Olive Owner", "Dinner", "12 Yellow Brick Road", "Add to calendar"]) expect(shown).toContain(words);
    await inbox.close();
  });
}

test("an email another host sent keeps that host's name, on the website and in the app", async ({ page, request }) => {
  const owner = await createAccount("Olive Owner");
  const coHost = await createAccount("Cole Cohost");
  const { event, guests } = await createShower(owner.id, ["Glinda Upland"]);
  await db.from("event_hosts").insert({ event_id: event.id, user_id: coHost.id, role: "edit" }).throwOnError();
  const now = new Date().toISOString();
  const sent = { event_id: event.id, kind: "invitation", status: "sent", guest_ids: [guests[0].id], send_at: now, sent_at: now, sent_count: 1, email_count: 1 };
  const { data: sends } = await db
    .from("event_sends")
    .insert([
      { ...sent, content: { subject: "From the owner" }, created_by: owner.id },
      { ...sent, content: { subject: "From the co-host" }, created_by: coHost.id },
    ])
    .select("id, content")
    .throwOnError();
  const { data: message } = await db
    .from("event_messages")
    .insert({ event_id: event.id, sent_by: owner.id, kind: "message", audience: "not_declined", subject: "Bring a sweater", body: "It gets cold.", recipients: 1, guest_ids: [guests[0].id] })
    .select("id")
    .single()
    .throwOnError();

  await signIn(page, coHost);
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const dialog = page.getByRole("dialog");
  const email = dialog.frameLocator('iframe[title="The email"]').locator("body");
  await page.getByRole("button", { name: "Bring a sweater", exact: true }).click();
  await expect(dialog.getByText("Olive Owner via Regibee")).toBeVisible();
  await expect(email).toContainText("A message from Olive Owner");
  await expect(email).not.toContainText("Cole Cohost");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  const batches = page.getByRole("button", { name: /^Emailed 1 guest on/ });
  await expect(batches).toHaveCount(2);
  const seen: string[] = [];
  for (const i of [0, 1]) {
    await batches.nth(i).click();
    await expect(email).toContainText("invited you");
    const words = await wordsOf(email);
    const subject = (await dialog.getByText("From the owner").count()) > 0 ? "owner" : "co-host";
    seen.push(subject);
    expect(words).toContain(subject === "owner" ? "Olive Owner invited you" : "Cole Cohost invited you");
    expect(words).not.toContain(subject === "owner" ? "Cole Cohost" : "Olive Owner");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }
  expect(seen.sort()).toEqual(["co-host", "owner"]);

  // The app asks the server for the same emails.
  const { data: session } = await createClient(localSupabase().apiUrl, localSupabase().anonKey, { auth: { persistSession: false } }).auth.signInWithPassword(coHost);
  const call = async (action: string, args: unknown[]) => {
    const res = await request.post("/api/app/action", { headers: { authorization: `Bearer ${session.session!.access_token}` }, data: { action, args } });
    expect(res.status()).toBe(200);
    return (await res.json()).result;
  };
  for (const send of sends) {
    const name = send.content.subject === "From the owner" ? "Olive Owner" : "Cole Cohost";
    const drawn = await call("eventSends.previewEventSend", [event.id, { kind: "invitation", content: send.content, sendId: send.id }]);
    expect(drawn.html).toContain(`${name} invited you`);
  }
  const drawn = await call("emailPreviews.previewEventMessage", [event.id, { subject: "Bring a sweater", body: "It gets cold.", messageId: message.id }]);
  expect(drawn.from).toBe("Olive Owner via Regibee");
  expect(drawn.html).toContain("A message from Olive Owner");
  // A message being written is still the viewer's.
  expect((await call("emailPreviews.previewEventMessage", [event.id, { subject: "Hi", body: "Hi" }])).from).toBe("Cole Cohost via Regibee");
});

test("a host turns off a reminder while looking at it", async ({ page }) => {
  const host = await createAccount("Otto Off");
  const day = (n: number) => new Date(Date.now() + n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { event } = await createPotluck(host.id, { event_date: day(5), time_zone: "UTC" });

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const dialog = page.getByRole("dialog", { name: "Event reminder" });
  await expect(async () => {
    await page.getByRole("button", { name: "Edit event reminder" }).click();
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  await dialog.getByText("Send this reminder").click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Turn on event reminder" })).toBeVisible();
  const { data } = await db.from("events").select("remind_day_before, day_before_note, day_before_skip").eq("id", event.id).single();
  expect(data).toEqual({ remind_day_before: false, day_before_note: null, day_before_skip: [] });
});

test("the full address waits for the RSVP, on the invitation, in the email and in the calendar file", async ({ page, browser }) => {
  const host = await createAccount("Anna Host");
  const { event, guests } = await createShower(host.id, ["Glinda Upland", "Nessa Thropp"]);
  const [glinda, nessa] = guests;
  const street = "1450 Sunnyside Ave";
  const { error } = await db
    .from("events")
    .update({
      location_name: "Sandra's",
      location_address: `${street}\nBerkeley, CA 94703`,
      video_url: "https://zoom.us/j/123456789",
      hide_address: true,
      address_after_rsvp: true,
    })
    .eq("id", event.id);
  if (error) throw error;
  // Nessa already said yes, so her email has all of it.
  await db.from("event_guests").update({ rsvp_status: "yes", responded_at: new Date().toISOString() }).eq("id", nessa.id);

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  await pick(page, [glinda.name]);
  await openComposer(page, "Email 1");
  await page.getByRole("button", { name: "Send invitation to 1 guest" }).click();
  await confirmSend(page);
  const invitation = await waitForEmail(glinda.email, `You're invited: ${event.title}`);
  expect(invitation.html).toContain("Berkeley, CA");
  expect(invitation.html).not.toContain(street);
  expect(invitation.html).not.toContain("94703");
  expect(invitation.html).not.toContain("zoom.us");
  expect(invitation.html).toContain(`/e/${event.slug}?g=${glinda.token}#calendar`);

  const calendar = async (token: string) => (await page.request.get(`/e/${event.slug}/calendar?g=${token}`)).text();
  expect(await calendar(glinda.token)).not.toContain(street);
  expect(await calendar(nessa.token)).toContain(street);

  const guestPage = await (await browser.newContext()).newPage();
  await guestPage.goto(`/e/${event.slug}?g=${glinda.token}`);
  await expect(guestPage.getByText("The full address shows here once you RSVP.")).toBeVisible();
  await expect(guestPage.getByText("Berkeley, CA", { exact: true })).toBeVisible();
  // The email's Calendar button opens the page's calendar menu.
  const fromEmail = await guestPage.context().newPage();
  await fromEmail.goto(`/e/${event.slug}?g=${glinda.token}#calendar`);
  await expect(fromEmail.getByRole("menuitem", { name: "Google Calendar" })).toBeVisible();
  await expect(fromEmail.getByRole("menuitem", { name: "Apple or Outlook" })).toBeVisible();
  // It opens beside its button. The rest of the page is hidden from roles while a menu is open.
  const calendarButton = await fromEmail.locator('button[aria-label="Add to calendar"]').boundingBox();
  const calendarMenu = await fromEmail.getByRole("menu").boundingBox();
  expect(Math.abs(calendarMenu!.y - (calendarButton!.y + calendarButton!.height))).toBeLessThan(40);
  await fromEmail.close();
  // The server doesn't send it either. The page's own source can't show that
  // here: the dev server adds the database rows to it, for debugging.
  const data = await page.request.post("/api/app/data", {
    data: { loader: "invitationPage", args: [event.slug, glinda.token] },
  });
  expect(data.ok()).toBe(true);
  const sent = await data.text();
  expect(sent).toContain("Berkeley, CA");
  expect(sent).not.toContain(street);
  expect(sent).not.toContain("zoom.us");

  await expect(async () => {
    await guestPage.getByRole("button", { name: "Going" }).click();
    await expect(guestPage.getByRole("button", { name: "Going" })).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();
  await guestPage.getByRole("button", { name: "Send RSVP" }).click();
  await expect(guestPage.getByText(street)).toBeVisible();
  await expect(guestPage.getByText("zoom.us")).toBeVisible();
  const confirmation = await waitForEmail(glinda.email, `You're going to ${event.title}`);
  expect(confirmation.html).toContain(street);

  // Glinda's invitation didn't have it, so the host still sees it that way now
  // that she's answered. Nessa had answered before hers went, so hers has it.
  const now = new Date().toISOString();
  const { data: toNessa } = await db
    .from("event_sends")
    .insert({ event_id: event.id, kind: "invitation", status: "sent", content: { details: true }, guest_ids: [nessa.id], created_by: host.id, send_at: now, sent_at: now, sent_count: 1, email_count: 1 })
    .select("id")
    .single()
    .throwOnError();
  await db.from("event_send_guests").insert({ send_id: toNessa.id, guest_id: nessa.id, event_id: event.id, sent_at: now }).throwOnError();
  const { data: sends } = await db.from("event_sends").select("id, content, guest_ids").eq("event_id", event.id).eq("status", "sent").throwOnError();
  const invites = [{ guest: glinda, full: false }, { guest: nessa, full: true }];
  const { data: session } = await createClient(localSupabase().apiUrl, localSupabase().anonKey, { auth: { persistSession: false } }).auth.signInWithPassword(host);
  for (const { guest, full } of invites) {
    const send = sends.find((row) => row.guest_ids.includes(guest.id))!;
    const res = await page.request.post("/api/app/action", {
      headers: { authorization: `Bearer ${session.session!.access_token}` },
      data: { action: "eventSends.previewEventSend", args: [event.id, { kind: "invitation", content: send.content, sendId: send.id, guestId: guest.id }] },
    });
    const { html } = (await res.json()).result;
    expect(html).toContain("Berkeley, CA");
    expect(html.includes(street)).toBe(full);
  }
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const dialog = page.getByRole("dialog");
  const shown = dialog.frameLocator('iframe[title="The email"]').locator("body");
  const rows = page.getByRole("button", { name: /^Emailed 1 guest on/ });
  await expect(rows).toHaveCount(2);
  for (const i of [0, 1]) {
    await expect(async () => {
      await rows.nth(i).click();
      await expect(dialog).toBeVisible({ timeout: 1000 });
    }).toPass();
    await expect(shown).toContainText("Berkeley, CA");
    const toGlinda = (await dialog.getByRole("list", { name: "Recipients" }).getByText(glinda.name).count()) > 0;
    expect((await wordsOf(shown)).includes(street)).toBe(!toGlinda);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }
});

test("a child's sent email shows the address the relative it went to saw", async ({ page }) => {
  const host = await createAccount("Anna Host");
  const { event, guests } = await createShower(host.id, ["Maria Garcia", "Sofia Garcia"]);
  const [maria, sofia] = guests;
  const street = "1450 Sunnyside Ave";
  await db
    .from("events")
    .update({ location_address: `${street}\nBerkeley, CA 94703`, hide_address: true, address_after_rsvp: true })
    .eq("id", event.id)
    .throwOnError();
  // Maria said yes. Sofia has no address and no answer, so her email goes to Maria.
  const answered = new Date().toISOString();
  await db.from("event_guests").update({ household_id: maria.id, rsvp_status: "yes", responded_at: answered }).eq("id", maria.id).throwOnError();
  await db.from("event_guests").update({ household_id: maria.id, email: null, is_kid: true }).eq("id", sofia.id).throwOnError();

  // The host picks only Sofia, so the send names only her.
  await signIn(page, host);
  const { data: session } = await createClient(localSupabase().apiUrl, localSupabase().anonKey, { auth: { persistSession: false } }).auth.signInWithPassword(host);
  const call = async (action: string, args: unknown[]) => {
    const res = await page.request.post("/api/app/action", {
      headers: { authorization: `Bearer ${session.session!.access_token}` },
      data: { action, args },
    });
    expect(res.ok()).toBe(true);
    return (await res.json()).result;
  };
  await call("events.sendEventInvites", [event.id, [sofia.id]]);
  const invitation = await waitForEmail(maria.email, `You're invited: ${event.title}`);
  expect(invitation.html).toContain(street);
  expect(invitation.html).toContain("Maria and Sofia");

  const { data: send } = await db.from("event_sends").select("id, content, guest_ids").eq("event_id", event.id).single().throwOnError();
  expect(send.guest_ids).toEqual([sofia.id]);
  const drawn = await call("eventSends.previewEventSend", [event.id, { kind: "invitation", content: send.content, sendId: send.id, guestId: sofia.id }]);
  expect(drawn.html).toContain(street);
  expect(drawn.html).toContain("Maria and Sofia");

  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const dialog = page.getByRole("dialog");
  await expect(async () => {
    await page.getByRole("button", { name: "Invitation", exact: true }).click();
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  const shown = dialog.frameLocator('iframe[title="The email"]').locator("body");
  await expect(shown).toContainText("Maria and Sofia");
  await expect(shown).toContainText(street);
});
