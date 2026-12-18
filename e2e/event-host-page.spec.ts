// The event's host page: what opens from a click on the Overview, the
// activity list on the Guests tab, who each email on Messages went to, what
// deleting an update says, and "Plan it again" with a date and parts picked.

import { randomUUID } from "node:crypto";
import { expect, test } from "./test";
import { createAccount, db, signIn, uniqueEmail, uniqueId } from "./fixtures";

const HOUR = 60 * 60 * 1000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();

/** A game night three people have the invitation to. Everyone who replied did so after the date changed. */
async function createGameNight(hostId: string) {
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({
      owner_id: hostId,
      slug: `e2e-host-page-${id}`,
      title: `Game night ${id}`,
      event_type: "gathering",
      hosted_by: "Hal & Oz",
      event_date: "2027-03-14",
      start_time: "18:00",
      time_zone: "America/Los_Angeles",
      rsvp_by: "2027-03-07",
      location_name: "Boq's place",
      location_address: "123 Main St\nSan Jose, CA 95131",
      message: "Bring a game you love.",
      capacity: 20,
      show_guest_list: true,
      design: { scene: "print-sea", cover: "none" },
    })
    .select("id, slug, title")
    .single();
  if (error) throw error;
  const { data: guests, error: guestError } = await db
    .from("event_guests")
    .insert(
      [
        { name: "Glinda Upland", rsvp_status: "yes", responded_at: ago(2), first_opened_at: ago(30), rsvp_note: "Can I bring chips?" },
        { name: "Nessa Thropp", rsvp_status: "pending", responded_at: null, first_opened_at: ago(20), rsvp_note: null },
        { name: "Boq Woodsman", rsvp_status: "no", responded_at: ago(5), first_opened_at: ago(5), rsvp_note: null },
      ].map((g) => ({
        ...g,
        event_id: event.id,
        email: uniqueEmail(g.name.split(" ")[0].toLowerCase()),
        token: randomUUID().replace(/-/g, ""),
        invited_at: ago(72),
      })),
    )
    .select("id, name");
  if (guestError) throw guestError;
  return { event, guests: guests as { id: string; name: string }[] };
}

