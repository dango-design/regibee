// The hosts' Planning tab: a baby shower's ready-made plan, starting one, what's added is saved, a supply
// that asks guests gets a row on the sign-up sheet, a picked place goes on
// the invitation only when the host says so, a co-host who can only view
// changes nothing, hiding the tab from Settings keeps the plan, the day-of
// sheet prints on one page, "Needs you" names a host's due to-dos, and "Plan it
// again" copies the plan.

import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { createAccount, createWishlist, db, signIn, uniqueEmail, uniqueId, waitForReact } from "./fixtures";
import { waitForEmail } from "./mailbox";

/** A baby shower with one guest who's coming and hasn't been sent the invitation. */
async function createShower(hostId: string) {
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({
      owner_id: hostId,
      slug: `e2e-planning-${id}`,
      title: `Baby shower ${id}`,
      event_type: "baby_shower",
      // Next month, so nothing here is about a day that has passed.
      event_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      start_time: "14:00",
      time_zone: "America/Los_Angeles",
      location_name: "Glinda's house",
      location_address: "1 Yellow Brick Rd\nSan Jose, CA 95131",
    })
    .select("id, slug, event_date")
    .single();
  if (error) throw error;
  const email = uniqueEmail("gail");
  const { data: guest, error: guestError } = await db
    .from("event_guests")
    .insert({ event_id: event.id, name: "Gail Guest", email, token: randomUUID().replace(/-/g, ""), rsvp_status: "yes" })
    .select("id")
    .single();
  if (guestError) throw guestError;
  return { event, guest: { id: guest.id as string, email } };
}

async function planRows(eventId: string) {
  const { data } = await db.from("event_plan_rows").select("id, kind, data").eq("event_id", eventId);
  return (data ?? []) as { id: string; kind: string; data: Record<string, unknown> }[];
}

/** Opens one of the parts in the Planning tab's row. The place and the theme open from the Summary. */
async function openPart(page: Page, name: string) {
  const button = page.getByRole("navigation", { name: "Planning" }).getByRole("button", { name: new RegExp(`^${name}`) });
  await waitForReact(button);
  await button.click();
}

/** Waits until the tab says its last change is saved. */
const saved = (page: Page) => expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();

/** Adds a supply under a new section. */
async function addSupply(page: Page, section: string, name: string) {
  await openPart(page, "Supplies");
  await page.getByRole("textbox", { name: "Add a section, like Decorations" }).fill(section);
  await page.getByRole("textbox", { name: "Add a section, like Decorations" }).press("Enter");
  await page.getByRole("textbox", { name: `Add to ${section}` }).fill(name);
  await page.getByRole("textbox", { name: `Add to ${section}` }).press("Enter");
  await expect(page.getByRole("checkbox", { name: `Got ${name}` })).toBeVisible();
}

/** Opens a row to change it. */
async function openRow(page: Page, name: string) {
  await page.locator("[data-row]").filter({ hasText: name }).click();
  return page.getByRole("group", { name, exact: true });
}

test("a host starts a plan, and a supply and its to-do are still there after a reload", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event } = await createShower(host.id);
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}`);

  // No plan yet, but the tab is there. The Overview offers the ready-made plan.
  await expect(page.getByRole("link", { name: "Planning" })).toBeVisible();
  const start = page.getByRole("button", { name: "See the plan" });
  await waitForReact(start);
  await start.click();
  await expect(page).toHaveURL(/tab=planning/);
  await expect(page.getByRole("navigation", { name: "Planning" })).toBeVisible();

  // The ready-made plan is on offer, and nothing is saved until a host uses it.
  await page.getByRole("button", { name: "Start from scratch" }).click();
  await expect(page.getByText("No to-dos yet.")).toBeVisible();
  expect(await planRows(event.id)).toEqual([]);

  await addSupply(page, "Seating", "Folding chairs");
  await (await openRow(page, "Folding chairs")).getByRole("button", { name: "More actions for Folding chairs" }).click();
  await page.getByRole("menuitem", { name: "Add a to-do for this" }).click();
  // The to-do opens, already linked to the supply. A person is picked right there, and there's nothing to save.
  const open = page.getByRole("group", { name: "Get the folding chairs", exact: true });
  await open.getByRole("button", { name: "Get the folding chairs: who does it" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Me" }).click();
  await page.keyboard.press("Escape");
  await open.getByRole("button", { name: "Close" }).click();
  await saved(page);

  const rows = await planRows(event.id);
  const supply = rows.find((row) => row.kind === "supply")!;
  const todo = rows.find((row) => row.kind === "todo")!;
  expect(supply.data).toMatchObject({ label: "Folding chairs", group: "Seating", got: false });
  expect(todo.data).toMatchObject({ label: "Get the folding chairs", supplyIds: [supply.id], who: [`host:${host.id}`] });

  // A reload stays on the part that was open.
  await page.reload();
  const row = page.getByRole("listitem").filter({ hasText: "Get the folding chairs" });
  await expect(row.getByText("1 supply")).toBeVisible();
  // Ticking it offers to mark the supply as got, and puts it under Done.
  const tick = row.getByRole("checkbox", { name: "Get the folding chairs is done" });
  await waitForReact(tick);
  await tick.click({ force: true });
  await page.getByRole("button", { name: "Mark as got" }).click();
  await expect(page.getByRole("button", { name: "Done 1" })).toBeVisible();
  await saved(page);
  await expect.poll(async () => (await planRows(event.id)).find((r) => r.kind === "supply")!.data.got).toBe(true);
});

test("a typed line gives a to-do its date and person, a pasted list adds each line, and words save on their own", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event } = await createShower(host.id);
  // With something on the plan, the Summary shows it and not the ready-made one.
  expect((await db.from("event_plans").insert({ event_id: event.id, supply_groups: ["Seating"] })).error).toBeNull();
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=planning`);

  const add = page.getByRole("textbox", { name: "Add a to-do" });
  await waitForReact(add);
  await add.fill("Order the cake the day before @hal");
  await expect(page.getByText("Me", { exact: true })).toBeVisible();
  await add.press("Enter");
  // The cursor stays for the next one.
  await expect(add).toBeFocused();
  await expect(add).toHaveValue("");
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData("text/plain", "- Buy ice\n- Buy cups");
    document.activeElement!.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(page.locator("[data-row]")).toHaveCount(3);

  // The title and the note are kept on leaving them, with no Save button.
  const open = await openRow(page, "Buy ice");
  await open.getByRole("textbox", { name: "To-do" }).fill("Buy two bags of ice");
  await page.getByRole("textbox", { name: "Note", exact: true }).fill("From the corner shop");
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-row]").filter({ hasText: "Buy two bags of ice" })).toBeVisible();
  await saved(page);
  await expect.poll(async () => (await planRows(event.id)).map((row) => row.data.label).sort()).toEqual(["Buy cups", "Buy two bags of ice", "Order the cake"]);

  const rows = await planRows(event.id);
  const dayBefore = new Date(Date.parse(`${event.event_date}T00:00:00Z`) - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  expect(rows.find((row) => row.data.label === "Order the cake")!.data).toMatchObject({ due: dayBefore, who: [`host:${host.id}`] });
  expect(rows.find((row) => row.data.label === "Buy two bags of ice")!.data).toMatchObject({ note: "From the corner shop" });
});

