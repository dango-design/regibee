// A birthday's ready-made plan on the hosts' Planning tab: a kid's starts with
// the age in its title and changes with it, an adult's can be used as it is,
// and what's saved is what the tab showed. The rest of the tab is covered by
// event-planning.spec.ts.

import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { createAccount, db, signIn, uniqueId, waitForReact } from "./fixtures";

async function createBirthday(hostId: string, type: "birthday" | "kids_birthday", title: string) {
  const { data: event, error } = await db
    .from("events")
    .insert({
      owner_id: hostId,
      slug: `e2e-birthday-${uniqueId()}`,
      title,
      event_type: type,
      // Two months away, so each to-do has its own date.
      event_date: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      start_time: "14:00",
      time_zone: "America/Los_Angeles",
    })
    .select("id, slug")
    .single();
  if (error) throw error;
  return event as { id: string; slug: string };
}

async function planRows(eventId: string) {
  const { data } = await db.from("event_plan_rows").select("id, kind, data").eq("event_id", eventId);
  return (data ?? []) as { id: string; kind: string; data: Record<string, unknown> }[];
}

const starter = async (eventId: string) => (await db.from("event_plans").select("starter").eq("event_id", eventId).single()).data!.starter;

/** Opens the ready-made plan from the Overview's card. */
async function openPlan(page: Page, eventId: string) {
  await page.goto(`/dashboard/events/${eventId}`);
  await expect(page.getByRole("heading", { name: "Your party, already planned" })).toBeVisible();
  const see = page.getByRole("button", { name: "See the plan" });
  await waitForReact(see);
  await see.click();
  return page.getByRole("region", { name: "Ready-made plan" });
}

test("a kid's birthday starts with a plan for the age in its title, and changes with the age", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const event = await createBirthday(host.id, "kids_birthday", "Ada's 4th Birthday");
  await signIn(page, host);
  const setup = await openPlan(page, event.id);

  // Four years old: parents stay, and the fruit is cut small.
  await expect(setup.getByRole("button", { name: "3 to 5" })).toHaveAttribute("aria-pressed", "true");
  await expect(setup.getByRole("radio", { name: "Stay" })).toBeChecked();
  const step = (name: string) => setup.getByRole("navigation", { name: "Steps" }).getByRole("button", { name }).click();
  await step("Food");
  await expect(setup.getByText("Cut it into pieces half an inch or smaller for anyone under 4.")).toBeVisible();
  await step("Gifts and games");
  await setup.getByRole("button", { name: /^Show \d+ more/ }).click();
  await expect(setup.getByRole("button", { name: "Add Photo scavenger hunt" })).toHaveCount(0);
  await step("The basics");

  // An older kid gets a longer party, drop-off and other things to do.
  await setup.getByRole("button", { name: "9 to 12" }).click();
  await expect(setup.getByRole("button", { name: /2½ hours/ })).toHaveAttribute("aria-pressed", "true");
  await expect(setup.getByRole("radio", { name: "Drop off" })).toBeChecked();
  await expect(setup.getByRole("textbox", { name: "About how many adults" })).toHaveValue("3");
  const kids = setup.getByRole("textbox", { name: "About how many kids" });
  await kids.fill("12");
  await kids.press("Enter");
  await step("Gifts and games");
  await expect(setup.getByRole("button", { name: "Add Photo scavenger hunt" })).toBeVisible();
  expect(await planRows(event.id)).toEqual([]);

  await setup.getByRole("button", { name: "Use this plan" }).click();
  await expect(page.getByText("12 kids and 3 adults · Ages 9 to 12 · At a home · Pizza · 2½ hours")).toBeVisible();
  await expect.poll(() => planRows(event.id).then((rows) => rows.length)).toBeGreaterThan(40);
  const rows = await planRows(event.id);
  const named = (key: string) => rows.find((row) => row.data.key === key)!;
  // Two and a half slices a kid and three an adult, eight to a pizza.
  expect(named("food.pizza").data).toMatchObject({ quantity: 5 });
  expect(named("activity.favors").data).toMatchObject({ label: "Goody bags", quantity: 12 });
  expect(named("todo.catering").data.supplyIds).toEqual([named("food.pizza").id]);
  expect(await starter(event.id)).toMatchObject({ kind: "kids_birthday", age: "9-12", kids: 12, parents: "drop" });
  // Nothing went on the sign-up sheet.
  expect((await db.from("signup_items").select("id").eq("event_id", event.id)).data).toEqual([]);

  // More kids later changes the amounts.
  await page.reload();
  const change = page.getByRole("button", { name: "Change the plan" });
  await waitForReact(change);
  await change.click();
  await setup.getByRole("button", { name: /^The basics 12 kids/ }).click();
  const more = page.getByRole("dialog").getByRole("textbox", { name: "About how many kids" });
  await more.fill("20");
  await more.press("Enter");
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await setup.getByRole("button", { name: "Update the plan" }).click();
  await expect.poll(async () => (await planRows(event.id)).filter((row) => row.data.key === "activity.favors").map((row) => row.data.quantity)).toEqual([20]);
});

