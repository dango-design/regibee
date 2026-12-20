// The map on the hosts' Planning tab: a ready-made shape, supplies tapped and
// dragged onto it, a move at one time of the day, and all of it still there
// after a reload. A co-host who can only view goes through the day and changes
// nothing, guests see none of it, and the day-of sheet prints the maps. The
// rest of the tab is covered by event-planning.spec.ts.

import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";
import { createAccount, db, signIn, uniqueId, waitForReact } from "./fixtures";

/** A shower with three times on its schedule, and tables, chairs and a cake to place. */
async function createShower(hostId: string) {
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({
      owner_id: hostId,
      slug: `e2e-map-${id}`,
      title: `Baby shower ${id}`,
      event_type: "baby_shower",
      event_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      start_time: "14:00",
      time_zone: "America/Los_Angeles",
      location_name: "Glinda's house",
    })
    .select("id, slug")
    .single();
  if (error) throw error;
  expect((await db.from("event_plans").insert({ event_id: event.id, supply_groups: ["Place"] })).error).toBeNull();
  const ids = { tables: randomUUID(), chairs: randomUUID(), cake: randomUUID(), setup: randomUUID(), games: randomUUID(), gifts: randomUUID() };
  const row = (rowId: string, kind: string, position: number, data: object) => ({ id: rowId, event_id: event.id, kind, position, data });
  const added = await db.from("event_plan_rows").insert([
    row(ids.tables, "supply", 0, { label: "Folding tables", group: "Place", quantity: 2 }),
    row(ids.chairs, "supply", 1, { label: "Folding chairs", group: "Place", quantity: 12 }),
    row(ids.cake, "supply", 2, { label: "Cake", group: "Place" }),
    row(ids.setup, "time", 0, { label: "Set up", time: "12:00" }),
    row(ids.games, "time", 1, { label: "Games", time: "14:45" }),
    row(ids.gifts, "time", 2, { label: "Gifts", time: "16:00" }),
  ]);
  expect(added.error).toBeNull();
  return { event, ids };
}

interface Thing {
  supplyId: string | null;
  label: string;
  count: number | null;
  stops: { at: string | null; x: number; y: number; set: string | null; away: boolean }[];
}

async function rowsOf<T>(eventId: string, kind: string): Promise<(T & { id: string })[]> {
  const { data } = await db.from("event_plan_rows").select("id, data").eq("event_id", eventId).eq("kind", kind).order("position");
  return (data ?? []).map((row) => ({ id: row.id as string, ...(row.data as T) }));
}

async function openMap(page: Page, eventId: string) {
  await page.goto(`/dashboard/events/${eventId}?tab=planning&part=schedule`);
  const map = page.getByRole("radio", { name: "Map" });
  await waitForReact(map);
  await map.click();
  await expect(page).toHaveURL(/part=map/);
  return page.getByRole("region", { name: "Map" });
}

/** Scrolls the map to just under the site's header, which would cover its top. The map is almost as tall as the window. */
const showMap = (page: Page) => page.locator("[data-venue-map]").evaluate((el) => window.scrollBy({ top: el.getBoundingClientRect().top - 80, behavior: "instant" }));