test("asking guests for a supply puts it on the sign-up sheet, and taking it back emails whoever signed up", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event, guest } = await createShower(host.id);
  const { error } = await db.from("event_plans").insert({ event_id: event.id });
  if (error) throw error;
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=planning`);

  await addSupply(page, "Shade", "Pop-up canopy");
  const canopy = await openRow(page, "Pop-up canopy");
  await canopy.getByRole("button", { name: "Pop-up canopy: ask guests to bring it" }).click();
  await page.getByRole("button", { name: "Ask guests to bring it", exact: true }).click();
  await canopy.getByRole("button", { name: "Close" }).click();
  await saved(page);

  // The event gets a sign-up sheet with the supply's row, and its tab.
  const { data: items } = await db.from("signup_items").select("id, label, needed").eq("event_id", event.id);
  expect(items).toEqual([{ id: expect.any(String), label: "Pop-up canopy", needed: 1 }]);
  expect((await planRows(event.id))[0].data).toMatchObject({ askGuests: true, signupItemId: items![0].id });
  await expect(page.getByRole("link", { name: "Sign-ups" })).toBeVisible();
  await expect(page.getByText("Guests · 0 of 1")).toBeVisible();

  // A guest takes it. The supply's row then names them.
  const claimed = await db.from("signup_claims").insert({ item_id: items![0].id, guest_id: guest.id, note: null });
  expect(claimed.error).toBeNull();
  await page.reload();
  await expect(page.getByText("Gail Guest · 1 of 1")).toBeVisible();

  // Taking it off the sheet asks first, and says who hears about it.
  await (await openRow(page, "Pop-up canopy")).getByRole("button", { name: "Pop-up canopy: guests are asked. Change" }).click();
  await page.getByRole("button", { name: "Stop asking guests" }).click();
  const dialog = page.getByRole("dialog", { name: /^Stop asking guests/ });
  await expect(dialog).toContainText("Gail Guest signed up for it. They'll get an email.");
  await dialog.getByRole("button", { name: "Stop asking" }).click();
  await saved(page);

  const { data: left } = await db.from("signup_items").select("id").eq("event_id", event.id);
  expect(left).toEqual([]);
  expect((await planRows(event.id))[0].data).toMatchObject({ askGuests: false, signupItemId: null });
  const email = await waitForEmail(guest.email, /^Change to your sign-up/);
  expect(email.html).toContain("Pop-up canopy");
});

test("a picked place goes on the invitation only when the host says so", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event } = await createShower(host.id);
  // With something on the plan, the Summary shows it and not the ready-made one.
  const { error } = await db.from("event_plans").insert({ event_id: event.id, supply_groups: ["Seating"] });
  if (error) throw error;
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=planning`);

  // The Summary shows the invitation's place, and opens the places to compare.
  const place = page.getByRole("button", { name: "Glinda's house" });
  await waitForReact(place);
  await place.click();
  await page.getByRole("textbox", { name: "Add a place" }).fill("The community hall");
  await page.getByRole("textbox", { name: "Add a place" }).press("Enter");
  await page.getByRole("textbox", { name: "Address" }).fill("200 Poppy Lane, San Jose");
  await page.getByRole("textbox", { name: "Fits about" }).fill("60");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Pick this place" }).click();
  await saved(page);

  // Picked on the plan. The invitation still has the old place.
  await expect(page.getByText("The invitation says Glinda's house.")).toBeVisible();
  const before = await db.from("events").select("location_name").eq("id", event.id).single();
  expect(before.data?.location_name).toBe("Glinda's house");

  await page.getByRole("button", { name: "Put it on the invitation" }).click();
  await expect(page.getByText("Picked, and on the invitation")).toBeVisible();
  const after = await db.from("events").select("location_name, location_address, location_place_id").eq("id", event.id).single();
  expect(after.data).toEqual({ location_name: "The community hall", location_address: "200 Poppy Lane, San Jose", location_place_id: null });
});

