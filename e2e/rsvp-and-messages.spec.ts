// RSVP questions and messages to guests (issue #100): a wedding asks each
// person's meal and the plus-ones' names, the host messages everyone going,
// after a new time the host chooses whom to email, and the day before,
// everyone going gets a reminder.

import { createHmac, randomUUID } from "node:crypto";
import { expect, test, type Page } from "./test";
import { chooseOption, confirmSend, createAccount, CRON_SECRET, db, newMessage, RESEND_WEBHOOK_SECRET, saveEventEdits, signIn, uniqueEmail, uniqueId, waitForReact, openComposer, sendFromComposer } from "./fixtures";
import { emailsTo, linkCalled, waitForEmail } from "./mailbox";
import { dateIn, MESSAGE_AUDIENCES, nextDate } from "../src/lib/event-updates";

const WEDDING_QUESTIONS = [
  { id: "meal", kind: "meal", label: "Meal choice", required: true, options: ["Chicken", "Fish", "Vegetarian"] },
  { id: "plus_ones", kind: "plus_ones", label: "Who's coming with you?", required: true, options: [] },
  { id: "diet", kind: "diet", label: "Allergies or dietary needs", required: false, options: [] },
];

type GuestRow = { name: string; email: string | null; rsvp_status?: string; party_size?: number; invited_at?: string | null; responded_at?: string };

/** An event hosted by the given account, with these guests. Each comes back with their RSVP link. */
async function createEvent(hostId: string, fields: Record<string, unknown>, guests: GuestRow[]) {
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: hostId, slug: `e2e-event-${id}`, title: `Alex & Sam's Wedding ${id}`, event_type: "wedding", ...fields })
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
        responded_at: (g.rsvp_status ?? "pending") === "pending" ? null : (g.responded_at ?? now),
        party_size: g.rsvp_status === "no" ? 0 : (g.party_size ?? 1),
        invited_at: g.invited_at ?? null,
      })),
    )
    .select("id, name, email, token");
  if (guestError) throw guestError;
  return { event, guests: saved.map((g) => ({ ...g, rsvpPath: `/e/${event.slug}?g=${g.token}` })) };
}