/** Drags from the middle of something by the mouse, to a place on the map in its own units (48 by 32). */
async function dragTo(page: Page, from: Locator, x: number, y: number) {
  await showMap(page);
  await from.scrollIntoViewIfNeeded();
  const start = (await from.boundingBox())!;
  const board = (await page.locator("[data-venue-map]").boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(board.x + (x / 48) * board.width, board.y + (y / 32) * board.height, { steps: 8 });
  await page.mouse.up();
}

const saved = (page: Page) => expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();

test("a host maps the place, moves chairs at one time, and finds it all after a reload", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event, ids } = await createShower(host.id);
  await signIn(page, host);
  const map = await openMap(page, event.id);

  // A shape to start from, then one tap for each thing.
  await map.getByRole("button", { name: "House and yard" }).click();
  await expect(map.getByRole("button", { name: "Living room", exact: true })).toBeVisible();
  const supplies = map.getByRole("group", { name: "Supplies to put on the map" });
  await supplies.getByRole("button", { name: "Folding tables" }).click();
  await supplies.getByRole("button", { name: "Folding chairs" }).click();
  // The chairs went around the table.
  await expect(map.getByRole("radio", { name: "At a table" })).toBeChecked();
  await expect(map.getByText("6 seats")).toBeVisible();
  await supplies.getByRole("button", { name: "Folding chairs" }).click();
  await expect(supplies.getByRole("button", { name: "Folding chairs" })).toHaveCount(0);
  await expect(map.getByText("12 seats")).toBeVisible();
  // The cake is dragged from the list to the kitchen.
  await dragTo(page, supplies.getByRole("button", { name: "Cake" }), 7, 6);
  await expect(map.getByRole("button", { name: "Cake, Kitchen" })).toBeVisible();

  // At the games, the table moves to the living room, and its chairs go along.
  await map.getByRole("group", { name: "Time" }).getByRole("button", { name: /Games/ }).click();
  await dragTo(page, map.getByRole("button", { name: "Folding tables, Yard" }), 10, 20);
  const moves = map.getByRole("region", { name: "What to move" });
  await expect(moves).toContainText('Move by 2:45 PM, for "Games"');
  await expect(moves.getByRole("listitem")).toHaveText(["Folding tables (1)Yard to Living room", "Folding chairs (6)Yard to Living room"]);
  // It isn't there yet before the games, and stays after.
  await map.getByRole("group", { name: "Time" }).getByRole("button", { name: /Gifts/ }).click();
  await expect(map.getByRole("button", { name: "Folding tables, Living room" })).toBeVisible();
  await expect(moves).toContainText("Nothing moves.");
  await map.getByRole("group", { name: "Time" }).getByRole("button", { name: /Set up/ }).click();
  await expect(map.getByRole("button", { name: "Folding tables, Yard" })).toBeVisible();

  // Where a time happens, with the cake only brought out for it.
  await map.getByRole("group", { name: "Time" }).getByRole("button", { name: /Gifts/ }).click();
  await map.getByRole("button", { name: "Gifts: where it happens" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Living room" }).click();
  await map.getByRole("button", { name: "Cake, Kitchen" }).click();
  await map.getByRole("button", { name: "Cake: when it's out" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Bring out at 4:00 PM" }).click();
  await expect(moves).toContainText("Bring out to Kitchen");

  // Something else a host types, moved with the keyboard, then one change undone.
  await map.getByRole("textbox", { name: "Add something else" }).fill("2 coolers");
  await map.getByRole("textbox", { name: "Add something else" }).press("Enter");
  const coolers = map.getByRole("button", { name: /^Coolers, / });
  await expect(coolers).toHaveCount(2);
  await saved(page);
  const coolerX = async () => (await rowsOf<Thing>(event.id, "thing")).filter((t) => t.label === "Coolers").map((t) => t.stops.at(-1)!.x);
  await expect.poll(async () => (await coolerX()).length).toBe(2);
  const before = await coolerX();
  await coolers.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(coolerX).toEqual([before[0] + 1, before[1]]);
  await map.getByRole("button", { name: "Undo" }).click();
  await expect.poll(coolerX).toEqual(before);

  // Saved as rows that link to the supplies and the times.
  const things = await rowsOf<Thing>(event.id, "thing");
  const table = things.find((t) => t.supplyId === ids.tables)!;
  expect(table.stops.map((s) => s.at)).toEqual([null, ids.games]);
  expect(things.find((t) => t.supplyId === ids.cake)!.stops.map((s) => s.at)).toEqual([ids.gifts]);
  expect(things.filter((t) => t.supplyId === ids.chairs).map((t) => [t.count, t.stops[0].set])).toEqual([
    [6, "table"],
    [6, "row"],
  ]);

  await page.reload();
  await expect(map.getByRole("button", { name: "Folding tables, Yard" })).toBeVisible();
  await expect(map.getByRole("button", { name: "Cake, Kitchen" })).toHaveCount(0);

  // The list says where each time happens, and opens the map at it.
  await page.getByRole("radio", { name: "List" }).click();
  const gifts = page.locator("[data-row]").filter({ hasText: "Gifts" });
  await expect(page.getByRole("listitem").filter({ has: gifts })).toContainText("Living room");
  await gifts.click();
  await page.getByRole("button", { name: "More actions for Gifts" }).click();
  await page.getByRole("menuitem", { name: "Show on the map" }).click();
  await expect(map.getByRole("button", { name: "Cake, Kitchen" })).toBeVisible();

  // A supply that's removed comes off the map too.
  await page.getByRole("navigation", { name: "Planning" }).getByRole("button", { name: /^Supplies/ }).click();
  await page.locator("[data-row]").filter({ hasText: "Cake" }).click();
  await page.getByRole("button", { name: "More actions for Cake" }).click();
  await page.getByRole("menuitem", { name: "Remove" }).click();
  const ask = page.getByRole("dialog", { name: 'Remove "Cake"?' });
  await expect(ask).toContainText("It comes off the map too.");
  await ask.getByRole("button", { name: "Remove" }).click();
  await expect.poll(async () => (await rowsOf<Thing>(event.id, "thing")).some((t) => t.supplyId === ids.cake)).toBe(false);
});

test("areas are renamed and moved, and starting over from another shape asks first", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const { event } = await createShower(host.id);
  await signIn(page, host);
  const map = await openMap(page, event.id);
  await map.getByRole("button", { name: "One big room" }).click();
  await map.getByRole("group", { name: "Supplies to put on the map" }).getByRole("button", { name: "Cake" }).click();
  await expect(map.getByRole("button", { name: "Cake, Hall" })).toBeVisible();

  await map.getByRole("button", { name: "Hall", exact: true }).click();
  const name = map.getByRole("textbox", { name: "Area's name" });
  await name.fill("Ballroom");
  await name.press("Enter");
  await expect(map.getByRole("button", { name: "Cake, Ballroom" })).toBeVisible();
  // Moving the area takes the cake along.
  const cakeAt = async () => (await rowsOf<Thing>(event.id, "thing"))[0]?.stops[0].x;
  await saved(page);
  await expect.poll(cakeAt).toBeDefined();
  const x = (await cakeAt())!;
  await showMap(page);
  const area = map.getByRole("button", { name: "Ballroom", exact: true });
  const box = (await area.boundingBox())!;
  const board = (await page.locator("[data-venue-map]").boundingBox())!;
  const grab = { x: box.x + box.width - 8, y: box.y + box.height / 2 };
  await page.mouse.move(grab.x, grab.y);
  // The mouse is on the area's name, with nothing over it.
  expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.textContent, grab)).toBe("Ballroom");
  await page.mouse.down();
  await page.mouse.move(grab.x + (5 / 48) * board.width, grab.y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(cakeAt).toBe(x + 5);

  await map.getByRole("button", { name: "Shape" }).click();
  await map.getByRole("button", { name: "Park", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("It replaces the areas you changed.");
  await page.getByRole("dialog").getByRole("button", { name: "Start over" }).click();
  await expect(map.getByRole("button", { name: "Cake, Lawn" })).toBeVisible();
  await expect.poll(async () => (await rowsOf<{ name: string }>(event.id, "area")).map((a) => a.name)).toEqual(["Lawn", "Picnic shelter", "Playground", "Parking"]);
});

test("a co-host who can only view goes through the day and prints the maps, and guests see none of it", async ({ page, context }) => {
  const host = await createAccount("Hal Host");
  const viewer = await createAccount("Vic Viewer");
  const { event, ids } = await createShower(host.id);
  expect((await db.from("event_hosts").insert({ event_id: event.id, user_id: viewer.id, role: "view" })).error).toBeNull();
  const row = (kind: string, position: number, data: object) => ({ id: randomUUID(), event_id: event.id, kind, position, data });
  const stop = (at: string | null, x: number, y: number) => ({ at, x, y, turn: 0, set: null, away: false });
  const { error } = await db.from("event_plan_rows").insert([
    row("area", 0, { name: "Sunroom", kind: "in", x: 1, y: 1, w: 20, h: 20 }),
    row("area", 1, { name: "Back lawn", kind: "out", x: 22, y: 1, w: 24, h: 24 }),
    row("thing", 0, { supplyId: ids.tables, count: 2, stops: [stop(null, 10, 10), stop(ids.games, 30, 10)] }),
    row("thing", 1, { label: "Coat rack", stops: [stop(null, 5, 5)] }),
  ]);
  expect(error).toBeNull();

  await signIn(page, viewer);
  const map = await openMap(page, event.id);
  await map.getByRole("group", { name: "Time" }).getByRole("button", { name: /Games/ }).click();
  await expect(map.getByRole("region", { name: "What to move" })).toContainText("Folding tables (2)Sunroom to Back lawn");
  // It's only a picture, with nothing to add or change.
  await expect(page.locator("[data-venue-map] button")).toHaveCount(0);
  await expect(map.getByRole("button", { name: "Shape" })).toHaveCount(0);
  await expect(map.getByRole("group", { name: "Other spots" })).toHaveCount(0);

  await page.getByRole("button", { name: "Day-of sheet" }).click();
  const maps = page.getByRole("article", { name: /^Day-of sheet for/ }).getByRole("region", { name: "What goes where" });
  await expect(maps).toContainText("12:00 PM: Set up");
  await expect(maps).toContainText("Folding tables (2): Sunroom to Back lawn");
  // Nothing moves for the gifts, so they have no map.
  await expect(maps).not.toContainText("Gifts");
  await expect(maps.locator("[data-venue-map]")).toHaveCount(2);
  // The maps start a page of their own.
  const pdf = (await page.pdf({ format: "Letter" })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(2);

  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy as text" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain("2:45 PM: Games\nFolding tables (2): Sunroom to Back lawn");

  await context.clearCookies();
  await page.goto(`/e/${event.slug}`);
  await expect(page.getByRole("heading", { name: /^Baby shower/ }).first()).toBeVisible();
  expect(await page.content()).not.toMatch(/Sunroom|Back lawn|Coat rack/);
});

test("a finger drags things on a phone, and a swipe on the map scrolls it", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const host = await createAccount("Hal Host");
  const { event } = await createShower(host.id);
  await signIn(page, host);
  const map = await openMap(page, event.id);
  await map.getByRole("button", { name: "House and yard" }).click();
  await map.getByRole("button", { name: "Living room", exact: true }).click();
  await map.getByRole("group", { name: "Supplies to put on the map" }).getByRole("button", { name: "Cake" }).click();
  const cake = map.getByRole("button", { name: /^Cake, / });
  await expect(cake).toHaveAccessibleName("Cake, Living room");

  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  const swipe = async (fromX: number, fromY: number, toX: number, toY: number) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: fromX, y: fromY }] });
    for (let i = 1; i <= 8; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: fromX + ((toX - fromX) * i) / 8, y: fromY + ((toY - fromY) * i) / 8 }] });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await showMap(page);
  const board = (await page.locator("[data-venue-map]").boundingBox())!;
  const unit = board.width / 48;
  const box = (await cake.boundingBox())!;
  await swipe(box.x + box.width / 2, box.y + box.height / 2, board.x + 7 * unit, board.y + 6 * unit);
  await expect(cake).toHaveAccessibleName("Cake, Kitchen");

  // The map is wider than the phone. A swipe on an empty part of it goes to the yard.
  const scrolled = () => page.locator("[data-venue-map]").evaluate((el) => el.parentElement!.parentElement!.scrollLeft);
  const before = await scrolled();
  await swipe(330, board.y + 22 * unit, 130, board.y + 22 * unit);
  await expect.poll(scrolled).toBeGreaterThan(before + 50);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