test("a co-host who can only view sees the plan and can't change it", async ({ page }) => {
  const owner = await createAccount("Olive Owner");
  const viewer = await createAccount("Vic Viewer");
  const { event } = await createShower(owner.id);
  const supplyId = randomUUID();
  expect((await db.from("event_plans").insert({ event_id: event.id, supply_groups: ["Seating"] })).error).toBeNull();
  expect(
    (
      await db.from("event_plan_rows").insert([
        { id: supplyId, event_id: event.id, kind: "supply", position: 0, data: { group: "Seating", label: "Folding chairs", who: `host:${owner.id}` } },
        { id: randomUUID(), event_id: event.id, kind: "todo", position: 0, data: { label: "Book the rentals", supplyIds: [supplyId], who: [`host:${viewer.id}`] } },
      ])
    ).error,
  ).toBeNull();
  expect((await db.from("event_hosts").insert({ event_id: event.id, user_id: viewer.id, role: "view" })).error).toBeNull();

  await signIn(page, viewer);
  await page.goto(`/dashboard/events/${event.id}?tab=planning`);
  // The summary shows what's next, with nothing in it to click, and leads to the other parts.
  await expect(page.getByText("Book the rentals")).toBeVisible();
  await expect(page.locator("[inert]").getByRole("checkbox", { name: "Book the rentals is done" })).toBeAttached();
  // They can read what someone has, and not send it: that saves when it was sent.
  const helpers = page.getByRole("list", { name: "Helpers" });
  await helpers.getByRole("button", { name: /^Olive Owner/ }).click();
  await expect(helpers.getByText(/TO GET/)).toBeVisible();
  await expect(helpers.getByRole("button")).toHaveCount(1);
  await openPart(page, "Supplies");
  await expect(page.getByText("Folding chairs")).toBeVisible();
  // Whoever has it shows by their initials, and nothing there can be used.
  await expect(page.getByTitle("Olive Owner")).toBeVisible();
  // The list is there with nothing in it to click or type in (src/components/read-only.tsx).
  await expect(page.locator("[inert]").getByRole("checkbox", { name: "Got Folding chairs" })).toBeAttached();
  await expect(page.locator("[inert]").getByRole("textbox", { name: "Add to Seating" })).toBeAttached();
  expect(await page.getByRole("checkbox", { name: "Got Folding chairs" }).evaluate((box) => box.closest("[inert]") !== null)).toBe(true);
});