test("the Overview opens what it shows, and copies the date and place", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const host = await createAccount("Hal Host");
  const { event } = await createGameNight(host.id);
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}`);

  // The band says who hosts it, and so do the details.
  await expect(page.getByText("Hosted by Hal & Oz")).toHaveCount(2);
  // The real invitation, down to the host's message.
  await expect(page.frameLocator('iframe[title="Invitation"]').getByText("Bring a game you love.")).toBeVisible();

  // A click on the number, not only on "See all guests", opens the list.
  await page.getByText("1 person coming").click({ force: true });
  await page.waitForURL("**?tab=guests");
  await expect(page.getByRole("heading", { name: "Guest list" })).toBeVisible();
  await page.goBack();

  // The same for the replies, which open the activity list. It's on the
  // Guests tab, with everything each guest did.
  await page.getByRole("paragraph").filter({ hasText: "Can I bring chips?" }).click({ force: true });
  const activity = page.getByRole("region", { name: "Activity" });
  await expect(activity).toBeInViewport();
  await expect(activity.getByRole("listitem")).toHaveText([
    /Glinda Upland replied.*Going/,
    // Viewing and replying in one go is one line.
    /Boq Woodsman replied.*Can't go/,
    /Nessa Thropp viewed the invitation/,
    /Glinda Upland viewed the invitation/,
  ]);
  await activity.getByRole("radio", { name: "Replies" }).click();
  await expect(activity.getByRole("listitem")).toHaveCount(2);
  await activity.getByRole("button", { name: /Boq Woodsman/ }).click();
  await expect(page.getByRole("dialog", { name: /Boq Woodsman/ })).toBeVisible();

  await page.goto(`/dashboard/events/${event.id}`);
  await page.getByRole("button", { name: "Copy date" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("Sunday, March 14, 2027 · 6 PM PDT");
  await page.getByRole("button", { name: "Copy place" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("Boq's place\n123 Main St\nSan Jose, CA 95131");

  // The details say how guests RSVP. Changing that is on Settings.
  await page.getByRole("link", { name: "Change settings" }).click();
  await page.waitForURL("**?tab=settings");
  await expect(page.getByRole("heading", { name: "What guests see" })).toBeVisible();
  // The design opens on a page of its own, and comes back to the Overview.
  await page.goto(`/dashboard/events/${event.id}`);
  await expect(page.getByRole("link", { name: "Edit design" })).toBeVisible();
  await page.goto(`/dashboard/events/${event.id}/edit?section=invitation&from=overview`);
  await expect(page.getByRole("heading", { name: "Invitation", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "RSVPs" })).toHaveCount(0);
  await page.getByRole("link", { name: "Cancel" }).click();
  await page.waitForURL(new RegExp(`/dashboard/events/${event.id}$`));
});

test("Messages names who got each email, and a click opens it", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event, guests } = await createGameNight(host.id);
  const [glinda, nessa, boq] = guests;
  const { data: send, error: sendError } = await db
    .from("event_sends")
    .insert({
      event_id: event.id,
      created_by: host.id,
      kind: "invitation",
      status: "sent",
      content: { subject: "Come play" },
      guest_ids: [glinda.id, nessa.id, boq.id],
      sent_at: ago(72),
      sent_count: 3,
      email_count: 3,
    })
    .select("id")
    .single();
  if (sendError) throw sendError;
  const { error: historyError } = await db.from("event_send_guests").insert([
    { guest_id: glinda.id, delivered_at: ago(71), opened_at: ago(70) },
    { guest_id: nessa.id, delivered_at: ago(71), opened_at: null },
    { guest_id: boq.id, delivered_at: ago(71), opened_at: null },
  ].map((row) => ({ ...row, send_id: send.id, event_id: event.id })));
  if (historyError) throw historyError;
  const { error } = await db.from("event_messages").insert([
    {
      event_id: event.id,
      sent_by: host.id,
      kind: "change",
      audience: "going_maybe",
      subject: "New date",
      body: "New date. It's now Sunday, March 14, 2027.",
      recipients: 1,
      created_at: ago(48),
    },
    {
      event_id: event.id,
      sent_by: host.id,
      kind: "message",
      audience: "going",
      subject: "Parking",
      body: "Park out back.",
      recipients: 1,
      guest_ids: [glinda.id],
      created_at: ago(1),
    },
  ]);
  if (error) throw error;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=messages`);

  const invitation = page.getByRole("listitem").filter({ hasText: "Come play" });
  for (const guest of [glinda, nessa, boq]) await expect(invitation).toContainText(guest.name);
  // Someone who viewed their invitation counts as having opened the email.
  await expect(invitation).toContainText("3 may have opened");
  // Anywhere on the row opens the email, with how it went for each guest.
  await invitation.getByText(/3 may have opened/).click({ force: true });
  const email = page.getByRole("dialog", { name: "Come play" });
  await expect(email.getByTitle("The email")).toBeVisible();
  await expect(email.getByRole("listitem").filter({ hasText: "Glinda" })).toContainText("May have opened");
  await expect(email.getByRole("listitem").filter({ hasText: "Nessa" })).toContainText("Delivered");
  await page.keyboard.press("Escape");
  await expect(email).toBeHidden();

  const message = page.getByRole("listitem").filter({ hasText: "Parking" });
  await expect(message).toContainText("Glinda Upland");
  await expect(message).toContainText("On the invitation");

  // Everyone who answered did so after the new date, so nobody sees its line.
  const change = page.getByRole("listitem").filter({ hasText: "New date" });
  await expect(change).toContainText("Not on the invitation now");
  await change.getByRole("button", { name: 'More actions for "New date"' }).click();
  await expect(page.getByRole("menuitem", { name: "Edit" })).toHaveCount(0);
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const confirm = page.getByRole("dialog", { name: "Delete this update?" });
  await expect(confirm).toContainText("No guest sees this update on the invitation now");
  await confirm.getByRole("button", { name: "Keep it" }).or(confirm.getByRole("button", { name: "Cancel" })).click();
});

test("Plan it again copies what the host ticks to the date they pick", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const venue = await createAccount("Vera Venue");
  const { event } = await createGameNight(host.id);
  const { error } = await db.from("event_hosts").insert({ event_id: event.id, user_id: venue.id, role: "view" });
  if (error) throw error;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}`);
  const dialog = page.getByRole("dialog", { name: "Plan it again" });
  await expect(async () => {
    await page.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: "Plan it again" }).click({ timeout: 1000 });
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  // It starts a year later.
  const date = dialog.getByLabel("New date (optional)");
  await expect(date).toHaveValue("2028-03-14");
  await date.fill("2027-06-20");
  await dialog.getByRole("checkbox", { name: /Message on the invitation/ }).locator("xpath=ancestor::label[1]").click();
  await dialog.getByRole("checkbox", { name: /^Place/ }).locator("xpath=ancestor::label[1]").click();
  await dialog.getByRole("button", { name: "Make the event" }).click();
  await page.waitForURL(/\/dashboard\/events\/[0-9a-f-]+\/edit$/);

  const { data: copy } = await db.from("events").select("*").eq("repeated_from", event.id).single();
  expect(copy).toMatchObject({
    title: event.title,
    event_date: "2027-06-20",
    // Still a week before.
    rsvp_by: "2027-06-13",
    capacity: 20,
    show_guest_list: true,
    design: { scene: "print-sea", cover: "none" },
    message: null,
    location_name: null,
    location_address: null,
  });
  const { data: guests } = await db.from("event_guests").select("name, rsvp_status").eq("event_id", copy.id);
  expect(guests).toHaveLength(3);
  expect(guests!.every((g) => g.rsvp_status === "pending")).toBe(true);
  // A co-host who could only look still only can.
  const { data: hosts } = await db.from("event_hosts").select("user_id, role").eq("event_id", copy.id);
  expect(hosts).toEqual([{ user_id: venue.id, role: "view" }]);
});
