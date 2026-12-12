// Sends (src/lib/event-sends.ts): a host picks guests on the guest list and
// emails them a save the date, then an invitation with its own wording,
// marks a guest as invited in person, and schedules a send that the hourly
// job delivers. The Messages tab lists each one.

import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { CRON_SECRET, chooseOption, createAccount, db, openComposer, sendFromComposer, signIn, uniqueEmail, uniqueId, waitForReact } from "./fixtures";
import { emailsTo, waitForEmail } from "./mailbox";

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
  await page.getByRole("button", { name: `Edit ${boq.name}` }).click();
  const guestDialog = page.getByRole("dialog");
  await chooseOption(guestDialog, "Invited", "In person");
  await expect(page.getByRole("table").getByText("In person", { exact: true })).toBeVisible();
  await guestDialog.getByRole("button", { name: "Close" }).first().click();

  // The invitation to everyone, without the reply-by line.
  await pick(page, [glinda.name, nessa.name, boq.name]);
  const invite = await openComposer(page, "Email 3");
  await expect(invite.getByText("1 is invited in person or by mail.")).toBeVisible();
  await invite.getByRole("checkbox", { name: /Please reply by/ }).locator("xpath=ancestor::label[1]").click();
  await sendFromComposer(page, { message: "Brunch, games and a lot of tiny socks." });

  const invitation = await waitForEmail(glinda.email, `You're invited: ${event.title}`);
  expect(invitation.html).toContain("Brunch, games and a lot of tiny socks.");
  expect(invitation.html).not.toContain("Please reply by");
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
  await expect(page.getByText(/Draft · 1 guest/)).toBeVisible();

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