test("a baby shower starts with a ready-made plan that follows its date and keeps what a host changed", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event } = await createShower(host.id);
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}`);
  const see = page.getByRole("button", { name: "See the plan" });
  await waitForReact(see);
  await see.click();

  const setup = page.getByRole("region", { name: "Ready-made plan" });
  await setup.getByRole("button", { name: "Park or yard" }).click();
  // The times come from the invitation's start.
  await expect(setup.getByRole("button", { name: "3 hours" })).toContainText("2 – 5 PM");
  await setup.getByRole("textbox", { name: "About how many people" }).fill("24");
  await setup.getByRole("button", { name: "See the whole plan" }).click();
  await setup.getByRole("button", { name: /^To-dos/ }).click();
  await expect(page.getByRole("dialog").getByText("Choose the spot")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  // Changing a choice saves nothing yet.
  expect(await planRows(event.id)).toEqual([]);
  await setup.getByRole("button", { name: "Use this plan" }).click();
  await saved(page);
  await expect(page.getByText("24 people · Park or yard · Light bites · 3 hours")).toBeVisible();

  const rows = await planRows(event.id);
  const named = (key: string) => rows.find((row) => row.data.key === key)!;
  expect(named("seat.chairs").data).toMatchObject({ label: "Chairs", quantity: 24, source: "rent" });
  expect(named("todo.rentals").data.supplyIds).toEqual([named("seat.chairs").id, named("seat.tables").id]);
  // Only the hosts' plan changed: nothing went on the sign-up sheet.
  expect((await db.from("signup_items").select("id").eq("event_id", event.id)).data).toEqual([]);

  // The event has a date, a place and a guest, so nobody has to tick those.
  await openPart(page, "To-dos");
  await page.getByRole("button", { name: /^Done \d/ }).click();
  await expect(page.getByRole("checkbox", { name: "Pick the date and time is done" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Make the guest list is done" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Send the invitations is done" })).not.toBeChecked();
  await expect(page.getByRole("list", { name: "Past due" })).toHaveCount(0);

  // The party moves, and the times on its schedule move with it.
  await openPart(page, "Schedule");
  await expect(page.getByRole("button", { name: /2:00 PM\s*Guests arrive/ })).toBeVisible();
  expect((await db.from("events").update({ start_time: "11:00" }).eq("id", event.id)).error).toBeNull();

  // A host renames the chairs. More people then changes the count, and not the name.
  const chairs = named("seat.chairs");
  expect((await db.from("event_plan_rows").update({ data: { ...chairs.data, label: "White chairs" } }).eq("id", chairs.id)).error).toBeNull();
  await page.reload();
  await openPart(page, "Schedule");
  await expect(page.getByRole("button", { name: /11:00 AM\s*Guests arrive/ })).toBeVisible();
  await openPart(page, "Summary");
  await page.getByRole("button", { name: "Change the plan" }).click();
  // Later on it opens as the whole plan. A card opens its choices.
  await setup.getByRole("button", { name: /^The basics 24 people/ }).click();
  const people = page.getByRole("dialog").getByRole("textbox", { name: "About how many people" });
  await people.fill("30");
  await people.press("Enter");
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await setup.getByRole("button", { name: "Update the plan" }).click();
  await saved(page);
  const after = (await planRows(event.id)).filter((row) => row.data.key === "seat.chairs");
  expect(after).toHaveLength(1);
  expect(after[0]).toMatchObject({ id: chairs.id, data: { label: "White chairs", quantity: 30 } });

  // An activity brings what it needs, and its time on the schedule.
  await openPart(page, "Activities");
  await page.getByRole("button", { name: "Ideas" }).click();
  await page.getByRole("button", { name: "Add Guess the baby food" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const food = await openRow(page, "Guess the baby food");
  await expect(food.getByRole("button", { name: /Jars of baby food/ })).toBeVisible();
  await expect(food.getByRole("list", { name: "When it is and what it needs" }).getByRole("button", { name: /^\d+:\d\d [AP]M$/ })).toBeVisible();
  await saved(page);

  // Removing it takes all of that off again.
  await food.getByRole("button", { name: "More actions for Guess the baby food" }).click();
  await page.getByRole("menuitem", { name: "Remove" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await saved(page);
  await expect.poll(async () => (await planRows(event.id)).filter((row) => String(row.data.key).includes("baby-food"))).toEqual([]);
});

test("a game is written once: the schedule and its supplies link to it, and a link lands on its row", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const other = await createAccount("Cleo Cohost");
  const { event } = await createShower(host.id);
  const ids = { chairs: randomUUID(), book: randomUUID() };
  expect((await db.from("event_plans").insert({ event_id: event.id, supply_groups: ["Seating"] })).error).toBeNull();
  expect((await db.from("event_hosts").insert({ event_id: event.id, user_id: other.id, role: "edit" })).error).toBeNull();
  const row = (id: string, kind: string, position: number, data: object) => ({ id, event_id: event.id, kind, position, data });
  const { error } = await db.from("event_plan_rows").insert([
    // Enough of them that the linked one starts out of sight.
    ...Array.from({ length: 25 }, (_, i) => row(randomUUID(), "supply", i, { group: "Seating", label: `Thing ${i + 1}`, who: `host:${host.id}` })),
    row(ids.chairs, "supply", 25, { group: "Seating", label: "Folding chairs", who: `host:${other.id}` }),
    ...Array.from({ length: 25 }, (_, i) => row(randomUUID(), "todo", 26 + i, { label: `Job ${i + 1}` })),
    row(ids.book, "todo", 51, { label: "Book the rentals", who: [`host:${host.id}`], supplyIds: [ids.chairs] }),
  ]);
  expect(error).toBeNull();
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=planning`);

  // Only mine: the chairs, which are Cleo's, aren't in it.
  await openPart(page, "To-dos");
  await page.getByRole("group", { name: "Show" }).getByRole("button", { name: "Me" }).click();
  await expect(page.locator("[data-row]")).toHaveCount(1);
  await (await openRow(page, "Book the rentals")).getByRole("button", { name: /^Folding chairs/ }).click();
  // The link opens the chairs in view, whatever the filter was, and leads back.
  const chairs = page.getByRole("group", { name: "Folding chairs", exact: true });
  await expect(chairs).toBeInViewport({ ratio: 1 });
  await expect(chairs).toBeFocused();
  await chairs.getByRole("button", { name: "Back to Book the rentals" }).click();
  await expect(page.getByRole("group", { name: "Book the rentals", exact: true })).toBeInViewport({ ratio: 1 });

  // A save after changing parts leaves the page where it is. Next would scroll it to the top.
  await page.getByRole("checkbox", { name: "Job 20 is done" }).scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(200);
  await page.getByRole("checkbox", { name: "Job 20 is done" }).click({ force: true });
  await expect.poll(async () => (await planRows(event.id)).find((r) => r.data.label === "Job 20")!.data.status).toBe("done");
  // The page's answer comes back just after the save.
  await saved(page);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(200);

  // A game, with a supply added from it.
  await openPart(page, "Activities");
  await page.getByRole("textbox", { name: "Add a game or activity" }).fill("Trivia 20 min");
  await page.getByRole("textbox", { name: "Add a game or activity" }).press("Enter");
  const trivia = await openRow(page, "Trivia");
  await trivia.getByRole("button", { name: "Trivia: choose its supplies" }).click();
  await page.getByRole("textbox", { name: "Find or add a supply" }).fill("Question cards");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(trivia.getByRole("button", { name: /^Question cards/ })).toBeVisible();

  // The schedule offers it, and shows what it uses without anyone typing it again.
  await openPart(page, "Schedule");
  await page.getByRole("group", { name: "Activities to add" }).getByRole("button", { name: "Trivia" }).click();
  const time = page.getByRole("group", { name: "Trivia", exact: true });
  await expect(time.getByRole("list", { name: "What it uses" }).getByRole("button", { name: /^(Trivia|Question cards)/ })).toHaveCount(2);

  // "Saved" may still be from the change before, so wait for the last row itself.
  await expect.poll(async () => (await planRows(event.id)).some((r) => r.kind === "time")).toBe(true);
  const rows = await planRows(event.id);
  const game = rows.find((r) => r.kind === "activity")!;
  const cards = rows.find((r) => r.data.label === "Question cards")!;
  expect(game.data).toMatchObject({ label: "Trivia", minutes: 20, supplyIds: [cards.id] });
  expect(rows.find((r) => r.kind === "time")!.data).toMatchObject({ label: "Trivia", activityIds: [game.id], supplyIds: [], until: null });

  // Something that runs all party goes out at the start and stays out, until a time the host picks.
  await openPart(page, "Activities");
  await page.getByRole("textbox", { name: "Add a game or activity" }).fill("Photo corner");
  await page.getByRole("textbox", { name: "Add a game or activity" }).press("Enter");
  await (await openRow(page, "Photo corner")).getByRole("button", { name: "Photo corner: how long" }).click();
  await page.getByRole("button", { name: "All party" }).click();
  await openPart(page, "Schedule");
  await page.getByRole("group", { name: "Activities to add" }).getByRole("button", { name: "Photo corner" }).click();
  const photos = page.getByRole("group", { name: "Photo corner", exact: true });
  await photos.getByRole("button", { name: "Photo corner: stays out. All party. Change" }).click();
  await page.getByLabel("Until", { exact: true }).fill("16:00");
  await page.keyboard.press("Escape");
  await photos.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("list", { name: "The party" }).getByText("Until 4:00 PM")).toBeVisible();
  await expect
    .poll(async () => (await planRows(event.id)).find((r) => r.kind === "time" && r.data.label === "Photo corner")?.data)
    .toMatchObject({ time: "14:00", until: "16:00" });
});