async function openRsvp(page: Page, path: string, answer: string) {
  await page.goto(path);
  await expect(async () => {
    await page.getByRole("button", { name: answer }).click();
    await expect(page.getByRole("button", { name: answer })).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();
}

test("a wedding RSVP asks each person's meal, someone added becomes a guest, and the host sees the answers", async ({ page, browser }) => {
  const host = await createAccount("Hal Host");
  const annEmail = uniqueEmail("ann");
  const samEmail = uniqueEmail("sam");
  const { event, guests } = await createEvent(
    host.id,
    { max_party_size: 2, rsvp_questions: WEDDING_QUESTIONS },
    [{ name: "Ann", email: annEmail }],
  );

  await openRsvp(page, guests[0].rsvpPath, "Going");
  await page.getByRole("button", { name: "Add a person" }).click();
  // Required answers are checked before anything is sent.
  await page.getByRole("button", { name: "Send RSVP" }).click();
  await expect(page.getByRole("alert").filter({ hasText: 'Choose "Meal choice" for you.' })).toBeVisible();

  // Someone Ann adds is a guest in her family, with their own email.
  await page.getByRole("textbox", { name: "Name of Ann's guest" }).fill("Sam");
  await page.getByRole("textbox", { name: "Email for Sam" }).fill(samEmail);
  await page.getByRole("group", { name: "Meal choice, for you" }).getByRole("button", { name: "Fish" }).click();
  await page.getByRole("group", { name: "Meal choice, for Sam" }).getByRole("button", { name: "Chicken" }).click();
  await page.getByLabel("Allergies or dietary needs").fill("No nuts");
  await page.getByRole("button", { name: "Send RSVP" }).click();

  await expect(page.getByRole("heading", { name: "You're going" })).toBeVisible();
  // Each person's meal is a chip with their name.
  await expect(page.getByRole("listitem").filter({ hasText: "You Fish" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Sam Chicken" })).toBeVisible();
  const { data: rows } = await db
    .from("event_guests")
    .select("id, name, email, answers, household_id, added_by_guest")
    .eq("event_id", event.id)
    .order("created_at");
  expect(rows?.map((r) => [r.name, r.email, r.answers])).toEqual([
    ["Ann", annEmail, { meal: ["Fish"], diet: "No nuts" }],
    ["Sam", samEmail, { meal: ["Chicken"], diet: "No nuts" }],
  ]);
  expect(rows![1].household_id).toBe(guests[0].id);
  expect(rows![1].added_by_guest).toBe(true);

  // Each of them hears what was saved for them.
  const confirmation = await waitForEmail(annEmail, `You're going to ${event.title}`);
  expect(confirmation.html).toContain("Your answers:");
  expect(linkCalled(confirmation, "See the invitation")).toContain(`/e/${event.slug}?g=${guests[0].token}`);
  expect(confirmation.html).toContain("Fish");
  const toSam = await waitForEmail(samEmail, `You're going to ${event.title}`);
  expect(toSam.html).toContain("Chicken");
  const notice = await waitForEmail(host.email, `Ann is going to ${event.title}`);
  expect(linkCalled(notice, "See your guest list")).toContain(`/dashboard/events/${event.id}`);
  expect(notice.html).toContain("Fish");
  expect(notice.html).toContain("Chicken");

  // The host sees the meal counts, and each of them on the guest list.
  const hostPage = await (await browser.newContext()).newPage();
  await signIn(hostPage, host);
  await hostPage.goto(`/dashboard/events/${event.id}?tab=guests`);
  const responses = hostPage.getByRole("region", { name: "Responses" });
  await expect(responses.getByRole("heading", { name: "Meal choice" })).toBeVisible();
  await expect(responses.getByRole("button", { name: /^Chicken/ })).toContainText("1");
  await expect(responses.getByRole("button", { name: /^Vegetarian/ })).toContainText("0");
  await expect(hostPage.getByRole("button", { name: "See Sam" })).toBeVisible();
  await expect(hostPage.getByRole("table").getByText(samEmail)).toBeVisible();
  await hostPage.context().close();

  // Ann sees Sam's email on her own link, and can take it away.
  await page.reload();
  // With answers to edit, the pencil opens a menu.
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByRole("menuitem", { name: "Change RSVP" }).click();
  await expect(page.getByRole("textbox", { name: "Email for Sam" })).toHaveValue(samEmail);
  await page.getByRole("textbox", { name: "Email for Sam" }).fill("");
  await page.getByRole("button", { name: "Send RSVP" }).click();
  await expect(page.getByRole("heading", { name: "You're going" })).toBeVisible();
  await expect
    .poll(async () => (await db.from("event_guests").select("email").eq("id", rows![1].id).single()).data?.email)
    .toBeNull();
});

test("the host adds a question of their own, and guests must answer it", async ({ page, browser }) => {
  const host = await createAccount("Hal Host");
  const { event, guests } = await createEvent(host.id, { event_type: "birthday", max_party_size: 1 }, [
    { name: "Ann", email: uniqueEmail("ann") },
  ]);

  const hostPage = await (await browser.newContext()).newPage();
  await signIn(hostPage, host);
  await hostPage.goto(`/dashboard/events/${event.id}/edit`);
  await expect(async () => {
    await hostPage.getByRole("button", { name: "Short answer", exact: true }).click();
    await expect(hostPage.getByRole("textbox", { name: "Question", exact: true })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await hostPage.getByRole("textbox", { name: "Question", exact: true }).fill("What song gets you dancing?");
  await hostPage.getByRole("checkbox", { name: "Guests must answer" }).click({ force: true });
  await saveEventEdits(hostPage);
  await hostPage.waitForURL(`**/dashboard/events/${event.id}?tab=settings`);
  const { data: saved } = await db.from("events").select("rsvp_questions").eq("id", event.id).single();
  expect(saved?.rsvp_questions).toMatchObject([
    { kind: "text", type: "text", per: "party", label: "What song gets you dancing?", required: true },
  ]);
  await hostPage.context().close();

  await openRsvp(page, guests[0].rsvpPath, "Going");
  await page.getByRole("button", { name: "Send RSVP" }).click();
  await expect(page.getByRole("alert").filter({ hasText: 'Answer "What song gets you dancing?".' })).toBeVisible();
  await page.getByLabel("What song gets you dancing?").fill("September");
  await page.getByRole("button", { name: "Send RSVP" }).click();
  // The answered card shows the question as a label over the answer.
  await expect(page.getByRole("term").filter({ hasText: "What song gets you dancing?" })).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: /^September$/ })).toBeVisible();
});

test("a guest answers a question the host added after they RSVP'd, and changes a meal, without a new RSVP", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const song = { id: "song", kind: "text", label: "Song request", required: true, options: [] };
  const { event, guests } = await createEvent(
    host.id,
    { max_party_size: 2, rsvp_questions: [...WEDDING_QUESTIONS, song] },
    [{ name: "Ann", email: uniqueEmail("ann"), rsvp_status: "yes" }],
  );
  // Ann answered for herself and Sam before the host added the song request,
  // the way RSVPs were saved before each person was a guest. Opening her link
  // makes Sam a guest in her family (src/lib/household-split.ts).
  await db
    .from("event_guests")
    .update({ party_size: 2, answers: { meal: ["Fish", "Chicken"], plus_ones: ["Sam"] } })
    .eq("id", guests[0].id);

  await page.goto(guests[0].rsvpPath);
  await expect(page.getByRole("heading", { name: "You're going" })).toBeVisible();
  // Each person's meal is a chip with their name.
  await expect(page.getByRole("listitem").filter({ hasText: "You Fish" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Sam Chicken" })).toBeVisible();
  const { data: before } = await db.from("event_guests").select("responded_at").eq("id", guests[0].id).single();
  const hostEmailsBefore = (await emailsTo(host.email)).length;
  await waitForReact(page.getByRole("button", { name: "Answer 1 question" }));
  await page.getByRole("button", { name: "Answer 1 question" }).click();
  // Ann has no account, so the form asks her to agree to the terms.
  await expect(page.getByText("By sending this, you agree to our terms of use.")).toBeVisible();
  // Saving checks the required answer first.
  await page.getByRole("button", { name: "Save answers" }).click();
  await expect(page.getByRole("alert").filter({ hasText: 'Answer "Song request".' })).toBeVisible();
  await page.getByRole("textbox", { name: "Song request" }).fill("September");
  await page.getByRole("group", { name: "Meal choice, for Sam" }).getByRole("button", { name: "Vegetarian" }).click();
  await page.getByRole("button", { name: "Save answers" }).click();

  // Each person's meal is a chip with their name.
  await expect(page.getByRole("listitem").filter({ hasText: "You Fish" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Sam Vegetarian" })).toBeVisible();
  await expect(page.getByText("September")).toBeVisible();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Edit answers" })).toBeVisible();
  await page.keyboard.press("Escape");
  const { data: saved } = await db
    .from("event_guests")
    .select("name, answers, rsvp_status, responded_at")
    .eq("event_id", event.id)
    .order("created_at");
  expect(saved?.map((g) => [g.name, g.answers, g.rsvp_status])).toEqual([
    ["Ann", { meal: ["Fish"], song: "September" }, "yes"],
    ["Sam", { meal: ["Vegetarian"], song: "September" }, "yes"],
  ]);
  expect(saved![0].responded_at).toBe(before?.responded_at);

  // It's not a new RSVP, so nobody is emailed. The host reads it on the guest list.
  await page.reload();
  // Each person's meal is a chip with their name.
  await expect(page.getByRole("listitem").filter({ hasText: "You Fish" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Sam Vegetarian" })).toBeVisible();
  expect(await emailsTo(host.email)).toHaveLength(hostEmailsBefore);
});

/** A birthday at 2 PM in the park, with a guest for each answer, all sent the invitation, and one who wasn't. */
async function createInvitedBirthday() {
  const host = await createAccount("Hal Host");
  const emails = { yes: uniqueEmail("yes"), maybe: uniqueEmail("maybe"), invited: uniqueEmail("invited"), no: uniqueEmail("no"), notSent: uniqueEmail("notsent") };
  const invitedAt = new Date().toISOString();
  const { event, guests } = await createEvent(
    host.id,
    {
      event_type: "birthday",
      event_date: "2027-03-14",
      start_time: "14:00",
      time_zone: "America/Los_Angeles",
      location_name: "The park",
    },
    [
      { name: "Yes", email: emails.yes, rsvp_status: "yes", invited_at: invitedAt },
      { name: "Maybe", email: emails.maybe, rsvp_status: "maybe", invited_at: invitedAt },
      { name: "Invited", email: emails.invited, invited_at: invitedAt },
      { name: "No", email: emails.no, rsvp_status: "no", invited_at: invitedAt },
      { name: "Not sent", email: emails.notSent },
    ],
  );
  return { host, emails, event, guests };
}

/** How many change lines are on the invitation. */
async function changeCount(eventId: string) {
  return (await db.from("event_messages").select("id", { count: "exact", head: true }).eq("event_id", eventId).eq("kind", "change")).count;
}

test("after a new time, the host emails the guests who might come", async ({ page }) => {
  const { host, emails, event, guests } = await createInvitedBirthday();

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}/edit`);
  await waitForReact(page.getByRole("button", { name: "Save changes" }));
  await page.getByLabel("Starts").fill("15:30");
  await saveEventEdits(page);

  // Saving emails nobody. The page asks first, starting on everyone who might come.
  const dialog = page.getByRole("dialog", { name: "Tell guests about the new time?" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("radio", { name: /Going, maybe and no answer yet/ })).toBeChecked();
  await page.waitForTimeout(1000);
  expect((await emailsTo(emails.yes)).map((e) => e.subject)).not.toContain(`New time: ${event.title}`);
  // The email shows beside the choices, with the new time and the old one.
  const changeEmail = dialog.frameLocator('iframe[title="Email preview"]');
  await expect(changeEmail.getByText("(was 2 PM", { exact: false })).toBeVisible();
  await dialog.getByRole("button", { name: "Send to 3 guests" }).click();
  await confirmSend(page);
  await page.waitForURL(`**/dashboard/events/${event.id}?tab=settings`);

  const subject = `New time: ${event.title}`;
  for (const to of [emails.yes, emails.maybe, emails.invited]) {
    const email = await waitForEmail(to, subject);
    expect(email.html).toContain("3:30 PM");
    expect(email.html).toContain("was 2 PM");
    expect(email.replyTo).toEqual([host.email]);
  }
  for (const to of [emails.no, emails.notSent]) {
    expect((await emailsTo(to)).map((e) => e.subject)).not.toContain(subject);
  }
  // The Messages tab lists it with the messages sent.
  await page.getByRole("navigation", { name: "Event" }).getByRole("link", { name: "Messages" }).click();
  await expect(page.getByText("Sent by Regibee when the details changed")).toBeVisible();
  // And the invitation says what changed to a guest who answered before it,
  // for guests without email (#129). The plain link just shows the new time.
  await page.goto(guests[0].rsvpPath);
  const updates = page.getByRole("region", { name: "Updates from the host" });
  await expect(updates.getByText(/^New time\. It's now Sunday, March 14, 2027, 3:30/)).toBeVisible();
  await page.goto(`/e/${event.slug}`);
  await expect(page.getByRole("heading", { name: event.title })).toBeVisible();
  await expect(updates).toBeHidden();
});

test("after a new place, the host can email everyone invited", async ({ page }) => {
  const { host, emails, event } = await createInvitedBirthday();

  await signIn(page, host);
  // Everyone invited includes the guest who said no, but not one never sent the invitation.
  await page.goto(`/dashboard/events/${event.id}/edit`);
  await waitForReact(page.getByRole("button", { name: "Save changes" }));
  await page.getByRole("combobox", { name: "Place", exact: true }).fill("The park by the lake");
  await saveEventEdits(page);
  const placeDialog = page.getByRole("dialog", { name: "Tell guests about the new place?" });
  await placeDialog.getByRole("radio", { name: /Everyone invited/ }).check();
  await placeDialog.getByRole("button", { name: "Send to 4 guests" }).click();
  await confirmSend(page);
  await page.waitForURL(`**/dashboard/events/${event.id}?tab=settings`);
  await waitForEmail(emails.no, `New place: ${event.title}`);
  expect((await emailsTo(emails.notSent)).map((e) => e.subject)).not.toContain(`New place: ${event.title}`);
  expect(await changeCount(event.id)).toBe(1);
});

test("after a new place, the host can choose not to email guests", async ({ page }) => {
  const { host, emails, event } = await createInvitedBirthday();

  await signIn(page, host);
  // Don't send: a small fix emails nobody and posts nothing.
  await page.goto(`/dashboard/events/${event.id}/edit`);
  await waitForReact(page.getByRole("button", { name: "Save changes" }));
  await page.getByRole("combobox", { name: "Place", exact: true }).fill("The park, north side");
  await saveEventEdits(page);
  await page.getByRole("dialog", { name: "Tell guests about the new place?" }).getByRole("button", { name: "Don't send" }).click();
  await page.waitForURL(`**/dashboard/events/${event.id}?tab=settings`);
  await page.waitForTimeout(3000);
  expect((await emailsTo(emails.yes)).map((e) => e.subject)).not.toContain(`New place: ${event.title}`);
  expect(await changeCount(event.id)).toBe(0);
});

test("the host messages everyone going, and replies go to the host", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const yes = uniqueEmail("yes");
  const maybe = uniqueEmail("maybe");
  const { event } = await createEvent(host.id, { event_type: "birthday" }, [
    { name: "Yes", email: yes, rsvp_status: "yes" },
    { name: "Maybe", email: maybe, rsvp_status: "maybe" },
  ]);

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const dialog = await newMessage(page, "Message");
  await expect(dialog.getByRole("button", { name: /Send to$/ })).toContainText(MESSAGE_AUDIENCES.going.label);
  await dialog.getByRole("textbox", { name: "Message" }).fill("Parking is behind the building.");
  await dialog.getByRole("button", { name: "Send message to 1 guest" }).click();
  await confirmSend(page);
  await expect(dialog).toBeHidden();

  const email = await waitForEmail(yes, `About ${event.title}`);
  expect(email.html).toContain("Parking is behind the building.");
  expect(linkCalled(email, "See the invitation")).toContain(`/e/${event.slug}?g=`);
  expect(email.replyTo).toEqual([host.email]);
  expect(email.from).toBe("Hal Host via Regibee <regibee@invites.regibee.com>");
  expect((await emailsTo(maybe)).map((e) => e.subject)).not.toContain(`About ${event.title}`);
  await expect(page.getByText(`About ${event.title}`)).toBeVisible();

  // It's on the invitation too, for anyone with the link (#129).
  await page.goto(`/e/${event.slug}`);
  const updates = page.getByRole("region", { name: "Updates from the host" });
  await expect(updates.getByText(`About ${event.title}`)).toBeVisible();
  await expect(updates.getByText("Parking is behind the building.")).toBeVisible();
});

test("with nobody to email, the host's message is posted on the invitation", async ({ page }) => {
  const host = await createAccount("Hal Host");
  // The host texted this guest the link, so there's no email address.
  const { event, guests } = await createEvent(host.id, { event_type: "baby_shower" }, [
    { name: "Texted", email: null, rsvp_status: "yes" },
  ]);

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const dialog = await newMessage(page, "Message");
  await dialog.getByRole("textbox", { name: "Message" }).fill("Come in through the side gate.");
  await dialog.getByRole("button", { name: "Post on the invitation" }).click();
  await confirmSend(page);
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Everyone going: Nobody by email")).toBeVisible();

  // The guest opens the link they were texted.
  await page.goto(guests[0].rsvpPath);
  const updates = page.getByRole("region", { name: "Updates from the host" });
  await expect(updates.getByText("Come in through the side gate.")).toBeVisible();
});

test("the host edits an update's words, then deletes it", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event, guests } = await createEvent(host.id, { event_type: "baby_shower" }, [
    { name: "Texted", email: null, rsvp_status: "yes" },
  ]);
  const { error } = await db.from("event_messages").insert({
    event_id: event.id,
    sent_by: host.id,
    kind: "message",
    audience: "going",
    subject: "Parking",
    body: "Parking is behind the building.",
    recipients: 0,
  });
  if (error) throw error;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  // The "…" menu is a dialog too while it closes, so name the one wanted.
  const dialog = page.getByRole("dialog", { name: "Edit message" });
  await expect(async () => {
    await page.getByRole("button", { name: 'More actions for "Parking"' }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click({ timeout: 1000 });
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  await dialog.getByRole("textbox", { name: "Subject" }).fill("Where to park");
  await dialog.getByRole("textbox", { name: "Message" }).fill("Park on Rose Street.");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Where to park")).toBeVisible();

  // The guest sees the new words.
  await page.goto(guests[0].rsvpPath);
  const updates = page.getByRole("region", { name: "Updates from the host" });
  await expect(updates.getByText("Where to park")).toBeVisible();
  await expect(updates.getByText("Park on Rose Street.")).toBeVisible();
  await expect(page.getByText("Parking is behind the building.")).toBeHidden();

  // Deleting takes it off the invitation and the host's page.
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const confirm = page.getByRole("dialog", { name: "Delete this message?" });
  await expect(async () => {
    await page.getByRole("button", { name: 'More actions for "Where to park"' }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click({ timeout: 1000 });
    await expect(confirm).toBeVisible({ timeout: 1000 });
  }).toPass();
  await confirm.getByRole("button", { name: "Delete message" }).click();
  await expect(confirm).toBeHidden();
  await expect(page.getByText("Where to park")).toBeHidden();
  await page.goto(guests[0].rsvpPath);
  await expect(page.getByRole("heading", { name: event.title })).toBeVisible();
  await expect(page.getByRole("region", { name: "Updates from the host" })).toBeHidden();
  // The row stays, so it still counts toward the day's messages.
  const { data: rows } = await db.from("event_messages").select("removed_at").eq("event_id", event.id);
  expect(rows).toHaveLength(1);
  expect(rows![0].removed_at).not.toBeNull();
});

test("only a guest who answered before a new time sees it as an update", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const hour = 60 * 60 * 1000;
  const ago = (hours: number) => new Date(Date.now() - hours * hour).toISOString();
  const { event, guests } = await createEvent(host.id, { event_type: "birthday" }, [
    { name: "Early", email: uniqueEmail("early"), invited_at: ago(48), rsvp_status: "yes", responded_at: ago(40) },
    { name: "Late", email: uniqueEmail("late"), invited_at: ago(1), rsvp_status: "yes", responded_at: ago(1) },
    { name: "Waiting", email: uniqueEmail("waiting"), invited_at: ago(48) },
  ]);
  const posted = new Date(Date.now() - 24 * hour).toISOString();
  const { error } = await db.from("event_messages").insert([
    {
      event_id: event.id,
      sent_by: host.id,
      kind: "change",
      audience: "not_declined",
      subject: `New time: ${event.title}`,
      body: "New time. It's now 3:30 PM.",
      recipients: 1,
      created_at: posted,
    },
    {
      event_id: event.id,
      sent_by: host.id,
      kind: "message",
      audience: "going",
      subject: "Parking",
      body: "Parking is behind the building.",
      recipients: 0,
      created_at: posted,
    },
  ]);
  if (error) throw error;

  const updates = page.getByRole("region", { name: "Updates from the host" });
  await page.goto(guests[0].rsvpPath);
  await expect(updates.getByText("New time. It's now 3:30 PM.")).toBeVisible();
  await expect(updates.getByText("Parking is behind the building.")).toBeVisible();

  // The later guest answered after the new time, and the guest who hasn't
  // answered only needs the details as they are. The host's message still shows.
  for (const guest of [guests[1], guests[2]]) {
    await page.goto(guest.rsvpPath);
    await expect(updates.getByText("Parking is behind the building.")).toBeVisible();
    await expect(updates.getByText("New time. It's now 3:30 PM.")).toBeHidden();
  }

  // The plain link shows the host's message, not the change.
  await page.goto(`/e/${event.slug}`);
  await expect(updates.getByText("Parking is behind the building.")).toBeVisible();
  await expect(updates.getByText("New time. It's now 3:30 PM.")).toBeHidden();

  // Back on their link, the early guest has seen both: they fold away.
  await page.goto(guests[0].rsvpPath);
  await expect(updates.getByText("Parking is behind the building.")).toBeHidden();
  await updates.getByText("2 earlier updates").click();
  await expect(updates.getByText("Parking is behind the building.")).toBeVisible();
});

test("the day before, everyone going, maybe or yet to reply gets one reminder", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const tomorrow = nextDate(dateIn("America/Los_Angeles"));
  const yes = uniqueEmail("yes");
  const maybe = uniqueEmail("maybe");
  const pending = uniqueEmail("pending");
  const notInvited = uniqueEmail("not-invited");
  const { event } = await createEvent(
    host.id,
    { event_type: "birthday", event_date: tomorrow, start_time: "14:00", time_zone: "America/Los_Angeles", location_name: "The park" },
    [
      { name: "Yes", email: yes, rsvp_status: "yes", party_size: 2 },
      { name: "Maybe", email: maybe, rsvp_status: "maybe" },
      { name: "Pending", email: pending, invited_at: daysAgo(5) },
      { name: "Not invited", email: notInvited },
    ],
  );
  // RSVPs have closed for this one, so only the guest who's going hears.
  const late = uniqueEmail("late");
  await createEvent(
    host.id,
    { event_type: "birthday", event_date: tomorrow, time_zone: "America/Los_Angeles", rsvp_by: daysAgo(3).slice(0, 10) },
    [{ name: "Late", email: late, invited_at: daysAgo(9) }],
  );
  // This host has it go two days before.
  const early = uniqueEmail("early");
  const { event: later } = await createEvent(
    host.id,
    { event_type: "birthday", event_date: nextDate(tomorrow), time_zone: "America/Los_Angeles", day_before_days: 2 },
    [{ name: "Early", email: early, rsvp_status: "yes" }],
  );
  // Another event tomorrow whose host turned the reminder off.
  const offEmail = uniqueEmail("off");
  await createEvent(
    host.id,
    { event_type: "birthday", event_date: tomorrow, time_zone: "America/Los_Angeles", remind_day_before: false },
    [{ name: "Off", email: offEmail, rsvp_status: "yes" }],
  );

  expect((await page.request.get("/api/cron/event-reminders")).status()).toBe(401);
  const run = () =>
    page.request.get("/api/cron/event-reminders", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  const first = await run();
  expect(first.status()).toBe(200);

  const reminder = await waitForEmail(yes, `Reminder: ${event.title} is tomorrow`);
  expect(reminder.html).toContain("is tomorrow");
  expect(reminder.html).toContain("The park");
  expect(reminder.replyTo).toEqual([host.email]);
  expect(reminder.html).toContain("You RSVP'd <strong>Going</strong> for <strong>2</strong> people.");
  expect(reminder.html).toContain("/api/event-card/");
  expect(reminder.html).toContain("Need to make changes?");
  expect((await waitForEmail(maybe, `Reminder: ${event.title} is tomorrow`)).html).toContain("You RSVP'd <strong>Maybe</strong>");
  expect((await waitForEmail(pending, `Reminder: ${event.title} is tomorrow`)).html).toContain("You haven't RSVP'd.");
  const twoDays = await waitForEmail(early, `Reminder: ${later.title} is in 2 days`);
  expect(twoDays.html).toContain("is in 2 days");
  expect(await emailsTo(notInvited)).toHaveLength(0);
  expect(await emailsTo(late)).toHaveLength(0);
  expect(await emailsTo(offEmail)).toHaveLength(0);

  // Running again sends nothing new.
  await run();
  expect((await emailsTo(yes)).filter((e) => e.subject === `Reminder: ${event.title} is tomorrow`)).toHaveLength(1);
});

test("a wedding from the New button starts with meal and diet questions", async ({ page }) => {
  const host = await createAccount("Hal Host");
  await signIn(page, host);
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "New", exact: true }).click();
  await expect(async () => {
    await page.getByRole("button", { name: "Wedding", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Or plan an event" })).toBeHidden({ timeout: 1000 });
  }).toPass();
  await page.getByLabel("Your names").fill("Alex & Sam");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  // Gifts are optional: skipping makes the event with nothing about gifts.
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await page.getByRole("button", { name: "Make the event" }).click();
  await page.waitForURL(/\/dashboard\/events\/[0-9a-f-]{36}$/);
  const eventId = page.url().split("/dashboard/events/")[1];
  const { data } = await db.from("events").select("rsvp_questions, remind_day_before").eq("id", eventId).single();
  expect(data?.remind_day_before).toBe(true);
  expect((data?.rsvp_questions as { id: string; required: boolean }[]).map((q) => [q.id, q.required])).toEqual([
    ["meal", true],
    ["diet", false],
  ]);
});

test("deleting an event emails the guests who were invited and haven't said no", async ({ page }) => {
  const host = await createAccount("Alex Host");
  const invited = uniqueEmail("invited");
  const going = uniqueEmail("going");
  const declined = uniqueEmail("declined");
  const notInvited = uniqueEmail("not-invited");
  const sent = new Date().toISOString();
  const { event } = await createEvent(
    host.id,
    { event_date: nextDate(nextDate(dateIn(null))), rsvp_by: null },
    [
      { name: "Invited", email: invited, invited_at: sent },
      { name: "Going", email: going, rsvp_status: "yes", invited_at: sent },
      { name: "Declined", email: declined, rsvp_status: "no", invited_at: sent },
      { name: "Not invited", email: notInvited },
    ],
  );

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}`);
  // A click before React takes over the page does nothing.
  const moreActions = page.getByRole("button", { name: "More actions" }).first();
  await waitForReact(moreActions);
  await moreActions.click();
  await page.getByRole("menuitem", { name: "Delete event" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete this event?" });
  await expect(dialog).toContainText("The 2 guests you invited get an email saying it's cancelled.");
  await dialog.getByLabel("Type “I want to delete this event” to confirm").fill("I want to delete this event");
  await dialog.getByRole("button", { name: "Delete event" }).click();
  await page.waitForURL(/\/dashboard\/events$/);

  const cancelled = await waitForEmail(invited, `Cancelled: ${event.title}`);
  expect(cancelled.html).toContain("is cancelled");
  expect(cancelled.replyTo).toEqual([host.email]);
  await waitForEmail(going, `Cancelled: ${event.title}`);
  expect(await emailsTo(declined)).toHaveLength(0);
  expect(await emailsTo(notInvited)).toHaveLength(0);
});

test("guests who haven't replied get one reminder 3 days before the reply-by date", async ({ page }) => {
  const host = await createAccount("Alex Host");
  const pending = uniqueEmail("pending");
  const replied = uniqueEmail("replied");
  const today = dateIn(null);
  const replyBy = nextDate(nextDate(nextDate(today)));
  const sent = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
  const { event } = await createEvent(
    host.id,
    { event_date: nextDate(replyBy), rsvp_by: replyBy, remind_day_before: false },
    [
      { name: "Pending", email: pending, invited_at: sent },
      { name: "Replied", email: replied, rsvp_status: "yes", invited_at: sent },
    ],
  );

  const run = () =>
    page.request.get("/api/cron/event-reminders", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  expect((await run()).status()).toBe(200);

  const reminder = await waitForEmail(pending, `Reminder: will you be at ${event.title}?`);
  expect(reminder.html).toContain("Reminder from");
  expect(reminder.html).toContain("This is a reminder to please RSVP for");
  expect(reminder.replyTo).toEqual([host.email]);
  expect(await emailsTo(replied)).toHaveLength(0);

  // Running again sends nothing new.
  await run();
  await new Promise((resolve) => setTimeout(resolve, 1500));
  expect(await emailsTo(pending)).toHaveLength(1);
});

test("the hourly job sends a refused reminder again, only to the guests who missed it", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const tomorrow = nextDate(dateIn("America/Los_Angeles"));
  const missed = uniqueEmail("missed");
  const reached = uniqueEmail("reached");
  const { event, guests } = await createEvent(
    host.id,
    // The daily job already ran for this date.
    { event_type: "birthday", event_date: tomorrow, time_zone: "America/Los_Angeles", reminded_for: tomorrow },
    [
      { name: "Missed", email: missed, rsvp_status: "yes" },
      { name: "Reached", email: reached, rsvp_status: "yes" },
    ],
  );
  // An RSVP reminder for a reply-by date the host has moved since.
  const pending = uniqueEmail("pending");
  const replyBy = nextDate(nextDate(dateIn(null)));
  const { event: moved, guests: movedGuests } = await createEvent(
    host.id,
    { event_date: nextDate(nextDate(nextDate(replyBy))), rsvp_by: nextDate(nextDate(replyBy)), remind_day_before: false },
    [{ name: "Pending", email: pending, invited_at: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString() }],
  );
  const { error } = await db.from("event_reminder_retries").insert([
    { event_id: event.id, kind: "day_before", for_date: tomorrow, guest_ids: [guests[0].id] },
    { event_id: moved.id, kind: "rsvp", for_date: replyBy, guest_ids: [movedGuests[0].id] },
  ]);
  if (error) throw error;

  const run = () => page.request.get("/api/cron/gift-holds", { headers: { authorization: `Bearer ${CRON_SECRET}` } });
  expect((await run()).status()).toBe(200);
  await waitForEmail(missed, `Reminder: ${event.title} is tomorrow`);

  // Both rows are gone, so running again sends nothing new.
  const { data: left } = await db.from("event_reminder_retries").select("kind").in("event_id", [event.id, moved.id]);
  expect(left).toEqual([]);
  await run();
  await new Promise((resolve) => setTimeout(resolve, 1500));
  expect(await emailsTo(missed)).toHaveLength(1);
  expect(await emailsTo(reached)).toHaveLength(0);
  expect(await emailsTo(pending)).toHaveLength(0);
});

// ── Nudging guests who haven't replied ───────────────────────

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();


test("the host messages guests who haven't replied, and it shows only on their own links", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const pending = uniqueEmail("pending");
  const going = uniqueEmail("going");
  const notSent = uniqueEmail("not-sent");
  const { event, guests } = await createEvent(host.id, { event_type: "birthday" }, [
    { name: "Pending", email: pending, invited_at: daysAgo(3) },
    // Texted the link, so no email address.
    { name: "Texted", email: null, invited_at: daysAgo(3) },
    { name: "Going", email: going, rsvp_status: "yes", invited_at: daysAgo(3) },
    // Never sent the invitation: not someone to nudge.
    { name: "Not sent", email: notSent },
  ]);
  const [pendingGuest, textedGuest, goingGuest] = guests;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);
  const dialog = await newMessage(page, "Message");
  await chooseOption(dialog, /Send to$/, `${MESSAGE_AUDIENCES.pending.label} · 2`);
  await expect(dialog).toContainText("1 has no email address. Text them their link instead.");
  await dialog.getByRole("textbox", { name: "Message" }).fill("Hope you can make it!");
  await dialog.getByRole("button", { name: "Send message to 1 guest" }).click();
  await confirmSend(page);
  await expect(dialog).toBeHidden();

  const email = await waitForEmail(pending, `About ${event.title}`);
  expect(email.html).toContain("Hope you can make it!");
  expect(await emailsTo(going)).toHaveLength(0);
  expect(await emailsTo(notSent)).toHaveLength(0);
  // It counts as a reminder, so the automatic one doesn't follow it.
  const { data: nudged } = await db.from("event_guests").select("reminded_at").eq("id", pendingGuest.id).single();
  expect(nudged?.reminded_at).toBeTruthy();

  // The texted guest sees it on their own link. Guests who replied, and the
  // plain link, don't.
  await page.goto(textedGuest.rsvpPath);
  await expect(page.getByRole("region", { name: "Updates from the host" }).getByText("Hope you can make it!")).toBeVisible();
  await page.goto(goingGuest.rsvpPath);
  await expect(page.getByRole("heading", { name: event.title, level: 1 })).toBeVisible();
  await expect(page.getByText("Hope you can make it!")).toHaveCount(0);
  await page.goto(`/e/${event.slug}`);
  await expect(page.getByRole("heading", { name: event.title, level: 1 })).toBeVisible();
  await expect(page.getByText("Hope you can make it!")).toHaveCount(0);
});

test("the host messages one guest from their row", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const fiyero = uniqueEmail("fiyero");
  const glinda = uniqueEmail("glinda");
  const { event, guests } = await createEvent(host.id, { event_type: "birthday" }, [
    { name: "Fiyero", email: fiyero, invited_at: daysAgo(3) },
    { name: "Glinda", email: glinda, invited_at: daysAgo(3) },
  ]);

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  const dialog = page.getByRole("dialog", { name: "Message Fiyero" });
  await expect(async () => {
    await page.getByRole("button", { name: "Message Fiyero" }).click();
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  await dialog.getByRole("textbox", { name: "Message" }).fill("Are you coming Saturday?");
  // The email shows as it's typed.
  const messageEmail = dialog.frameLocator('iframe[title="Email preview"]');
  await expect(messageEmail.getByText("Are you coming Saturday?").last()).toBeVisible();
  await dialog.getByRole("button", { name: "Send" }).click();
  await confirmSend(page);
  await expect(dialog).toBeHidden();
  await page.getByRole("navigation", { name: "Event" }).getByRole("link", { name: "Messages" }).click();
  await expect(page.getByRole("list", { name: "Sent" }).getByText("Fiyero", { exact: true })).toBeVisible();

  const email = await waitForEmail(fiyero, `About ${event.title}`);
  expect(email.html).toContain("Are you coming Saturday?");
  expect(email.replyTo).toEqual([host.email]);
  expect(await emailsTo(glinda)).toHaveLength(0);

  await page.goto(guests[0].rsvpPath);
  await expect(page.getByRole("region", { name: "Updates from the host" }).getByText("Are you coming Saturday?")).toBeVisible();
  await page.goto(guests[1].rsvpPath);
  await expect(page.getByRole("heading", { name: event.title, level: 1 })).toBeVisible();
  await expect(page.getByText("Are you coming Saturday?")).toHaveCount(0);
});

test("the host reminds everyone who hasn't replied, with a note", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const pending = uniqueEmail("pending");
  const replied = uniqueEmail("replied");
  const { event } = await createEvent(host.id, { event_type: "birthday" }, [
    { name: "Pending", email: pending, invited_at: daysAgo(3) },
    { name: "Replied", email: replied, rsvp_status: "yes", invited_at: daysAgo(3) },
  ]);

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  // Three days on, with no date near, it isn't a to-do yet. The "…" menu still has it.
  const menu = page.getByRole("button", { name: "More guest list actions" });
  await waitForReact(menu);
  await expect(page.getByRole("heading", { name: "Needs you" })).toHaveCount(0);
  await menu.click();
  await page.getByRole("menuitem", { name: "Remind guests" }).click();
  await expect(page.getByRole("dialog", { name: "Email guests" })).toBeVisible();
  await sendFromComposer(page, { message: "Food is ordered Friday. Can you come?" });

  const reminder = await waitForEmail(pending, `Reminder: will you be at ${event.title}?`);
  expect(reminder.html).toContain("Food is ordered Friday. Can you come?");
  expect(await emailsTo(replied)).toHaveLength(0);
});

test("a guest opening their own link shows as opened, and the host's own visit doesn't count", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event, guests } = await createEvent(host.id, { event_type: "birthday" }, [
    { name: "Opener", email: uniqueEmail("opener"), invited_at: daysAgo(3) },
    { name: "Waiting", email: uniqueEmail("waiting"), invited_at: daysAgo(3) },
  ]);
  const [opener, waiting] = guests;
  const openedAt = async (id: string) =>
    (await db.from("event_guests").select("first_opened_at").eq("id", id).single()).data?.first_opened_at ?? null;

  // The guest opens the link they were sent, signed out.
  await page.goto(opener.rsvpPath);
  await expect(page.getByRole("heading", { name: event.title, level: 1 })).toBeVisible();
  await expect.poll(() => openedAt(opener.id)).toBeTruthy();

  // The host checks the other guest's link: that isn't the guest opening it.
  await signIn(page, host);
  await page.goto(waiting.rsvpPath);
  await expect(page.getByRole("heading", { name: event.title, level: 1 })).toBeVisible();
  await new Promise((resolve) => setTimeout(resolve, 1500));
  expect(await openedAt(waiting.id)).toBeNull();

  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  const noReply = page.getByRole("button", { name: "No reply (2)" });
  await waitForReact(noReply);
  await noReply.click();
  await page.getByRole("button", { name: "Not opened yet (1)" }).click();
  const list = page.getByRole("table").filter({ hasText: "Waiting" });
  await expect(list.getByText("Not opened yet")).toBeVisible();
  // "Needs you" can name guests who haven't replied too, so look in the table.
  await expect(list.getByText("Opener", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Viewed invite (1)" }).click();
  await expect(page.getByRole("table").getByText("Opener", { exact: true })).toBeVisible();
});

test("the image in an invitation email marks it opened once a person loads it, and a new address starts over", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const readerEmail = uniqueEmail("reader");
  const { event, guests } = await createEvent(host.id, { event_type: "birthday" }, [
    { name: "Reader", email: readerEmail },
  ]);
  const [reader] = guests;
  const emailOpenedAt = async () =>
    (await db.from("event_guests").select("email_opened_at").eq("id", reader.id).single()).data?.email_opened_at ?? null;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  await openComposer(page, "Send invitations");
  await sendFromComposer(page);

  // The email ends with the image, named by the guest's id, not their RSVP token.
  const invitation = await waitForEmail(readerEmail, `You're invited: ${event.title}`);
  // It names the send too (src/lib/event-sends.ts), for the send's history.
  const pixel = invitation.html.match(/<img src="([^"]+\/api\/email\/open\/[^"]+\.gif(?:\?s=[^"]+)?)"/)?.[1];
  expect(pixel).toContain(`/api/email/open/${reader.id}.gif`);
  expect(await emailOpenedAt()).toBeNull();

  // An email app that loads it as the email arrives gets the image, but that isn't an open.
  const load = (userAgent?: string) =>
    page.request.get(new URL(pixel!).pathname + new URL(pixel!).search, userAgent ? { headers: { "user-agent": userAgent } } : {});
  expect((await load()).headers()["content-type"]).toBe("image/gif");
  // Opens are saved after the image is sent, so give a wrong one time to land.
  await new Promise((resolve) => setTimeout(resolve, 1000));
  expect(await emailOpenedAt()).toBeNull();
  // Nor is Gmail's own early load, however late it comes.
  await expect
    .poll(async () => (await db.from("event_send_guests").select("send_id").eq("guest_id", reader.id)).data)
    .toHaveLength(1);
  await db.from("event_send_guests").update({ sent_at: daysAgo(1) }).eq("guest_id", reader.id);
  await load(
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/42.0.2311.135 Safari/537.36 Edge/12.246 Mozilla/5.0",
  );
  await new Promise((resolve) => setTimeout(resolve, 1000));
  expect(await emailOpenedAt()).toBeNull();

  // Later, the guest opens the email.
  await load("Mozilla/5.0 (Windows NT 5.1; rv:11.0) Gecko Firefox/11.0 (via ggpht.com GoogleImageProxy)");
  await expect.poll(emailOpenedAt).toBeTruthy();
  // The send's history counts the open too.
  await expect
    .poll(async () => (await db.from("event_send_guests").select("opened_at").eq("guest_id", reader.id).single()).data?.opened_at)
    .toBeTruthy();

  await page.reload();
  const noReply = page.getByRole("button", { name: "No reply (1)" });
  await waitForReact(noReply);
  await noReply.click();
  await expect(page.getByRole("button", { name: "May have opened email (1)" })).toBeVisible();

  // An unknown id gets the same image and changes nothing.
  const unknown = await page.request.get(`/api/email/open/${randomUUID()}.gif`);
  expect(unknown.status()).toBe(200);

  // The host fixes the guest's address: the old email's open no longer counts.
  const { data: saved } = await db
    .from("event_guests")
    .update({ email_delivered_at: new Date().toISOString() })
    .eq("id", reader.id)
    .select("id");
  expect(saved).toHaveLength(1);
  await page.getByRole("button", { name: "See Reader" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("region", { name: "Timeline" }).getByText(/^May have opened/)).toBeVisible();
  await dialog.getByRole("button", { name: "Edit", exact: true }).click();
  await dialog.getByRole("textbox", { name: "Email" }).fill(uniqueEmail("reader-new"));
  await dialog.getByRole("button", { name: "Save" }).click();
  // Back to the details.
  await expect(dialog.getByRole("button", { name: "Copy link" })).toBeVisible();
  await expect
    .poll(async () => (await db.from("event_guests").select("email_opened_at, email_delivered_at").eq("id", reader.id).single()).data)
    .toEqual({ email_opened_at: null, email_delivered_at: null });
});

/** Sends an event to the Resend webhook route, signed the way Resend (Svix) signs it. */
async function resendWebhook(page: Page, event: object, secret = RESEND_WEBHOOK_SECRET) {
  const body = JSON.stringify(event);
  const id = `msg_${uniqueId()}`;
  const timestamp = String(Math.floor(Date.now() / 1000));
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const signature = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");
  return page.request.post("/api/webhooks/resend", {
    data: body,
    headers: {
      "content-type": "application/json",
      "svix-id": id,
      "svix-timestamp": timestamp,
      "svix-signature": `v1,${signature}`,
    },
  });
}

test("Resend's webhook saves whether an email about replies was delivered and opened", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event } = await createEvent(host.id, { event_type: "birthday" }, []);
  const { data: row } = await db
    .from("comment_reply_emails")
    .insert({ event_id: event.id, host_id: host.id, replies: 1, has_app: false, sent_at: daysAgo(0.5) })
    .select("id")
    .single()
    .throwOnError();
  const saved = async () =>
    (await db.from("comment_reply_emails").select("delivered_at, opened_at").eq("id", row!.id).single().throwOnError()).data!;
  const send = (type: string, at: string) =>
    resendWebhook(page, {
      type,
      created_at: at,
      data: { email_id: randomUUID(), to: [host.email], subject: "x", tags: { kind: "host_reply", reply_email_id: row!.id } },
    });
  expect((await send("email.delivered", daysAgo(0.4))).ok()).toBe(true);
  expect((await saved()).delivered_at).toBeTruthy();
  expect((await saved()).opened_at).toBeNull();
  expect((await send("email.opened", daysAgo(0.1))).ok()).toBe(true);
  expect((await saved()).opened_at).toBeTruthy();
});

test("Resend's webhook shows hosts which invitations were delivered and which bounced", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const goodEmail = uniqueEmail("delivered");
  const badEmail = uniqueEmail("bounced");
  const { event, guests } = await createEvent(host.id, { event_type: "birthday" }, [
    { name: "Gets it", email: goodEmail, invited_at: daysAgo(1) },
    { name: "Bounces", email: badEmail, invited_at: daysAgo(1) },
  ]);
  const [good, bad] = guests;
  const delivery = async (id: string) =>
    (await db.from("event_guests").select("email_delivered_at, email_bounced_at").eq("id", id).single()).data;
  const invitationEvent = (type: string, guestId: string, to: string) => ({
    type,
    created_at: new Date().toISOString(),
    data: { email_id: randomUUID(), to: [to], subject: "x", tags: { kind: "invitation", guest_id: guestId } },
  });

  // A call that isn't signed with the secret changes nothing.
  const forged = await resendWebhook(page, invitationEvent("email.bounced", good.id, goodEmail), `whsec_${Buffer.from("wrong").toString("base64")}`);
  expect(forged.status()).toBe(401);

  expect((await resendWebhook(page, invitationEvent("email.delivered", good.id, goodEmail))).ok()).toBe(true);
  expect((await resendWebhook(page, invitationEvent("email.bounced", bad.id, badEmail))).ok()).toBe(true);
  // A bounce for an address the guest no longer has is skipped.
  expect((await resendWebhook(page, invitationEvent("email.bounced", good.id, uniqueEmail("old")))).ok()).toBe(true);
  // So is an email that isn't an invitation.
  expect(
    (await resendWebhook(page, { ...invitationEvent("email.bounced", good.id, goodEmail), data: { to: [goodEmail], tags: {} } })).ok(),
  ).toBe(true);

  expect(await delivery(good.id)).toMatchObject({ email_bounced_at: null });
  expect((await delivery(good.id))?.email_delivered_at).toBeTruthy();
  expect(await delivery(bad.id)).toMatchObject({ email_delivered_at: null });
  expect((await delivery(bad.id))?.email_bounced_at).toBeTruthy();

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  const noReply = page.getByRole("button", { name: "No reply (2)" });
  await waitForReact(noReply);
  await noReply.click();
  await expect(page.getByRole("button", { name: "Delivered (1)" })).toBeVisible();
  await page.getByRole("button", { name: "Email bounced (1)" }).click();
  const table = page.getByRole("table");
  await expect(table.getByText("Bounces", { exact: true })).toBeVisible();
  await expect(table.getByText("Gets it", { exact: true })).toHaveCount(0);
});

test("after an address bounces twice in a row, Regibee stops emailing it unless the host keeps trying", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const badEmail = uniqueEmail("bouncy");
  const goodEmail = uniqueEmail("fine");
  const { event, guests } = await createEvent(host.id, { event_type: "birthday" }, [
    { name: "Bouncy", email: badEmail, invited_at: daysAgo(8) },
    { name: "Fine", email: goodEmail, invited_at: daysAgo(8) },
  ]);
  const [bouncy] = guests;
  const bounces = async () =>
    (await db.from("event_guests").select("email_bounces").eq("id", bouncy.id).single()).data?.email_bounces;
  const resendEvent = (type: string, emailId: string, tags: object) => ({
    type,
    created_at: new Date().toISOString(),
    data: { email_id: emailId, to: [badEmail], subject: "x", tags },
  });

  // The invitation bounces. Resend sends the same event twice: it counts once.
  const first = resendEvent("email.bounced", randomUUID(), { kind: "invitation", guest_id: bouncy.id });
  expect((await resendWebhook(page, first)).ok()).toBe(true);
  expect((await resendWebhook(page, first)).ok()).toBe(true);
  expect(await bounces()).toBe(1);
  // A message to the same address bounces too. It names the event, not the guest.
  expect((await resendWebhook(page, resendEvent("email.bounced", randomUUID(), { kind: "guest", event_id: event.id }))).ok()).toBe(true);
  expect(await bounces()).toBe(2);

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  await expect(page.getByText("Email stopped")).toBeVisible();

  // The reminder goes to Fine only, and says Bouncy won't get it.
  const dialog = await openComposer(page, "Remind 1");
  await expect(dialog.getByText("1 address bounced twice, so Regibee stopped emailing it.")).toBeVisible();
  await sendFromComposer(page);
  await waitForEmail(goodEmail, `Reminder: will you be at ${event.title}?`);
  expect(await emailsTo(badEmail)).toHaveLength(0);

  // Bouncy's row has no Message button, and a message to everyone who hasn't
  // replied says Bouncy won't get it.
  await expect(page.getByRole("button", { name: "Message Fine" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Message Bouncy" })).toHaveCount(0);
  // Messages to a group of guests are on the Messages tab.
  await page.getByRole("navigation", { name: "Event" }).getByRole("link", { name: "Messages" }).click();
  // The composer refreshes the page once the reminder has gone, after its
  // email arrives. Wait for that, so the next dialog opens on the new page.
  await expect(page.getByRole("list", { name: "Sent" }).getByText("Reminder to reply")).toBeVisible();
  const message = await newMessage(page, "Message");
  await chooseOption(message, /Send to$/, `${MESSAGE_AUDIENCES.pending.label} · 2`);
  await expect(message.getByText("1 address bounced twice, so Regibee stopped emailing it.")).toBeVisible();
  await expect(message.getByRole("button", { name: "Send message to 1 guest" })).toBeVisible();
  await message.getByRole("button", { name: "Close" }).click();
  await expect(message).toBeHidden();

  // The host chooses to keep emailing addresses that bounce: Bouncy gets it.
  await db.from("events").update({ retry_bounced_emails: true }).eq("id", event.id);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  await expect(page.getByText("Email stopped")).toHaveCount(0);
  await openComposer(page, "Remind 1");
  await sendFromComposer(page);
  await waitForEmail(badEmail, `Reminder: will you be at ${event.title}?`);

  // A delivery sets the count back to 0, and so does a new address.
  expect((await resendWebhook(page, resendEvent("email.delivered", randomUUID(), { kind: "guest", event_id: event.id }))).ok()).toBe(true);
  expect(await bounces()).toBe(0);
  await db.from("event_guests").update({ email_bounces: 2 }).eq("id", bouncy.id);
  await db.from("event_guests").update({ email: uniqueEmail("bouncy-new") }).eq("id", bouncy.id);
  expect(await bounces()).toBe(0);
});