test("a kid's birthday prints a day-of sheet on one page, with every note on it and everything handed out", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const event = await createBirthday(host.id, "kids_birthday", "Ada's 4th Birthday");
  await signIn(page, host);
  const setup = await openPlan(page, event.id);
  // Outdoors with gifts opened has the longest schedule and the most notes.
  await setup.getByRole("button", { name: "Park or yard" }).click();
  await setup.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: "Gifts and games" }).click();
  await setup.getByRole("button", { name: "Open them at the party" }).click();
  await setup.getByRole("button", { name: "Use this plan" }).click();
  await expect.poll(() => planRows(event.id).then((rows) => rows.length)).toBeGreaterThan(40);
  const people = ["Alex Kim", "Dorothy Gale", "Oz Diggs"];
  const rows = await planRows(event.id);
  await Promise.all(
    rows
      .filter((row) => row.kind === "supply" || row.kind === "note")
      .map((row, i) =>
        db
          .from("event_plan_rows")
          .update({ data: row.kind === "note" ? { ...row.data, onSheet: true } : { ...row.data, who: people[i % people.length] } })
          .eq("id", row.id)
          .then(({ error }) => expect(error).toBeNull()),
      ),
  );

  await page.goto(`/dashboard/events/${event.id}?tab=planning&part=sheet`);
  const sheet = page.getByRole("article", { name: /^Day-of sheet for/ });
  await expect(sheet.getByRole("region", { name: "Schedule" }).getByRole("listitem")).toHaveCount(rows.filter((row) => row.kind === "time").length);
  await expect(sheet.getByRole("listitem").filter({ hasText: "Guests arrive" })).toContainText("2:00 PM");
  await expect(sheet).toContainText("Keeping little ones safe");
  await expect(sheet).toContainText("Goody bags (10)");
  await expect(sheet).not.toContainText("$");
  for (const format of ["Letter", "A4"]) {
    const pdf = (await page.pdf({ format })).toString("latin1");
    expect(pdf.match(/\/Type\s*\/Page\b/g), format).toHaveLength(1);
  }
});

test("an adult's birthday plan can be used as it is, and a new type of event gets its own", async ({ page, browser }) => {
  const host = await createAccount("Hal Host");
  const event = await createBirthday(host.id, "birthday", "Max Turns 30");
  await signIn(page, host);
  const setup = await openPlan(page, event.id);
  await setup.getByRole("button", { name: "See the whole plan" }).click();
  await expect(setup.getByRole("button", { name: /^Good to know/ })).toContainText("If there's alcohol");
  await setup.getByRole("button", { name: "Use this plan" }).click();
  await expect(page.getByText("20 people · At a home · Light bites · 3 hours")).toBeVisible();
  await expect.poll(() => planRows(event.id).then((rows) => rows.length)).toBeGreaterThan(40);
  const before = await planRows(event.id);
  const key = (rows: typeof before, name: string) => rows.find((row) => row.data.key === name);
  expect(key(before, "food.wine")).toBeTruthy();

  // Guests see none of it.
  const guest = await browser.newContext();
  const invitation = await guest.newPage();
  await invitation.goto(`/e/${event.slug}`);
  await expect(invitation.getByRole("heading", { name: "Max Turns 30" }).first()).toBeVisible();
  expect(await invitation.content()).not.toMatch(/Meatballs|Memory jar|Dinner under the lights/);
  await guest.close();

  // The host meant a kid's birthday. Its plan replaces this one, and keeps the rows both have.
  expect((await db.from("events").update({ event_type: "kids_birthday", title: "Max's 7th Birthday" }).eq("id", event.id)).error).toBeNull();
  await page.reload();
  const ready = page.getByRole("button", { name: /ready-made plan/i });
  await waitForReact(ready);
  await ready.click();
  await expect(setup.getByRole("button", { name: "6 to 8" })).toHaveAttribute("aria-pressed", "true");
  await setup.getByRole("button", { name: "Use this plan" }).click();
  await expect.poll(async () => Boolean(key(await planRows(event.id), "food.pizza"))).toBe(true);
  const after = await planRows(event.id);
  expect(key(after, "food.wine")).toBeUndefined();
  expect(key(after, "seat.chairs")!.id).toBe(key(before, "seat.chairs")!.id);
  expect(await starter(event.id)).toMatchObject({ kind: "kids_birthday", age: "6-8" });
});