test("parents planning their own shower start as its hosts, and keep their picks while they look around", async ({ page }) => {
  const parent = await createAccount("Pat Parent");
  const { event } = await createShower(parent.id);
  // Their own registry is on the invitation, so the shower is for them.
  const { registry } = await createWishlist(parent.id);
  expect((await db.from("event_registries").insert({ event_id: event.id, registry_id: registry.id, linked_by: parent.id })).error).toBeNull();
  await signIn(page, parent);
  await page.goto(`/dashboard/events/${event.id}?tab=planning`);
  const setup = page.getByRole("region", { name: "Ready-made plan" });
  const next = setup.getByRole("button", { name: "Next" });
  await waitForReact(next);
  await expect(setup.getByRole("checkbox", { name: "The parents" })).toBeChecked();
  await expect(setup.getByRole("checkbox", { name: "Friends or family" })).not.toBeChecked();

  await setup.getByRole("button", { name: "Park or yard" }).click();
  await next.click();
  await expect(setup.getByRole("button", { name: "Next" })).toBeVisible();
  await openPart(page, "To-dos");
  await expect(setup).toHaveCount(0);
  await openPart(page, "Summary");
  // Back on the step they left, with what they picked.
  await expect(setup.locator('[aria-current="step"]')).toHaveAccessibleName("Must-haves");
  await setup.getByRole("button", { name: "Use this plan" }).click();
  await saved(page);
  await expect(page.getByText(/· Park or yard ·/)).toBeVisible();
  // They know what they'd like, so nobody has to ask them.
  expect((await planRows(event.id)).map((row) => row.data.key)).not.toContain("todo.wishes");
});

test("a host who wants it easy gets a shorter plan, and can go back to the full one", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event } = await createShower(host.id);
  expect((await db.from("event_plans").insert({ event_id: event.id })).error).toBeNull();
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=planning`);
  const setup = page.getByRole("region", { name: "Ready-made plan" });
  const easy = setup.getByRole("radio", { name: "Keep it easy" });
  await waitForReact(easy);
  await expect(setup.getByRole("radio", { name: "The full plan" })).toBeChecked();
  await easy.click();
  await expect(setup.getByText(/^About \d+ to-dos\. Order the food/)).toBeVisible();
  await setup.getByRole("button", { name: "Use this plan" }).click();
  await saved(page);
  const kept = async () => {
    const rows = await planRows(event.id);
    return { todos: rows.filter((row) => row.kind === "todo").length, keys: rows.map((row) => row.data.key) };
  };
  const short = await kept();
  expect(short.todos).toBeLessThan(16);
  expect(short.keys).toContain("food.trays");
  expect(short.keys).not.toContain("food.quiches");

  const change = page.getByRole("button", { name: "Change the plan" });
  await change.click();
  // The card, not the step of the same name above it.
  await setup.getByRole("button", { name: /^The basics .*people/ }).click();
  await page.getByRole("dialog").getByRole("radio", { name: "The full plan" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await setup.getByRole("button", { name: "Update the plan" }).click();
  await expect.poll(async () => (await kept()).todos).toBeGreaterThan(20);
  const full = await kept();
  expect(full.keys).toContain("food.quiches");
  expect(full.keys).not.toContain("food.trays");
});

test("a host can go through the plan a step at a time and make it theirs", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event } = await createShower(host.id);
  expect((await db.from("event_plans").insert({ event_id: event.id })).error).toBeNull();
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=planning`);
  const setup = page.getByRole("region", { name: "Ready-made plan" });
  const next = setup.getByRole("button", { name: "Next" });
  await waitForReact(next);

  // The parents and their friends host together, so it can't be a surprise.
  await expect(setup.getByRole("checkbox", { name: "It's a surprise" })).toBeVisible();
  await setup.getByRole("checkbox", { name: "The parents" }).click();
  await expect(setup.getByRole("checkbox", { name: "Friends or family" })).toBeChecked();
  await expect(setup.getByRole("checkbox", { name: "It's a surprise" })).toHaveCount(0);

  // What has to be there, picked or typed, and what to skip.
  await next.click();
  await setup.getByRole("button", { name: "A group photo" }).click();
  await setup.getByRole("textbox", { name: /What has to be there/ }).fill("Grandma's lemon cake");
  await setup.getByRole("textbox", { name: /What has to be there/ }).press("Enter");
  await setup.getByRole("button", { name: "Balloons" }).click();
  // Leaving the field keeps what was typed.
  await setup.getByRole("textbox", { name: /What would you skip/ }).fill("Pink and blue");
  await expect(setup.getByText("Ask the parents")).toHaveCount(1);

  // Any invitation picture can be the look, not only the ones for babies.
  await next.click();
  await setup.getByRole("button", { name: "All 46 pictures" }).click();
  await setup.getByRole("button", { name: "Show all 46" }).click();
  await setup.getByRole("button", { name: "Desert sunset" }).click();
  await setup.getByRole("checkbox", { name: /Use it on the invitation too/ }).click({ force: true });

  await next.click();
  await setup.getByRole("checkbox", { name: /Mini quiches/ }).click();

  // A game says how it goes before anyone adds it.
  await next.click();
  await setup.getByRole("button", { name: "Open them later" }).click();
  await setup.getByRole("button", { name: /^Show \d+ more/ }).click();
  await setup.getByRole("button", { name: "How Name that tune works" }).click();
  await expect(page.getByRole("dialog")).toContainText("Play ten seconds of a song");
  await page.getByRole("dialog").getByRole("button", { name: "Add it" }).click();

  // Handing out the parts is a step of its own, and can be left for later (e2e/plan-helpers.spec.ts).
  await next.click();
  await expect(setup.getByRole("heading", { name: "Who's helping?" })).toBeVisible();

  // The day: gifts are off it, and a longer cake takes its time from the talking.
  await next.click();
  const day = setup.getByRole("list", { name: "The day" });
  await expect(day).toContainText("Name that tune");
  await expect(day).not.toContainText("Open gifts");
  const cake = day.getByRole("button", { name: /^Cake and a toast/ });
  await expect(cake).toContainText("10 min");
  await cake.click();
  for (let i = 0; i < 3; i++) await day.getByRole("button", { name: "5 minutes more" }).click();
  await expect(cake).toContainText("25 min");
  // Past the group photo, then past the songs.
  for (let i = 0; i < 2; i++) await day.getByRole("button", { name: "Earlier" }).click();
  await setup.getByRole("button", { name: "Use this plan" }).click();
  await saved(page);

  const rows = await planRows(event.id);
  const named = (key: string) => rows.find((row) => row.data.key === key)?.data;
  expect(named("food.quiches")).toBeUndefined();
  expect(named("time.gifts")).toBeUndefined();
  expect(named("todo.want.grandma-s-lemon-cake")).toMatchObject({ label: "Grandma's lemon cake", priority: "high" });
  expect(named("time.group-photo")).toBeTruthy();
  expect(named("decor.balloons")).toBeUndefined();
  expect(named("note.skip")).toMatchObject({ body: "Balloons\nPink and blue" });
  expect(named("activity.songs.2")).toBeTruthy();
  expect(named("decor.wall")).toMatchObject({ label: "Paper suns and cactuses to hang" });
  expect(named("todo.thanks-helpers")).toBeTruthy();
  const at = (key: string) => Number(named(key)!.fromStart);
  expect(at("time.cake")).toBeLessThan(at("time.activity.songs"));
  expect(at("time.activity.songs") - at("time.cake")).toBe(25);
  // It still ends when the plan says.
  expect(at("time.cleanup")).toBe(180);
  await expect.poll(async () => (await db.from("events").select("design").eq("id", event.id).single()).data!.design?.scene).toBe("print-desert");

  // It all comes back when the plan is opened again.
  await page.reload();
  const change = page.getByRole("button", { name: "Change the plan" });
  await waitForReact(change);
  await change.click();
  await setup.getByRole("button", { name: /^The look Desert sunset/ }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: /Desert sunset/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await setup.getByRole("button", { name: /^Things to get/ }).click();
  const quiches = page.getByRole("dialog").getByRole("checkbox", { name: /Mini quiches/ });
  await expect(quiches).not.toBeChecked();
  await quiches.click();
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await setup.getByRole("button", { name: "Update the plan" }).click();
  await expect(async () => expect((await planRows(event.id)).some((row) => row.data.key === "food.quiches")).toBe(true)).toPass();
});

