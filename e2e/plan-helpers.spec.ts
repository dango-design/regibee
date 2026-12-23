// Helpers on the Planning tab, and the hosts' weekly planning email: a host
// gives a part of a ready-made plan to someone, copies it for them, and sees
// when it has changed since. On Mondays before the party, the hosts who can
// plan get what's due that week, unless they turned it off. Guests see none of it.

import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { CRON_SECRET, createAccount, db, signIn, uniqueId, waitForReact } from "./fixtures";
import { emailsTo, linkCalled, waitForEmail, wordsOf } from "./mailbox";

const DAY = 24 * 60 * 60 * 1000;
const dateOf = (at: number) => new Date(at).toISOString().slice(0, 10);

/** The next Monday at the time the daily job runs, at least a day off. */
function nextMonday(): number {
  const at = new Date(Date.now() + DAY);
  at.setUTCHours(15, 0, 0, 0);
  while (at.getUTCDay() !== 1) at.setUTCDate(at.getUTCDate() + 1);
  return at.getTime();
}

async function createShower(hostId: string, date: string) {
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({
      owner_id: hostId,
      slug: `e2e-helpers-${id}`,
      title: `Baby shower ${id}`,
      event_type: "baby_shower",
      event_date: date,
      start_time: "14:00",
      time_zone: "America/Los_Angeles",
      location_name: "Glinda's house",
    })
    .select("id, slug, title")
    .single();
  if (error) throw error;
  return event as { id: string; slug: string; title: string };
}

const saved = (page: Page) => expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();

