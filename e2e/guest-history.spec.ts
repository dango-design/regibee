// A guest's details list the host's other events the same person was invited
// to, with their answers (src/lib/guest-history.ts). They never show another
// host's event, or give away an email address the host isn't shown.

import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "./test";
import { createAccount, db, signIn, uniqueEmail, uniqueId, waitForReact } from "./fixtures";

async function createEvent(ownerId: string, title: string, eventDate: string) {
  const { data, error } = await db
    .from("events")
    .insert({ owner_id: ownerId, slug: `e2e-history-${uniqueId()}`, title, event_type: "gathering", event_date: eventDate })
    .select("id, title")
    .single();
  if (error) throw error;
  return data;
}

async function addGuest(
  eventId: string,
  guest: { name: string; email?: string; profile_id?: string; rsvp_status?: string; invited_at?: string },
) {
  const { error } = await db.from("event_guests").insert({ event_id: eventId, token: randomUUID().replace(/-/g, ""), ...guest });
  if (error) throw error;
}

/** Opens a guest's details from the event's guest list. */
async function openGuest(page: Page, eventId: string, name: string) {
  await page.goto(`/dashboard/events/${eventId}?tab=guests`);
  const edit = page.getByRole("button", { name: `Edit ${name}` });
  await waitForReact(edit);
  await edit.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name })).toBeVisible();
  return dialog;
}

test("a host sees how a guest answered their other events, and never another host's", async ({ page, browser }) => {
  const hal = await createAccount("Hal Host");
  const hana = await createAccount("Hana Host");
  const id = uniqueId();
  const email = uniqueEmail("nessa");

  // Hal's events. Nessa is under another name on one, and only someone
  // else's name matches on another.
  const thanksgiving = await createEvent(hal.id, `Thanksgiving ${id}`, "2024-11-28");
  await addGuest(thanksgiving.id, { name: "Nessa", email, rsvp_status: "yes" });
  const housewarming = await createEvent(hal.id, `Housewarming ${id}`, "2025-03-08");
  await addGuest(housewarming.id, { name: "Nessarose T.", email, rsvp_status: "no" });
  const brunch = await createEvent(hal.id, `Brunch ${id}`, "2025-05-10");
  await addGuest(brunch.id, { name: "Nessa Thropp", email: uniqueEmail("other"), rsvp_status: "yes" });
  // She asked to join this one, and was turned down.
  const recital = await createEvent(hal.id, `Recital ${id}`, "2025-06-10");
  await addGuest(recital.id, { name: "Nessa", email, rsvp_status: "declined" });
  const party = await createEvent(hal.id, `Party ${id}`, "2025-09-10");
  await addGuest(party.id, { name: "Nessa Thropp", email, rsvp_status: "yes" });

  // Hana invited the same address to both of hers.
  const picnic = await createEvent(hana.id, `Picnic ${id}`, "2025-07-10");
  await addGuest(picnic.id, { name: "Nessa Thropp", email, rsvp_status: "maybe" });
  const gala = await createEvent(hana.id, `Gala ${id}`, "2025-08-10");
  await addGuest(gala.id, { name: "Nessa Thropp", email, rsvp_status: "yes" });

  await signIn(page, hal);
  const halsDialog = await openGuest(page, party.id, "Nessa Thropp");
  const halsHistory = halsDialog.getByRole("region", { name: "Your other events" }).getByRole("listitem");
  await expect(halsHistory).toHaveText([`Housewarming ${id}Mar 2025 · Couldn't go`, `Thanksgiving ${id}Nov 2024 · Went`]);
  // Not even in the data the page was built from.
  const halsPage = await page.content();
  expect(halsPage).not.toContain(picnic.title);
  expect(halsPage).not.toContain(gala.title);

  const hanaPage = await (await browser.newContext()).newPage();
  await signIn(hanaPage, hana);
  const hanasDialog = await openGuest(hanaPage, picnic.id, "Nessa Thropp");
  const hanasHistory = hanasDialog.getByRole("region", { name: "Your other events" }).getByRole("listitem");
  await expect(hanasHistory).toHaveText([`Gala ${id}Aug 2025 · Went`]);
  const hanasPage = await hanaPage.content();
  for (const event of [thanksgiving, housewarming, brunch, recital, party]) expect(hanasPage).not.toContain(event.title);

  // Co-hosting one of Hal's events shows Hana that one, and only while she does.
  await db.from("event_hosts").insert({ event_id: housewarming.id, user_id: hana.id, role: "view" });
  await openGuest(hanaPage, picnic.id, "Nessa Thropp");
  await expect(hanasHistory).toHaveText([`Gala ${id}Aug 2025 · Went`, `Housewarming ${id}Mar 2025 · Couldn't go`]);
  await db.from("event_hosts").delete().eq("event_id", housewarming.id).eq("user_id", hana.id);
  await openGuest(hanaPage, picnic.id, "Nessa Thropp");
  await expect(hanasHistory).toHaveCount(1);
});

test("a guest's private email isn't matched to a guest the host typed in", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const oz = await createAccount("Oz Diggs");
  const id = uniqueId();

  // Oz was invited from a follow to two events, so the host doesn't see his
  // email. On a third, the host typed the same address under another name.
  const dinner = await createEvent(host.id, `Dinner ${id}`, "2025-02-10");
  await addGuest(dinner.id, { name: "Oz Diggs", email: oz.email, profile_id: oz.id, rsvp_status: "yes" });
  const concert = await createEvent(host.id, `Concert ${id}`, "2025-04-10");
  await addGuest(concert.id, { name: "Oz Diggs", email: oz.email, profile_id: oz.id, rsvp_status: "maybe" });
  const raffle = await createEvent(host.id, `Raffle ${id}`, "2025-05-10");
  await addGuest(raffle.id, { name: "Mystery Man", email: oz.email, rsvp_status: "yes" });

  await signIn(page, host);
  const ozDialog = await openGuest(page, dinner.id, "Oz Diggs");
  await expect(ozDialog.getByText("Private to them. Invitations still reach it.")).toBeVisible();
  await expect(ozDialog.getByRole("region", { name: "Your other events" }).getByRole("listitem")).toHaveText([
    `Concert ${id}Apr 2025 · Said maybe`,
  ]);
  expect(await page.content()).not.toContain(oz.email);

  const typedDialog = await openGuest(page, raffle.id, "Mystery Man");
  await expect(typedDialog.getByRole("region", { name: "Your other events" })).toHaveCount(0);
});
