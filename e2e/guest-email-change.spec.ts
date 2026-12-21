// A guest on their own link sees their name and email locked, asks the host
// for a new email, and the host approves it. "Not you?" opens the plain link.
// Signed in, the plain link opens the guest's own invitation.

import { randomUUID } from "node:crypto";
import { expect, test } from "./test";
import { createAccount, db, signIn, uniqueEmail, uniqueId, waitForReact } from "./fixtures";
import { waitForEmail } from "./mailbox";

async function createEvent(hostId: string, guestEmail: string) {
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({
      owner_id: hostId,
      slug: `e2e-event-${id}`,
      title: `Game Night ${id}`,
      event_type: "gathering",
      open_rsvp: true,
      max_party_size: 2,
    })
    .select("id, slug, title")
    .single();
  if (error) throw error;
  const token = randomUUID().replace(/-/g, "");
  const { data: guest, error: guestError } = await db
    .from("event_guests")
    .insert({ event_id: event.id, name: "Fiyero Tigelaar", email: guestEmail, token })
    .select("id, token")
    .single();
  if (guestError) throw guestError;
  return { event, guest };
}

test("a guest asks for a new email and the host approves it", async ({ page, browser }) => {
  const host = await createAccount("Hal Host");
  const oldEmail = uniqueEmail("fiyero-old");
  const newEmail = uniqueEmail("fiyero-new");
  const { event, guest } = await createEvent(host.id, oldEmail);

  await page.goto(`/e/${event.slug}?g=${guest.token}`);
  await expect(page.getByRole("textbox", { name: "Your name" })).toHaveValue("Fiyero Tigelaar");
  await expect(page.getByRole("textbox", { name: "Your name" })).toBeDisabled();
  await expect(page.getByRole("textbox", { name: "Email" })).toHaveValue(oldEmail);
  await expect(page.getByRole("textbox", { name: "Email" })).toBeDisabled();

  const wrong = page.getByRole("button", { name: "Wrong email?" });
  await waitForReact(wrong);
  await wrong.click();
  await page.getByRole("textbox", { name: "New email" }).fill(newEmail);
  await page.getByRole("button", { name: "Send to host" }).click();
  await expect(page.getByText(`Waiting for the host to approve ${newEmail}.`)).toBeVisible();
  await expect
    .poll(async () => (await db.from("event_guests").select("email, requested_email").eq("id", guest.id).single()).data)
    .toEqual({ email: oldEmail, requested_email: newEmail });

  const notice = await waitForEmail(host.email, "Fiyero Tigelaar asked to change their email");
  expect(notice.html).toContain(newEmail);

  const hostPage = await (await browser.newContext()).newPage();
  await signIn(hostPage, host);
  await hostPage.goto(`/dashboard/events/${event.id}?tab=guests`);
  await expect(hostPage.getByRole("heading", { name: "New emails (1)" })).toBeVisible();
  const approve = hostPage.getByRole("button", { name: "Approve Fiyero Tigelaar's new email" });
  await waitForReact(approve);
  await approve.click();
  await expect
    .poll(async () => (await db.from("event_guests").select("email, requested_email").eq("id", guest.id).single()).data)
    .toEqual({ email: newEmail, requested_email: null });
  await hostPage.context().close();

  await page.reload();
  await expect(page.getByRole("textbox", { name: "Email" })).toHaveValue(newEmail);
});

test("Not you? opens the event's plain link", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event, guest } = await createEvent(host.id, uniqueEmail("fiyero"));

  await page.goto(`/e/${event.slug}?g=${guest.token}`);
  await page.getByRole("link", { name: "Not you?" }).click();
  await page.waitForURL((url) => url.pathname === `/e/${event.slug}` && !url.search);
  // The plain link asks for a name and email of their own.
  const going = page.getByRole("button", { name: "Going" });
  await waitForReact(going);
  await going.click();
  await expect(page.getByRole("textbox", { name: "Your name" })).toBeEnabled();
  await expect(page.getByRole("textbox", { name: "Your name" })).toHaveValue("");
});

test("signed in, the plain link opens the guest's own invitation", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const fiyero = await createAccount("Fiyero Tigelaar");
  const { event } = await createEvent(host.id, fiyero.email);

  await signIn(page, fiyero);
  await page.goto(`/e/${event.slug}`);
  // Their name and email, locked, as on their own link. "Not you?" would
  // only open the same invitation again.
  const name = page.getByRole("textbox", { name: "Your name" });
  await expect(name).toHaveValue("Fiyero Tigelaar");
  await expect(name).toBeDisabled();
  await expect(page.getByRole("textbox", { name: "Email" })).toHaveValue(fiyero.email);
  await expect(page.getByRole("link", { name: "Not you?" })).toHaveCount(0);
  // The address stays the plain link, so copying it never shares their token.
  expect(new URL(page.url()).search).toBe("");

  // Their answer goes on their own row.
  const going = page.getByRole("button", { name: "Going" });
  await waitForReact(going);
  await going.click();
  await page.getByRole("button", { name: /^Send RSVP/ }).click();
  await expect
    .poll(async () => (await db.from("event_guests").select("rsvp_status").eq("event_id", event.id)).data)
    .toEqual([{ rsvp_status: "yes" }]);
});

test("signed in without a row, the plain link asks for a name", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const stranger = await createAccount("Stan Stranger");
  const { event } = await createEvent(host.id, uniqueEmail("fiyero"));

  await signIn(page, stranger);
  await page.goto(`/e/${event.slug}`);
  const going = page.getByRole("button", { name: "Going" });
  await waitForReact(going);
  await going.click();
  await expect(page.getByRole("textbox", { name: "Your name" })).toBeEnabled();
  await expect(page.getByRole("textbox", { name: "Your name" })).toHaveValue("");
});
