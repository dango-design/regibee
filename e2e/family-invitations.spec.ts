// Inviting a family as one (src/lib/households.ts): the host types "Maria &
// Luis Garcia", adds their kid, and the family's own link asks who's coming.
// The host's list then says who is, and the party counts only them.

import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createAccount, db, signIn, uniqueEmail, uniqueId, waitForReact } from "./fixtures";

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
  const { error: guestError } = await db.from("event_guests").insert([
    { event_id: event.id, name: "Ana Lee", email: ana, token: randomUUID().replace(/-/g, "") },
    { event_id: event.id, name: "Tom Lee", email: null, token: randomUUID().replace(/-/g, "") },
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

  await expect(page.getByText("Ana & Tom Lee", { exact: true })).toBeVisible();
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