test("guests see nothing of the plan", async ({ page, browser }) => {
  const host = await createAccount("Hal Host");
  const { event } = await createShower(host.id);
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}`);
  const see = page.getByRole("button", { name: "See the plan" });
  await waitForReact(see);
  await see.click();
  await page.getByRole("button", { name: "Use this plan" }).click();
  await saved(page);

  const guest = await browser.newContext();
  const invitation = await guest.newPage();
  await invitation.goto(`/e/${event.slug}`);
  await expect(invitation.getByRole("heading", { name: /^Baby shower/ }).first()).toBeVisible();
  expect(await invitation.content()).not.toMatch(/Mini quiches|Woodland friends|Guests arrive and get a drink/);
  await guest.close();
});

test("a potluck's dishes go on the sign-up sheet only when the host says so, and stay when the plan changes", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event } = await createShower(host.id);
  expect((await db.from("event_plans").insert({ event_id: event.id })).error).toBeNull();
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=planning`);

  const setup = page.getByRole("region", { name: "Ready-made plan" });
  const foodStep = setup.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: "Food" });
  await waitForReact(foodStep);
  await foodStep.click();
  await setup.getByRole("radio", { name: "Potluck" }).click();
  await setup.getByRole("checkbox", { name: /Put the dishes on the sign-up sheet/ }).click({ force: true });
  await setup.getByRole("button", { name: "Use this plan" }).click();
  await saved(page);

  const sheet = async () => (await db.from("signup_items").select("id, label, needed").eq("event_id", event.id).order("sort_order")).data!;
  const asked = await sheet();
  // For 20 people: about one main for every six, a side for every eight and a dessert for every twelve.
  expect(asked.map(({ label, needed }) => [label, needed])).toEqual([
    ["Finger food to share", 4],
    ["Salad, vegetables or fruit to share", 3],
    ["Dessert to share", 2],
  ]);

  // Guests may have taken one, so ordering food instead leaves them where they are.
  await page.getByRole("button", { name: "Change the plan" }).click();
  await setup.getByRole("button", { name: /^Food Light bites/ }).click();
  await page.getByRole("dialog").getByRole("radio", { name: "Order it" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await setup.getByRole("button", { name: "Update the plan" }).click();
  await saved(page);
  await expect(async () => expect((await planRows(event.id)).some((row) => row.data.key === "food.quiches")).toBe(true)).toPass();
  expect(await sheet()).toEqual(asked);
});

