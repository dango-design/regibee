// Events catching up with other invitation apps: a guest limit with a
// waitlist, RSVPs that close on the reply-by date, cancelling an event while
// its page stays up, the guest list guests can see, the comment wall and its
// emoji reactions, and RSVP notices to co-hosts.

import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "./test";
import { createAccount, db, signIn, uniqueEmail, uniqueId } from "./fixtures";
import { emailsTo, waitForEmail } from "./mailbox";
import { addDays, dateIn } from "../src/lib/event-updates";

type GuestRow = {
  name: string;
  email: string | null;
  rsvp_status?: string;
  party_size?: number;
  invited_at?: string | null;
};

/** An event hosted by the given account, with these guests. Each comes back with their RSVP link. */
async function createEvent(hostId: string, fields: Record<string, unknown>, guests: GuestRow[]) {
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: hostId, slug: `e2e-event-${id}`, title: `Game Night ${id}`, event_type: "gathering", ...fields })
    .select("id, slug, title")
    .single();
  if (error) throw error;
  const now = new Date().toISOString();
  const { data: saved, error: guestError } = await db
    .from("event_guests")
    .insert(
      guests.map((g) => ({
        event_id: event.id,
        name: g.name,
        email: g.email,
        token: randomUUID().replace(/-/g, ""),
        rsvp_status: g.rsvp_status ?? "pending",
        responded_at: (g.rsvp_status ?? "pending") === "pending" ? null : now,
        party_size: g.party_size ?? (g.rsvp_status === "no" ? 0 : 1),
        invited_at: g.invited_at ?? null,
      })),
    )
    .select("id, name, email, token");
  if (guestError) throw guestError;
  return { event, guests: saved.map((g) => ({ ...g, rsvpPath: `/e/${event.slug}?g=${g.token}` })) };
}

