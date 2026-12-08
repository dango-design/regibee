// Inviting a family as one (src/lib/households.ts): the host types "Maria &
// Luis Garcia", adds their kid, and the family's own link asks who's coming.
// The host's list then says who is, and the party counts only them.

import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createAccount, db, signIn, uniqueEmail, uniqueId, waitForReact, openComposer, sendFromComposer } from "./fixtures";
import { linkIn, waitForEmail } from "./mailbox";

test("a host invites a family as one, and the family picks who's coming", async ({ page, browser }) => {
  const host = await createAccount("Hana Host");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-family-${id}`, title: `Picnic ${id}`, event_type: "other", max_party_size: 1 })
    .select("id, slug")
    .single();
  if (error) throw error;
  const garcias = uniqueEmail("garcias");

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  // A new event's list is empty, so Add guests starts open.
  const name = page.getByRole("textbox", { name: "Name", exact: true });
  await waitForReact(name);
  await name.fill("Maria & Luis Garcia");
  await page.getByRole("textbox", { name: "Email (optional)" }).fill(garcias);
  await expect(page.getByText("One invitation for Maria Garcia and Luis Garcia.")).toBeVisible();
  await page.getByRole("button", { name: "Edit people" }).click();
  await page.getByRole("button", { name: "Add a kid" }).click();
  await page.getByRole("textbox", { name: "Person 3 name" }).fill("Sofia Garcia");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Maria, Luis, Sofia (kid)")).toBeVisible();

  const { data: saved } = await db.from("event_guests").select("id, name, token, members").eq("event_id", event.id).single();
  expect(saved?.name).toBe("Maria & Luis Garcia");
  expect(saved?.members).toEqual([
    { id: "m1", name: "Maria Garcia" },
    { id: "m2", name: "Luis Garcia" },
    { id: "m3", name: "Sofia Garcia", kid: true },
  ]);

  // The family's own link, in a fresh browser: the event allows one person
  // per RSVP, but a family can answer for each of its people.
  const guest = await browser.newPage();
  await guest.goto(`/e/${event.slug}?g=${saved!.token}`);
  await expect(guest.getByRole("heading", { name: "Hi Maria, Luis & Sofia, can you make it?" })).toBeVisible();
  await expect(async () => {
    await guest.getByRole("button", { name: "Going" }).click();
    await expect(guest.getByRole("checkbox", { name: /Luis Garcia/ })).toBeVisible({ timeout: 1000 });
  }).toPass();
  // React Aria's box sits under its label, so the click goes to the label.
  const luis = guest.getByRole("checkbox", { name: /Luis Garcia/ });
  await luis.locator("xpath=ancestor::label[1]").click();
  await expect(luis).not.toBeChecked();
  await guest.getByRole("button", { name: "Send RSVP" }).click();
  await expect(guest.getByRole("heading", { name: "You're going (2 people)" })).toBeVisible();
  await expect(guest.getByText("Maria & Sofia", { exact: true })).toBeVisible();
  await guest.close();

  const { data: answered } = await db.from("event_guests").select("rsvp_status, party_size, kids_count, members").eq("id", saved!.id).single();
  expect(answered).toMatchObject({ rsvp_status: "yes", party_size: 2, kids_count: 1 });
  expect((answered!.members as { going?: boolean }[]).map((m) => m.going)).toEqual([true, false, true]);

  await page.reload();
  await expect(page.getByText("Maria, Sofia (kid) going · Luis not going")).toBeVisible();
});

test("a host combines two guests into one family invitation", async ({ page }) => {
  const host = await createAccount("Hana Host");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-combine-${id}`, title: `Brunch ${id}`, event_type: "other" })
    .select("id")
    .single();
  if (error) throw error;
  const ana = uniqueEmail("ana");
  // The family names its people in the order the guests were added, so Ana
  // is added a second before Tom. Added at the same moment, either could come first.
  const { error: guestError } = await db.from("event_guests").insert([
    { event_id: event.id, name: "Ana Lee", email: ana, token: randomUUID().replace(/-/g, ""), created_at: new Date(Date.now() - 1000).toISOString() },
    { event_id: event.id, name: "Tom Lee", email: null, token: randomUUID().replace(/-/g, ""), created_at: new Date().toISOString() },
  ]);
  if (guestError) throw guestError;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  const select = page.getByRole("button", { name: "Select", exact: true });
  await waitForReact(select);
  await select.click();
  await page.getByRole("button", { name: "Select all 2" }).click();
  await expect(page.getByText("2 selected")).toBeVisible();
  await page.getByRole("button", { name: "Combine into one invitation" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(`Invitations go to ${ana}.`)).toBeVisible();
  await dialog.getByRole("button", { name: "Combine", exact: true }).click();

  // "Needs you" names them too, so look in the table.
  await expect(page.getByRole("table").getByText("Ana & Tom Lee", { exact: true })).toBeVisible();
  const { data: guests } = await db.from("event_guests").select("name, email, members").eq("event_id", event.id);
  expect(guests).toEqual([
    {
      name: "Ana & Tom Lee",
      email: ana,
      members: [
        { id: "m1", name: "Ana Lee" },
        { id: "m2", name: "Tom Lee" },
      ],
    },
  ]);
});