test("the Planning tab shows from the start, hiding it from Settings keeps the plan, and showing it brings everything back", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event } = await createShower(host.id);
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=settings`);

  // The tab shows before anyone starts a plan.
  const planningTab = page.getByRole("link", { name: "Planning" });
  const toggle = page.getByRole("switch", { name: "Planning tab" });
  await waitForReact(toggle);
  await expect(toggle).toBeChecked();
  await expect(planningTab).toBeVisible();

  // Every hint the switch shows from here on, so one that flashes by is caught too.
  const planSaved = "Your plan is saved. Turn this on to see it again.";
  const nothingPlanned = "A theme, to-dos, supplies, a schedule and costs.";
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { planningHints: seen });
    const note = () => {
      const id = document.querySelector('[role="switch"][aria-label="Planning tab"]')?.getAttribute("aria-describedby");
      const hint = id && document.getElementById(id)?.textContent;
      if (hint && hint !== seen.at(-1)) seen.push(hint);
    };
    new MutationObserver(note).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  const hintsSeen = () => page.evaluate(() => (window as unknown as { planningHints: string[] }).planningHints.splice(0));

  // Hiding it with nothing planned is saved too, and doesn't claim there's a plan.
  await toggle.click({ force: true });
  await expect(planningTab).toHaveCount(0);
  await expect(page.getByText(nothingPlanned)).toBeVisible();
  const hidden = async () => (await db.from("event_plans").select("hidden").eq("event_id", event.id).maybeSingle()).data;
  await expect.poll(hidden).toEqual({ hidden: true });
  expect(await hintsSeen()).not.toContain(planSaved);
  await toggle.click({ force: true });
  await expect(planningTab).toBeVisible();
  await expect.poll(hidden).toEqual({ hidden: false });
  await planningTab.click();
  await addSupply(page, "Seating", "Folding chairs");

  // Hidden right after a change, which is still saved.
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await hintsSeen();
  await toggle.click({ force: true });
  await expect(planningTab).toHaveCount(0);
  await expect(page.getByText(planSaved)).toBeVisible();
  await expect.poll(async () => (await planRows(event.id)).map((row) => row.data.label)).toEqual(["Folding chairs"]);
  const { data: plan } = await db.from("event_plans").select("hidden").eq("event_id", event.id).single();
  expect(plan).toEqual({ hidden: true });
  await page.waitForLoadState("networkidle");
  await expect(page.getByText(planSaved)).toBeVisible();
  expect(await hintsSeen()).not.toContain(nothingPlanned);

  // A link to the tab opens the Overview, which doesn't offer to start over.
  await page.goto(`/dashboard/events/${event.id}?tab=planning`);
  await expect(page.getByRole("heading", { name: "RSVPs" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^(Start planning|See the plan)$/ })).toHaveCount(0);

  await page.goto(`/dashboard/events/${event.id}?tab=settings`);
  await waitForReact(toggle);
  await expect(toggle).not.toBeChecked();
  await expect(page.getByText(planSaved)).toBeVisible();
  await toggle.click({ force: true });
  await planningTab.click();
  await openPart(page, "Supplies");
  await expect(page.getByRole("checkbox", { name: "Got Folding chairs" })).toBeAttached();
});

test("the day-of sheet prints on one page, copies as text, and keeps costs and unpicked notes off", async ({ page, context }) => {
  const host = await createAccount("Hal Host");
  const viewer = await createAccount("Vic Viewer");
  const { event, guest } = await createShower(host.id);
  expect((await db.from("event_plans").insert({ event_id: event.id, supply_groups: ["Food"] })).error).toBeNull();
  const row = (kind: string, position: number, data: object) => ({ id: randomUUID(), event_id: event.id, kind, position, data });
  const { error } = await db.from("event_plan_rows").insert([
    // Fifteen times, from an hour before the party. They follow its 2:00 start.
    ...Array.from({ length: 15 }, (_, i) => row("time", i, { label: `Step ${i + 1}`, time: "00:00", fromStart: (i - 4) * 15, who: i % 2 ? `host:${host.id}` : null })),
    row("supply", 15, { label: "Cake", group: "Food", who: `guest:${guest.id}`, cost: 8512, paidBy: `host:${host.id}`, note: "Paid 8512" }),
    row("supply", 16, { label: "Ice", group: "Food" }),
    row("note", 17, { title: "Where to park", body: "Use the school lot." }),
    row("note", 18, { title: "The surprise", body: "Keep it quiet." }),
  ]);
  expect(error).toBeNull();
  expect((await db.from("event_hosts").insert({ event_id: event.id, user_id: viewer.id, role: "view" })).error).toBeNull();

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=planning&part=schedule`);
  const open = page.getByRole("button", { name: "Day-of sheet" });
  await waitForReact(open);
  await open.click();
  await expect(page).toHaveURL(/part=sheet/);
  const sheet = page.getByRole("article", { name: /^Day-of sheet for/ });
  await expect(sheet).toContainText("1 Yellow Brick Rd, San Jose, CA 95131");
  await expect(sheet.getByRole("region", { name: "Schedule" }).getByRole("listitem")).toHaveCount(15);
  await expect(sheet.getByRole("listitem").filter({ hasText: "Step 5" })).toContainText("2:00 PM");
  // The host reading it is named, since someone else reads the paper.
  await expect(sheet.getByRole("listitem").filter({ hasText: "Step 2" })).toContainText("Hal Host");
  await expect(sheet.getByText("Brings: Cake")).toBeVisible();
  await expect(page.getByText("1 supply has no one yet, so it isn't here.")).toBeVisible();

  await expect(sheet).not.toContainText("Use the school lot.");
  await page.getByRole("button", { name: "Where to park" }).click();
  await expect(sheet).toContainText("Use the school lot.");
  await saved(page);

  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy as text" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain("2:00 PM: Step 5");
  expect(text).toContain("Gail Guest\nBrings: Cake");
  expect(text).toContain("Where to park\nUse the school lot.");
  expect(text).not.toMatch(/8512|Ice|surprise|https?:/);
  await expect(sheet).not.toContainText(/8512|Ice|surprise/);

  for (const format of ["Letter", "A4"]) {
    const pdf = (await page.pdf({ format })).toString("latin1");
    expect(pdf.match(/\/Type\s*\/Page\b/g), format).toHaveLength(1);
  }
  // Paper gets the sheet and nothing else on the page.
  await page.emulateMedia({ media: "print" });
  await expect(sheet).toBeVisible();
  await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
  await expect(page.getByRole("link", { name: "Settings", exact: true })).toBeHidden();
  await page.emulateMedia({ media: null });

  // A co-host who can only view prints the same sheet, and can't pick the notes.
  await context.clearCookies();
  await signIn(page, viewer);
  await page.goto(`/dashboard/events/${event.id}?tab=planning`);
  const link = page.getByRole("button", { name: "Day-of sheet" });
  await waitForReact(link);
  await link.click();
  await expect(sheet).toContainText("Use the school lot.");
  await expect(page.getByRole("button", { name: "Where to park" })).toHaveCount(0);
  await page.evaluate(() => {
    window.print = () => document.body.setAttribute("data-printed", "");
  });
  await page.getByRole("button", { name: "Print" }).click();
  await expect(page.locator("body[data-printed]")).toBeAttached();

  // Guests see none of it.
  await context.clearCookies();
  await page.goto(`/e/${event.slug}`);
  await expect(page.getByRole("heading", { name: /^Baby shower/ }).first()).toBeVisible();
  expect(await page.content()).not.toMatch(/Step 5|school lot|Day-of sheet/);
});

const day = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** Puts rows on an event's plan, as if a host had added them. */
async function plant(eventId: string, rows: { id?: string; kind: string; data: Record<string, unknown> }[], fields: Record<string, unknown> = {}) {
  const { error } = await db.from("event_plans").insert({ event_id: eventId, ...fields });
  if (error) throw error;
  const { error: rowsError } = await db
    .from("event_plan_rows")
    .insert(rows.map((row, position) => ({ id: randomUUID(), position, ...row, event_id: eventId })));
  if (rowsError) throw rowsError;
}

