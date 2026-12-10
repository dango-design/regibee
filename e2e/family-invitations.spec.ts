// Families (src/lib/households.ts): every person is their own guest, and
// guests who share a household id can answer for each other. The host types
// "Maria & Luis Garcia" and adds their child, and Maria's own link answers for
// all three. Each person with an address gets their own invitation; a kid
// with none is reached through their family. A family saved the old way, as
// one row, is split into a row per person the first time it's read
// (src/lib/household-split.ts).

import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createAccount, db, signIn, uniqueEmail, uniqueId, waitForReact, openComposer, sendFromComposer } from "./fixtures";
import { linkIn, waitForEmail } from "./mailbox";

const token = () => randomUUID().replace(/-/g, "");

test("a host adds a family, and one of them answers for everyone", async ({ page, browser }) => {
  const host = await createAccount("Hana Host");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-family-${id}`, title: `Picnic ${id}`, event_type: "other", max_party_size: 1, ask_kids: true })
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
  await expect(page.getByText("A family: Maria Garcia and Luis Garcia.")).toBeVisible();
  await page.getByRole("button", { name: "Edit people" }).click();
  await page.getByRole("button", { name: "Add a child" }).click();
  await page.getByRole("textbox", { name: "Person 3 name" }).fill("Sofia Garcia");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText(/Maria Garcia & family · 3 people/)).toBeVisible();

  // A guest each, in one family. The family's address went to Maria.
  const { data: rows } = await db
    .from("event_guests")
    .select("id, name, email, token, household_id, is_kid")
    .eq("event_id", event.id)
    .order("name");
  expect(rows?.map((r) => [r.name, r.email, r.is_kid])).toEqual([
    ["Luis Garcia", null, false],
    ["Maria Garcia", garcias, false],
    ["Sofia Garcia", null, true],
  ]);
  expect(new Set(rows!.map((r) => r.household_id)).size).toBe(1);
  expect(rows![0].household_id).toBeTruthy();
  const maria = rows!.find((r) => r.name === "Maria Garcia")!;

  // Maria's own link, in a fresh browser: she answers for each of them. The
  // event allows one person per RSVP, but a family answers for its people.
  const guest = await browser.newPage();
  await guest.goto(`/e/${event.slug}?g=${maria.token}`);
  await expect(guest.getByRole("heading", { name: "Hi Maria, Luis & Sofia, can you make it?" })).toBeVisible();
  await expect(async () => {
    await guest.getByRole("group", { name: "Your answer" }).getByRole("button", { name: "Going" }).click();
    await expect(guest.getByRole("group", { name: "Your answer" }).getByRole("button", { name: "Going" })).toHaveAttribute(
      "aria-pressed",
      "true",
      { timeout: 1000 },
    );
  }).toPass();
  await guest.getByRole("group", { name: "Answer for Luis Garcia" }).getByRole("button", { name: "Maybe" }).click();
  await guest.getByRole("group", { name: "Answer for Sofia Garcia" }).getByRole("button", { name: "Can't go" }).click();
  await guest.getByRole("button", { name: "Send RSVP" }).click();
  await expect(guest.getByRole("heading", { name: "You're going" })).toBeVisible();
  await expect(guest.getByText("Luis Garcia")).toBeVisible();
  await guest.close();

  const { data: answered } = await db
    .from("event_guests")
    .select("name, rsvp_status, party_size, kids_count")
    .eq("event_id", event.id)
    .order("name");
  expect(answered).toEqual([
    { name: "Luis Garcia", rsvp_status: "maybe", party_size: 1, kids_count: 0 },
    { name: "Maria Garcia", rsvp_status: "yes", party_size: 1, kids_count: 0 },
    { name: "Sofia Garcia", rsvp_status: "no", party_size: 0, kids_count: 0 },
  ]);
});

test("a guest adds someone on the RSVP form, who becomes a guest in their family", async ({ page, browser }) => {
  const host = await createAccount("Hana Host");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-family-add-${id}`, title: `Supper ${id}`, event_type: "other", max_party_size: 3 })
    .select("id, slug")
    .single();
  if (error) throw error;
  const mimi = uniqueEmail("mimi");
  const henry = uniqueEmail("henry");
  const { data: guestRow, error: guestError } = await db
    .from("event_guests")
    .insert({ event_id: event.id, name: "Mimi Ho", email: mimi, token: token() })
    .select("id, token")
    .single();
  if (guestError) throw guestError;

  const guest = await browser.newPage();
  await guest.goto(`/e/${event.slug}?g=${guestRow.token}`);
  await expect(async () => {
    await guest.getByRole("button", { name: "Going", exact: true }).click();
    await expect(guest.getByRole("button", { name: "Add a person" })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await guest.getByRole("button", { name: "Add a person" }).click();
  await guest.getByRole("textbox", { name: "Name of Mimi's guest" }).fill("Henry Lu");
  await guest.getByRole("textbox", { name: "Email for Henry Lu" }).fill(henry);
  // Someone else she brings, with no name.
  await guest.getByRole("button", { name: "Add a person" }).click();
  await guest.getByRole("button", { name: "Send RSVP" }).click();
  await expect(guest.getByRole("heading", { name: "You're going" })).toBeVisible();
  await guest.close();

  const { data: rows } = await db
    .from("event_guests")
    .select("id, name, email, unnamed, added_by_guest, household_id, rsvp_status")
    .eq("event_id", event.id)
    .order("created_at");
  expect(rows?.map((r) => [r.name, r.email, r.unnamed, r.rsvp_status])).toEqual([
    ["Mimi Ho", mimi, false, "yes"],
    ["Henry Lu", henry, false, "yes"],
    ["Mimi's guest", null, true, "yes"],
  ]);
  expect(new Set(rows!.map((r) => r.household_id))).toEqual(new Set([guestRow.id]));

  // The host sees each of them, the one without a name marked so.
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  await expect(page.getByRole("button", { name: "Edit Henry Lu" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit Mimi's guest" })).toBeVisible();
});

test("a host makes a family out of two guests, who keep their own links", async ({ page }) => {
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
    { event_id: event.id, name: "Ana Lee", email: ana, token: token() },
    { event_id: event.id, name: "Tom Lee", email: null, token: token() },
  ]);
  if (guestError) throw guestError;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  const select = page.getByRole("button", { name: "Select", exact: true });
  await waitForReact(select);
  await select.click();
  await page.getByRole("button", { name: "Select all 2" }).click();
  await expect(page.getByText("2 selected")).toBeVisible();
  await page.getByRole("button", { name: "Make a family" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Any of them can RSVP for everyone.")).toBeVisible();
  await dialog.getByRole("button", { name: "Make a family" }).click();

  await expect(page.getByText(/(Ana & Tom|Tom & Ana) · 2 people/)).toBeVisible();
  const { data: guests } = await db.from("event_guests").select("name, email, household_id").eq("event_id", event.id).order("name");
  expect(guests?.map((g) => [g.name, g.email])).toEqual([
    ["Ana Lee", ana],
    ["Tom Lee", null],
  ]);
  expect(guests![0].household_id).toBeTruthy();
  expect(guests![0].household_id).toBe(guests![1].household_id);
});

test("each person with an address gets their own invitation, and a kid's goes to the family", async ({ page }) => {
  const host = await createAccount("Hana Host");
  const id = uniqueId();
  const title = `Supper ${id}`;
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-family-emails-${id}`, title, event_type: "other" })
    .select("id, slug")
    .single();
  if (error) throw error;
  const maria = uniqueEmail("maria");
  const luis = uniqueEmail("luis");
  const household = randomUUID();
  const { data: rows, error: guestError } = await db
    .from("event_guests")
    .insert([
      { event_id: event.id, name: "Maria Garcia", email: maria, token: token(), household_id: household, is_kid: false },
      { event_id: event.id, name: "Luis Garcia", email: luis, token: token(), household_id: household, is_kid: false },
      { event_id: event.id, name: "Sofia Garcia", email: null, token: token(), household_id: household, is_kid: true },
    ])
    .select("id, name, token");
  if (guestError) throw guestError;
  const tokenOf = (name: string) => rows!.find((r) => r.name === name)!.token;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  // Three guests, two addresses: Sofia's invitation goes with each parent's.
  const composer = await openComposer(page, "Send invitations");
  await expect(composer.getByText("3 guests get this (2 emails).")).toBeVisible();
  await sendFromComposer(page);
  const toMaria = await waitForEmail(maria, `You're invited: ${title}`);
  const toLuis = await waitForEmail(luis, `You're invited: ${title}`);
  // Each has their own link, and nobody sees another's address.
  expect(linkIn(toMaria, new RegExp(`/e/${event.slug}\\?g=${tokenOf("Maria Garcia")}`))).toBeTruthy();
  expect(linkIn(toLuis, new RegExp(`/e/${event.slug}\\?g=${tokenOf("Luis Garcia")}`))).toBeTruthy();
  expect(toLuis.to).toEqual([luis]);
  expect(toLuis.html).not.toContain(maria);

  // Sofia counts as invited too.
  await expect(async () => {
    const { data: sofia } = await db.from("event_guests").select("invited_at").eq("event_id", event.id).eq("name", "Sofia Garcia").single();
    expect(sofia?.invited_at).toBeTruthy();
  }).toPass();
});

test("a family saved the old way becomes a guest per person when it's read", async ({ page }) => {
  const host = await createAccount("Hana Host");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-family-split-${id}`, title: `Lunch ${id}`, event_type: "other", max_party_size: 1 })
    .select("id")
    .single();
  if (error) throw error;
  const garcias = uniqueEmail("garcias");
  const luis = uniqueEmail("luis");
  const { data: old, error: oldError } = await db
    .from("event_guests")
    .insert({
      event_id: event.id,
      name: "Maria & Luis Garcia",
      email: garcias,
      token: token(),
      rsvp_status: "yes",
      party_size: 2,
      kids_count: 1,
      members: [
        { id: "m1", name: "Maria Garcia", going: true },
        { id: "m2", name: "Luis Garcia", going: false },
        { id: "m3", name: "Sofia Garcia", kid: true, going: true },
      ],
    })
    .select("id")
    .single();
  if (oldError) throw oldError;
  const { data: copy, error: copyError } = await db
    .from("event_guest_emails")
    .insert({ event_id: event.id, guest_id: old.id, member_id: "m2", email: luis })
    .select("id")
    .single();
  if (copyError) throw copyError;

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  await expect(page.getByText(/Maria Garcia & family · 3 people/)).toBeVisible();

  const { data: rows } = await db
    .from("event_guests")
    .select("id, name, email, rsvp_status, is_kid, household_id, members")
    .eq("event_id", event.id)
    .order("name");
  expect(rows?.map((r) => [r.name, r.email, r.rsvp_status, r.is_kid, r.members])).toEqual([
    ["Luis Garcia", luis, "no", false, null],
    ["Maria Garcia", garcias, "yes", false, null],
    ["Sofia Garcia", null, "yes", true, null],
  ]);
  expect(new Set(rows!.map((r) => r.household_id))).toEqual(new Set([old.id]));
  // Luis's row took his old address's id, so tracking for copies sent before still finds him.
  expect(rows!.find((r) => r.name === "Luis Garcia")!.id).toBe(copy.id);
  const { count } = await db.from("event_guest_emails").select("id", { count: "exact", head: true }).eq("guest_id", old.id);
  expect(count).toBe(0);
});