test("a person in a family with their own email gets their own copy of the invitation", async ({ page, browser }) => {
  const host = await createAccount("Hana Host");
  const id = uniqueId();
  const title = `Supper ${id}`;
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-family-emails-${id}`, title, event_type: "other" })
    .select("id, slug")
    .single();
  if (error) throw error;
  const garcias = uniqueEmail("garcias");
  const luis = uniqueEmail("luis");
  const { error: guestError } = await db.from("event_guests").insert({
    event_id: event.id,
    name: "Maria & Luis Garcia",
    email: garcias,
    token: randomUUID().replace(/-/g, ""),
    members: [
      { id: "m1", name: "Maria Garcia" },
      { id: "m2", name: "Luis Garcia" },
    ],
  });
  if (guestError) throw guestError;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  const edit = page.getByRole("button", { name: "Edit Maria & Luis Garcia" });
  await waitForReact(edit);
  await edit.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Person 2 email" }).fill(luis);
  await expect(dialog.getByText("Each of these gets a copy of every email to the family.")).toBeVisible();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(`${garcias} +1 email`)).toBeVisible();

  // Luis's address is kept apart from the family's people, which go to the family's own page.
  const { data: guest } = await db.from("event_guests").select("id, token, members").eq("event_id", event.id).single();
  expect(guest?.members).toEqual([
    { id: "m1", name: "Maria Garcia" },
    { id: "m2", name: "Luis Garcia" },
  ]);
  const { data: copies } = await db.from("event_guest_emails").select("member_id, email").eq("guest_id", guest!.id);
  expect(copies).toEqual([{ member_id: "m2", email: luis }]);

  // One send, two emails: the family's address and Luis's, each with the family's one link.
  const composer = await openComposer(page, "Send invitations");
  await expect(composer.getByText("1 guest gets this (2 emails with family copies).")).toBeVisible();
  await sendFromComposer(page);
  const toFamily = await waitForEmail(garcias, `You're invited: ${title}`);
  const toLuis = await waitForEmail(luis, `You're invited: ${title}`);
  const rsvp = new RegExp(`/e/${event.slug}\\?g=${guest!.token}`);
  expect(linkIn(toFamily, rsvp)).toBe(linkIn(toLuis, rsvp));
  // Nobody sees another's address.
  expect(toLuis.to).toEqual([luis]);
  expect(toLuis.html).not.toContain(garcias);

  // The family's own page never shows Luis's address.
  const family = await browser.newPage();
  await family.goto(`/e/${event.slug}?g=${guest!.token}`);
  await expect(family.getByRole("heading", { name: /Hi Maria & Luis/ })).toBeVisible();
  expect(await family.content()).not.toContain(luis);
  await family.close();
});