test('"Needs you" names a host\'s own to-do that\'s due, and opens the to-dos', async ({ page }) => {
  const host = await createAccount("Hal Host");
  const venue = await createAccount("Vera Venue");
  const { event } = await createShower(host.id);
  await db.from("event_hosts").insert({ event_id: event.id, user_id: venue.id, role: "view" });
  await plant(event.id, [
    { kind: "todo", data: { label: "Book the caterer", who: [`host:${host.id}`], due: day(-5) } },
    { kind: "todo", data: { label: "Measure the yard", who: [`host:${venue.id}`], due: day(-5) } },
    { kind: "todo", data: { label: "Borrow a tent", who: [`host:${venue.id}`], due: day(-4) } },
    { kind: "todo", data: { label: "Order the cake", who: [`host:${host.id}`], due: day(20) } },
  ]);

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}`);
  const line = page.getByRole("link", { name: "Past due: Book the caterer" });
  await waitForReact(line);
  await line.click();
  await expect(page).toHaveURL(/\?tab=planning&part=todos$/);
  await expect(page.getByRole("region", { name: "To-dos" })).toBeVisible();

  // From another part of the tab, the line still opens the to-dos.
  await openPart(page, "Costs");
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await line.click();
  await expect(page.getByRole("region", { name: "To-dos" })).toBeVisible();

  // Once it's done, the Overview says nothing about it.
  await page.getByRole("checkbox", { name: "Book the caterer is done" }).click({ force: true });
  await saved(page);
  await page.goto(`/dashboard/events/${event.id}`);
  await expect(page.getByRole("heading", { name: "RSVPs" })).toBeVisible();
  await expect(line).toHaveCount(0);

  // A co-host who can only look has their own.
  await page.context().clearCookies();
  await signIn(page, venue);
  await page.goto(`/dashboard/events/${event.id}`);
  await expect(page.getByRole("link", { name: "2 of your to-dos are past due" })).toBeVisible();

  // And nothing once the tab is hidden.
  await db.from("event_plans").update({ hidden: true }).eq("event_id", event.id);
  await page.reload();
  await expect(page.getByRole("heading", { name: "RSVPs" })).toBeVisible();
  await expect(page.getByRole("link", { name: /to-dos are past due/ })).toHaveCount(0);
});

test('"Plan it again" copies the plan to the new event and starts it over', async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event, guest } = await createShower(host.id);
  const [chairs, cake, picture] = [randomUUID(), randomUUID(), randomUUID()];
  const item = randomUUID();
  await db.from("signup_sheets").insert({ event_id: event.id, title: "Sign-ups" });
  const { error } = await db.from("signup_items").insert({ id: item, event_id: event.id, label: "Cake", needed: 1 });
  if (error) throw error;
  await plant(
    event.id,
    [
      { id: chairs, kind: "supply", data: { label: "Folding chairs", group: "Seating", who: `guest:${guest.id}`, got: true, cost: 80, paidBy: `host:${host.id}` } },
      { id: cake, kind: "supply", data: { label: "Cake", group: "Food", askGuests: true, signupItemId: item } },
      { kind: "todo", data: { label: "Pick up the chairs", who: [`host:${host.id}`], due: day(23), status: "done", supplyIds: [chairs] } },
      { kind: "cost", data: { label: "Photographer", amount: 200, paidBy: `host:${host.id}` } },
      { id: picture, kind: "picture", data: { src: null, caption: "Arch", link: "https://example.com/arch" } },
    ],
    { theme: { name: "Garden party", colors: [], note: "" }, supply_groups: ["Seating", "Food"] },
  );

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}`);
  const dialog = page.getByRole("dialog", { name: "Plan it again" });
  await expect(async () => {
    await page.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: "Plan it again" }).click({ timeout: 1000 });
    await expect(dialog).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(dialog.getByRole("checkbox", { name: /^Planning tab/ })).toBeChecked();
  await dialog.getByLabel("New date (optional)").fill(day(130));
  await dialog.getByRole("button", { name: "Make the event" }).click();
  await page.waitForURL(/\/dashboard\/events\/[0-9a-f-]+\/edit$/);

  const { data: copy } = await db.from("events").select("id").eq("repeated_from", event.id).single();
  const [{ data: newGuest }, { data: newItem }, { data: plan }, rows] = await Promise.all([
    db.from("event_guests").select("id").eq("event_id", copy!.id).single(),
    db.from("signup_items").select("id, label").eq("event_id", copy!.id).single(),
    db.from("event_plans").select("theme, supply_groups, hidden").eq("event_id", copy!.id).single(),
    planRows(copy!.id),
  ]);
  expect(plan).toMatchObject({ theme: { name: "Garden party" }, supply_groups: ["Seating", "Food"], hidden: false });
  const row = (label: string) => rows.find((r) => r.data.label === label || r.data.caption === label)!;
  expect(rows.map((r) => r.kind).sort()).toEqual(["picture", "supply", "supply", "todo"]);
  expect(row("Folding chairs").id).not.toBe(chairs);
  expect(row("Folding chairs").data).toMatchObject({ who: `guest:${newGuest!.id}`, got: false, cost: null, paidBy: null });
  expect(row("Cake").data).toMatchObject({ askGuests: true, signupItemId: newItem!.id });
  // Still a week before the party.
  expect(row("Pick up the chairs").data).toMatchObject({ who: [`host:${host.id}`], due: day(123), status: "todo", supplyIds: [row("Folding chairs").id] });
  // The old event's plan is as it was.
  expect((await planRows(event.id)).find((r) => r.id === chairs)!.data).toMatchObject({ got: true, cost: 80 });

  await page.goto(`/dashboard/events/${copy!.id}?tab=planning&part=supplies`);
  await expect(page.getByRole("checkbox", { name: "Got Folding chairs" })).not.toBeChecked();
});