test("a host gives someone a part of the plan, copies it for them, and sees when it changed", async ({ page, context }) => {
  const host = await createAccount("Hal Host");
  const event = await createShower(host.id, dateOf(Date.now() + 70 * DAY));
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}?tab=planning`);
  const setup = page.getByRole("region", { name: "Ready-made plan" });
  await waitForReact(setup.getByRole("button", { name: "Next" }));
  await setup.getByRole("button", { name: /Helpers/ }).first().click();
  await expect(setup.getByRole("heading", { name: "Who's helping?" })).toBeVisible();
  await setup.getByRole("button", { name: "Food: choose someone" }).click();
  await page.getByRole("textbox", { name: "Find a guest or type a name" }).fill("Aunt Em");
  await page.getByRole("textbox", { name: "Find a guest or type a name" }).press("Enter");
  await expect(setup.getByRole("button", { name: "Food: Aunt Em. Change" })).toBeVisible();
  await setup.getByRole("button", { name: "Use this plan" }).click();
  await saved(page);

  // The Summary lists her, with her part as text. It has the food to avoid, and no money or link.
  const helpers = page.getByRole("list", { name: "Helpers" });
  const row = helpers.getByRole("listitem").filter({ hasText: "Aunt Em" });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Copy Aunt Em's part" }).click();
  await expect(row).toContainText(/Sent \w+/);
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain(event.title);
  expect(text).toMatch(/cake/i);
  expect(text).toMatch(/soft cheese|deli|raw/i);
  expect(text).not.toMatch(/\$|http/);
  await expect
    .poll(async () => Object.keys((await db.from("event_plans").select("handed_out").eq("event_id", event.id).single()).data?.handed_out ?? {}))
    .toEqual(["Aunt Em"]);

  // A new time changes what she was told. Sending it again catches her up.
  await db.from("events").update({ start_time: "15:00" }).eq("id", event.id);
  await page.reload();
  await expect(row).toContainText("Changed since");
  await waitForReact(row.getByRole("button", { name: "Copy again Aunt Em's part" }));
  await row.getByRole("button", { name: "Copy again Aunt Em's part" }).click();
  await expect(row).not.toContainText("Changed since");

  // Guests see nothing of it.
  await context.clearCookies();
  await page.goto(`/e/${event.slug}`);
  await expect(page.getByRole("heading", { name: /^Baby shower/ }).first()).toBeVisible();
  expect(await page.content()).not.toContain("Aunt Em");
});

test("hosts who can plan get what's due on Mondays, once, and can turn it off", async ({ page }) => {
  const monday = nextMonday();
  const due = (days: number) => dateOf(monday + days * DAY);
  const host = await createAccount("Hal Host");
  const planner = await createAccount("Petra Planner");
  const viewer = await createAccount("Vera Viewer");
  const event = await createShower(host.id, due(26));
  const hosts = [
    { event_id: event.id, user_id: planner.id, role: "plan" },
    { event_id: event.id, user_id: viewer.id, role: "view" },
  ];
  expect((await db.from("event_hosts").insert(hosts)).error).toBeNull();
  expect((await db.from("event_plans").insert({ event_id: event.id })).error).toBeNull();
  const rows = [
    { label: "Order the cake", who: [`host:${host.id}`], due: due(3), note: "It's $80" },
    { label: "Book the caterer", who: [`host:${planner.id}`], due: due(-3) },
    { label: "Borrow chairs", who: [], due: due(6) },
    { label: "Buy ice", who: [`host:${host.id}`], due: due(7) },
    { label: "Pick a theme", who: [`host:${host.id}`], due: due(1), status: "done" },
  ].map((data, position) => ({ id: randomUUID(), event_id: event.id, kind: "todo", position, data }));
  expect((await db.from("event_plan_rows").insert(rows)).error).toBeNull();

  const run = async (at: number) => {
    const response = await page.request.get(`/api/cron/event-reminders?plans_at=${new Date(at).toISOString()}`, {
      headers: { authorization: `Bearer ${CRON_SECRET}` },
    });
    expect(response.ok()).toBe(true);
  };
  const subject = `This week for ${event.title}: 3 to-dos`;

  // Not on a Tuesday.
  await run(monday + DAY);
  expect((await emailsTo(host.email)).filter((e) => e.subject === subject)).toHaveLength(0);

  await run(monday);
  const email = await waitForEmail(host.email, subject);
  const words = wordsOf(email);
  expect(words).toContain("26 days to go");
  expect(words).toMatch(/You\s+Order the cake\s+Thursday/);
  expect(words).toMatch(/Petra\s+Book the caterer\s+Past due/);
  expect(words).toMatch(/Nobody yet\s+Borrow chairs\s+Sunday/);
  expect(words).not.toMatch(/Buy ice|Pick a theme|\$/);
  expect(linkCalled(email, "Open the to-dos")).toContain(`/dashboard/events/${event.id}?tab=planning&part=todos`);
  expect(wordsOf(await waitForEmail(planner.email, subject))).toMatch(/You\s+Book the caterer/);

  // Once a week, and never to someone who can only look.
  await run(monday);
  expect((await emailsTo(host.email)).filter((e) => e.subject === subject)).toHaveLength(1);
  expect((await emailsTo(viewer.email)).filter((e) => e.subject === subject)).toHaveLength(0);

  // The link at the bottom opens the switch that turns it off.
  await signIn(page, host);
  await page.goto(new URL(linkCalled(email, "Turn off planning emails")).pathname + "#plan-emails");
  const box = page.getByRole("checkbox", { name: /Email me what's due each week/ });
  await waitForReact(box);
  await expect(box).toBeChecked();
  await box.click({ force: true });
  await expect.poll(async () => (await db.from("profiles").select("plan_emails").eq("id", host.id).single()).data?.plan_emails).toBe(false);

  // The week after, only the co-host gets it.
  await run(monday + 7 * DAY);
  await waitForEmail(planner.email, `This week for ${event.title}: 4 to-dos`);
  expect((await emailsTo(host.email)).filter((e) => e.subject.includes("4 to-dos"))).toHaveLength(0);

  // Nobody does while the tab is hidden.
  await db.from("event_plans").update({ hidden: true }).eq("event_id", event.id);
  await run(monday + 14 * DAY);
  expect((await emailsTo(planner.email)).filter((e) => e.subject.startsWith(`This week for ${event.title}`))).toHaveLength(2);
});