async function answer(page: Page, path: string, choice: string, { change = false } = {}) {
  await page.goto(path);
  // A guest who already answered opens the form with the pencil first.
  if (change) await page.getByRole("button", { name: "Change RSVP" }).click();
  // The guest's own answer. Anyone in their family follows it until someone picks another.
  const own = page.getByRole("group", { name: "Your answer" }).getByRole("button", { name: choice });
  await expect(async () => {
    await own.click();
    await expect(own).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();
  await page.getByRole("button", { name: "Send RSVP" }).click();
}

test("a yes past the guest limit joins the waitlist, and gets in when a spot opens", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const benEmail = uniqueEmail("ben");
  const { event, guests } = await createEvent(host.id, { capacity: 2, max_party_size: 2 }, [
    { name: "Ann", email: uniqueEmail("ann"), rsvp_status: "yes", party_size: 2 },
    { name: "Ben", email: benEmail },
  ]);
  const [ann, ben] = guests;

  await page.goto(ben.rsvpPath);
  await expect(page.getByText("The event is full. Say you're going to join the waitlist.")).toBeVisible();
  await answer(page, ben.rsvpPath, "Going");
  await expect(page.getByRole("heading", { name: "You're on the waitlist" })).toBeVisible();
  await waitForEmail(benEmail, `You're on the waitlist for ${event.title}`);
  await waitForEmail(host.email, `Ben is on the waitlist for ${event.title}`);

  // Ann can't come after all, and neither can the guest she brought (her
  // family now), which opens two spots: Ben gets in and hears so.
  await answer(page, ann.rsvpPath, "Can't go", { change: true });
  await expect(page.getByRole("heading", { name: "You can't make it" })).toBeVisible();
  await expect
    .poll(async () => (await db.from("event_guests").select("rsvp_status").eq("id", ben.id).single()).data?.rsvp_status)
    .toBe("yes");
  const admitted = await waitForEmail(benEmail, `You're in: ${event.title}`);
  expect(admitted.html).toContain("A spot opened up");
});

test("RSVPs close after the reply-by date when the host asks", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const yesterday = addDays(dateIn("America/Los_Angeles"), -1);
  const { guests } = await createEvent(
    host.id,
    { rsvp_by: yesterday, close_at_rsvp_by: true, time_zone: "America/Los_Angeles", event_date: addDays(yesterday, 10) },
    [{ name: "Ann", email: uniqueEmail("ann") }],
  );
  await page.goto(guests[0].rsvpPath);
  await expect(page.getByRole("heading", { name: "RSVPs are closed" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Your answer" })).toHaveCount(0);
});

test("the owner cancels an event: guests get the note and the page says it's cancelled", async ({ page, browser }) => {
  const host = await createAccount("Hal Host");
  const annEmail = uniqueEmail("ann");
  const neverSentEmail = uniqueEmail("nina");
  const { event, guests } = await createEvent(host.id, {}, [
    { name: "Ann", email: annEmail, invited_at: new Date().toISOString() },
    // Never sent the invitation, so she isn't told.
    { name: "Nina", email: neverSentEmail },
  ]);

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}`);
  // A click before the page's scripts load opens nothing, so try until the menu shows.
  const cancelItem = page.getByRole("menuitem", { name: "Cancel event" });
  await expect(async () => {
    if (!(await cancelItem.isVisible())) await page.getByRole("button", { name: "More actions" }).click();
    await expect(cancelItem).toBeVisible({ timeout: 1000 });
  }).toPass();
  await cancelItem.click();
  await page.getByLabel("Note to guests (optional)").fill("Sorry, the power is out at our place.");
  await page.getByRole("button", { name: "Cancel event" }).click();
  await expect(page.getByRole("heading", { name: "This event is cancelled" })).toBeVisible();

  const email = await waitForEmail(annEmail, `Cancelled: ${event.title}`);
  expect(email.html).toContain("Sorry, the power is out at our place.");
  expect(email.links.some((link) => link.includes(`/e/${event.slug}?g=`))).toBe(true);
  expect(await emailsTo(neverSentEmail)).toHaveLength(0);

  const guestPage = await (await browser.newContext()).newPage();
  await guestPage.goto(guests[0].rsvpPath);
  await expect(guestPage.getByRole("heading", { name: "This event is cancelled" })).toBeVisible();
  await expect(guestPage.getByText("Sorry, the power is out at our place.")).toBeVisible();
  await expect(guestPage.getByRole("group", { name: "Your answer" })).toHaveCount(0);
  await guestPage.context().close();

  // Undo puts it back, without emailing anyone.
  await page.getByRole("button", { name: "Undo cancellation" }).click();
  await expect(page.getByRole("heading", { name: "This event is cancelled" })).toHaveCount(0);
  const { data: saved } = await db.from("events").select("cancelled_at").eq("id", event.id).single();
  expect(saved?.cancelled_at).toBeNull();
});

test("guests on their own link see who's coming and post comments; the host deletes one", async ({ page, browser }) => {
  const host = await createAccount("Hal Host");
  const { event, guests } = await createEvent(host.id, { show_guest_list: true, allow_comments: true }, [
    { name: "Ann", email: uniqueEmail("ann"), rsvp_status: "yes", party_size: 2 },
    { name: "Ben", email: uniqueEmail("ben"), rsvp_status: "maybe" },
    { name: "Cy", email: uniqueEmail("cy") },
  ]);

  await page.goto(guests[2].rsvpPath);
  const whoIsComing = page.getByRole("region", { name: "Guest list" });
  // Ann said two were coming and didn't name the other one, who shows as her +1.
  await expect(whoIsComing.getByText("Ann +1", { exact: true })).toBeVisible();
  await expect(whoIsComing.getByText("Ann's guest")).toHaveCount(0);
  await expect(whoIsComing.getByText("Ben")).toBeVisible();
  // Cy has no account, so both forms ask them to agree to the terms.
  await expect(page.getByText("By sending this, you agree to our terms of use.")).toBeVisible();
  await expect(page.getByText("By commenting, you agree to our terms of use.")).toBeVisible();
  await page.getByRole("textbox", { name: "Write a comment" }).fill("Who's bringing snacks?");
  await page.getByRole("button", { name: "Post" }).click();
  await expect(page.getByText("Who's bringing snacks?")).toBeVisible();

  // Someone on the plain link sees only how many are going, and no comments.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/e/${event.slug}`);
  await expect(visitor.getByText("2 going")).toBeVisible();
  await expect(visitor.getByText("Ann +1")).toHaveCount(0);
  await expect(visitor.getByText("Who's bringing snacks?")).toHaveCount(0);
  await visitor.context().close();

  // The host sees it on their page and deletes it.
  const hostPage = await (await browser.newContext()).newPage();
  await signIn(hostPage, host);
  await hostPage.goto(`/dashboard/events/${event.id}?tab=comments`);
  await expect(hostPage.getByText("Who's bringing snacks?")).toBeVisible();
  // Delete is in the comment's "…" menu, and it asks first. Before the page's
  // scripts load the menu doesn't open, so try until it asks.
  await expect(async () => {
    if (!(await hostPage.getByText("Delete this comment?").isVisible())) {
      await hostPage.getByRole("button", { name: /^More actions for the comment from/ }).first().click();
      await hostPage.getByRole("menuitem", { name: "Delete comment" }).click({ timeout: 1000 });
    }
    await expect(hostPage.getByText("Delete this comment?")).toBeVisible({ timeout: 1000 });
  }).toPass();
  await hostPage.getByRole("button", { name: "Delete", exact: true }).first().click();
  await expect(hostPage.getByText("Who's bringing snacks?")).toHaveCount(0);
  const { count } = await db.from("event_comments").select("id", { count: "exact", head: true }).eq("event_id", event.id);
  expect(count).toBe(0);
  await hostPage.context().close();
});

test("a signed-in guest opens another guest's profile from the guest list, when that account can be found", async ({ page, browser }) => {
  const host = await createAccount("Hal Host");
  const viewer = await createAccount("Vera Viewer");
  const findable = await createAccount("Fay Findable");
  const hidden = await createAccount("Hugo Hidden");
  await db.from("profiles").update({ discoverable: true }).eq("id", findable.id);
  await db.from("profiles").update({ discoverable: false }).eq("id", hidden.id);
  const { event, guests } = await createEvent(host.id, { show_guest_list: true }, [
    { name: "Vera", email: viewer.email, rsvp_status: "yes" },
    { name: "Fay", email: findable.email, rsvp_status: "yes" },
    { name: "Hugo", email: hidden.email, rsvp_status: "yes" },
    { name: "Nora", email: uniqueEmail("nora"), rsvp_status: "yes" },
  ]);

  // Signed out, no name says who has an account.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(guests[0].rsvpPath);
  const seenSignedOut = visitor.getByRole("region", { name: "Guest list" });
  await expect(seenSignedOut.getByText("Fay")).toBeVisible();
  await expect(seenSignedOut.getByRole("link")).toHaveCount(0);
  await visitor.context().close();

  // Signed in, only Fay is a link. Hugo turned off people search, and Nora has no account.
  await signIn(page, viewer);
  await page.goto(guests[0].rsvpPath);
  const guestList = page.getByRole("region", { name: "Guest list" });
  await expect(guestList.getByText("Hugo")).toBeVisible();
  await expect(guestList.getByRole("link")).toHaveCount(1);
  await guestList.getByRole("link", { name: "Fay" }).click();
  await page.waitForURL(/\/u\/fay-findable-/);
  await expect(page.getByRole("heading", { name: "Fay Findable" })).toBeVisible();

  // The host's guest list opens Fay's details, which link to the profile too.
  await db.from("profiles").update({ findable_by_email: true }).eq("id", findable.id);
  const hostPage = await (await browser.newContext()).newPage();
  await signIn(hostPage, host);
  await hostPage.goto(`/dashboard/events/${event.id}?tab=guests`);
  const details = hostPage.getByRole("dialog", { name: "Fay" });
  await expect(async () => {
    if (!(await details.isVisible())) await hostPage.getByRole("button", { name: "See Fay" }).click();
    await expect(details).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(details.getByRole("link", { name: /^See profile/ })).toHaveAttribute("href", /^\/u\/fay-findable-/);
  await hostPage.context().close();
});

test("guests and hosts react to comments with an emoji, their own included, and take it away", async ({ page, browser }) => {
  const host = await createAccount("Hal Host");
  const { event, guests } = await createEvent(host.id, { allow_comments: true }, [
    { name: "Ann", email: uniqueEmail("ann"), rsvp_status: "yes" },
    { name: "Cy", email: uniqueEmail("cy") },
  ]);
  const { data: comment, error } = await db
    .from("event_comments")
    .insert({ event_id: event.id, guest_id: guests[0].id, name: "Ann", body: "Who's bringing snacks?" })
    .select("id")
    .single();
  if (error) throw error;
  const reactionsOn = () =>
    db.from("event_comment_reactions").select("emoji, name, guest_id, author_id").eq("comment_id", comment.id);

  // Cy adds a heart from the picker.
  await page.goto(guests[1].rsvpPath);
  const comments = page.getByRole("region", { name: "Comments" });
  await expect(comments.getByText("Who's bringing snacks?")).toBeVisible();
  // Before the page's scripts load the button does nothing, so try until the picker opens.
  await expect(async () => {
    if (!(await comments.getByRole("button", { name: "React with ❤️" }).isVisible())) {
      await comments.getByRole("button", { name: "Add a reaction" }).click();
    }
    await expect(comments.getByRole("button", { name: "React with ❤️" })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await comments.getByRole("button", { name: "React with ❤️" }).click();
  await expect(comments.getByRole("button", { name: "You reacted with ❤️" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await reactionsOn()).data).toEqual([
    { emoji: "❤️", name: "Cy", guest_id: guests[1].id, author_id: null },
  ]);

  // The host adds one too, from their page.
  const hostPage = await (await browser.newContext()).newPage();
  await signIn(hostPage, host);
  await hostPage.goto(`/dashboard/events/${event.id}?tab=comments`);
  const hostComments = hostPage.getByRole("region", { name: "Comments" });
  await expect(hostComments.getByRole("button", { name: "Cy reacted with ❤️" })).toBeVisible();
  await expect(async () => {
    if (!(await hostComments.getByRole("button", { name: "React with 🎉" }).isVisible())) {
      await hostComments.getByRole("button", { name: "Add a reaction" }).click();
    }
    await expect(hostComments.getByRole("button", { name: "React with 🎉" })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await hostComments.getByRole("button", { name: "React with 🎉" }).click();
  await expect(hostComments.getByRole("button", { name: "You reacted with 🎉" })).toBeVisible();
  // The chip shows before the server saves it. Closing the page too soon cuts the save off.
  await expect.poll(async () => (await reactionsOn()).data?.map((r) => r.name).sort()).toEqual(["Cy", "Hal Host"]);
  await hostPage.context().close();

  // Ann sees both on her own comment, and joins in on the party popper.
  const annPage = await (await browser.newContext()).newPage();
  await annPage.goto(guests[0].rsvpPath);
  const annComments = annPage.getByRole("region", { name: "Comments" });
  await expect(annComments.getByRole("button", { name: "Cy reacted with ❤️" })).toBeVisible();
  await expect(async () => {
    if (!(await annComments.getByRole("button", { name: "You and Hal Host reacted with 🎉" }).isVisible())) {
      await annComments.getByRole("button", { name: "Hal Host reacted with 🎉" }).click();
    }
    await expect(annComments.getByRole("button", { name: "You and Hal Host reacted with 🎉" })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect.poll(async () => (await reactionsOn()).data?.map((r) => r.name).sort()).toEqual(["Ann", "Cy", "Hal Host"]);
  await annPage.context().close();

  // Cy taps the heart again to take it away.
  await comments.getByRole("button", { name: "You reacted with ❤️" }).click();
  await expect(comments.getByRole("button", { name: /reacted with ❤️/ })).toHaveCount(0);
  await expect.poll(async () => (await reactionsOn()).data?.map((r) => r.emoji)).toEqual(["🎉", "🎉"]);

  // Deleting the comment takes its reactions with it.
  await db.from("event_comments").delete().eq("id", comment.id);
  expect((await reactionsOn()).data).toEqual([]);
});

test("the host shows names only after an RSVP, a guest's public message posts with their answer, and times stay hidden", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { guests } = await createEvent(
    host.id,
    {
      show_guest_list: true,
      allow_comments: true,
      guest_list_groups: ["yes", "no", "invited"],
      guest_list_after_rsvp: true,
      feed_times: false,
    },
    [
      { name: "Ann", email: uniqueEmail("ann"), rsvp_status: "yes" },
      { name: "Ben", email: uniqueEmail("ben"), rsvp_status: "no" },
      { name: "Cy", email: uniqueEmail("cy") },
    ],
  );

  // Cy hasn't answered, so the guest list shows only counts. Cy has the
  // invitation, so Cy counts as invited.
  await page.goto(guests[2].rsvpPath);
  const whoIsComing = page.getByRole("region", { name: "Guest list" });
  await expect(whoIsComing.getByText("1 going · 1 can't go · 1 invited")).toBeVisible();
  await expect(whoIsComing.getByText("RSVP to see who's coming.")).toBeVisible();
  await expect(whoIsComing.getByText("Ann")).toHaveCount(0);
  const comments = page.getByRole("region", { name: "Comments" });
  await expect(comments.getByText(/Ann is going/)).toHaveCount(0);

  // Cy RSVPs with a message for everyone.
  await expect(async () => {
    await page.getByRole("button", { name: "Going" }).click();
    await expect(page.getByRole("button", { name: "Going" })).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();
  await page.getByRole("textbox", { name: "Message" }).fill("Congrats! Can't wait.");
  await expect(page.getByRole("button", { name: "Who sees your message: Guests and hosts" })).toBeVisible();
  await page.getByRole("button", { name: "Send RSVP" }).click();
  await expect(page.getByRole("heading", { name: "You're going" })).toBeVisible();

  // Now the names show, Ben's "can't go" among them. The message is in the
  // comments with Cy's answer, and Ann's answer is a line of its own.
  await page.reload();
  await expect(whoIsComing.getByText("Ann")).toBeVisible();
  await expect(whoIsComing.getByText("Ben")).toBeVisible();
  await expect(comments.getByText("Congrats! Can't wait.")).toBeVisible();
  await expect(comments.getByText("Going", { exact: true })).toBeVisible();
  await expect(comments.getByText(/Ann is going/)).toBeVisible();
  await expect(comments.locator("time")).toHaveCount(0);

  const { data: saved } = await db.from("event_comments").select("body, rsvp_status").eq("guest_id", guests[2].id);
  expect(saved).toEqual([{ body: "Congrats! Can't wait.", rsvp_status: "yes" }]);
  const { data: cy } = await db.from("event_guests").select("rsvp_note").eq("id", guests[2].id).single();
  expect(cy?.rsvp_note).toBeNull();
});

test("Text invitations walks through guests with a number and marks only the ones the host sent", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event, guests } = await createEvent(host.id, {}, [
    { name: "Ann", email: null },
    { name: "Ben", email: null },
  ]);
  await db.from("event_guests").update({ phone: "4155550134" }).eq("id", guests[0].id);
  await db.from("event_guests").update({ phone: "4155550135" }).eq("id", guests[1].id);

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  const dialog = page.getByRole("dialog", { name: "Text invitations" });
  // A click that lands before the page's scripts have loaded does nothing, so it's tried again.
  await expect(async () => {
    await page.getByRole("button", { name: "Text 2" }).click();
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  // Both guests were added at the same moment, so either can come first.
  const shownFirst = dialog.getByText(/^(Ann|Ben)$/);
  await expect(shownFirst).toBeVisible();
  const [sent, skipped] = (await shownFirst.textContent()) === "Ann" ? ["Ann", "Ben"] : ["Ben", "Ann"];
  const phones: Record<string, string> = { Ann: "4155550134", Ben: "4155550135" };
  const open = dialog.getByRole("link", { name: "Open Messages" });
  await expect(open).toHaveAttribute("href", new RegExp(`^sms:${phones[sent]}&body=.*%3Fg%3D`));
  // An sms: link leaves the page in a real browser. Here only its click handler matters.
  await open.evaluate((a) => a.addEventListener("click", (e) => e.preventDefault(), { once: true }));
  await open.click();
  await dialog.getByRole("button", { name: "Sent" }).click();
  await expect(dialog.getByText(skipped, { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Skip" }).click();
  await expect(dialog.getByText("Done. 1 guest marked as invited.")).toBeVisible();

  const { data: saved } = await db.from("event_guests").select("name, invited_at").eq("event_id", event.id);
  expect(Object.fromEntries((saved ?? []).map((g) => [g.name, Boolean(g.invited_at)]))).toEqual({
    [sent]: true,
    [skipped]: false,
  });
});

test("co-hosts get the RSVP email too", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const coHost = await createAccount("Cora Cohost");
  const { event, guests } = await createEvent(host.id, { email_host_on_rsvp: true }, [
    { name: "Ann", email: uniqueEmail("ann") },
  ]);
  await db.from("event_hosts").insert({ event_id: event.id, user_id: coHost.id });

  await answer(page, guests[0].rsvpPath, "Going");
  await expect(page.getByRole("heading", { name: "You're going" })).toBeVisible();
  await waitForEmail(host.email, `Ann is going to ${event.title}`);
  await waitForEmail(coHost.email, `Ann is going to ${event.title}`);
});
