// A host picks a color for their event's invitation (src/lib/event-colors.ts).
// Guests see it on the invitation, and None takes it away again.

import { expect, test } from "./test";
import { createAccount, db, saveEventEdits, signIn, uniqueId } from "./fixtures";

test("the host picks a color for the invitation, and guests see it", async ({ page, browser }) => {
  const host = await createAccount("Hal Host");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-color-${id}`, title: `Max Turns 30 ${id}`, event_type: "birthday" })
    .select("id, slug")
    .single();
  if (error) throw error;

  // The host opens the invitation designer from "Edit design" on the
  // event's Overview and picks Lavender in the Card row.
  // Done closes the designer; Save changes saves.
  const hostPage = await (await browser.newContext()).newPage();
  await signIn(hostPage, host);
  await hostPage.goto(`/dashboard/events/${event.id}`);
  await hostPage.getByRole("link", { name: "Edit design" }).click();
  await hostPage.waitForURL(`**/dashboard/events/${event.id}/edit?section=invitation&from=overview&design=1`);
  const designer = hostPage.getByRole("dialog", { name: "Invitation" });
  await expect(designer).toBeVisible();
  const colors = designer.getByRole("group", { name: "Color" });
  await expect(async () => {
    if (!(await designer.isVisible())) await hostPage.getByRole("button", { name: "Design invitation" }).click();
    if (!(await colors.isVisible())) await designer.getByRole("button", { name: /^Card: / }).click({ timeout: 1000 });
    await colors.getByRole("button", { name: "Lavender" }).click({ timeout: 1000 });
    await expect(colors.getByRole("button", { name: "Lavender" })).toHaveAttribute("aria-pressed", "true", {
      timeout: 1000,
    });
  }).toPass();
  // The preview beside the controls already shows the color.
  // It can't be clicked, so it's left out of the accessibility tree: find its name by tag.
  await expect(designer.locator("h1", { hasText: `Max Turns 30 ${id}` }).locator("xpath=../..")).toHaveCSS(
    "background-color",
    "rgb(217, 200, 240)",
  );
  await designer.getByRole("button", { name: "Done" }).click();
  // Only the invitation is on the page, so Save is under it.
  await hostPage.getByRole("button", { name: "Save changes" }).click();
  await hostPage.waitForURL(`**/dashboard/events/${event.id}`);
  const { data: saved } = await db.from("events").select("theme_color").eq("id", event.id).single();
  expect(saved?.theme_color).toBe("#d9c8f0");

  // With no picture, the invitation's top takes the color. The event's name
  // sits in a column inside the colored band, so the band is two up.
  await page.goto(`/e/${event.slug}`);
  const top = page.getByRole("heading", { level: 1, name: `Max Turns 30 ${id}` }).locator("xpath=../..");
  await expect(top).toHaveCSS("background-color", "rgb(217, 200, 240)");

  // None takes it away, and the occasion's colors come back.
  await hostPage.goto(`/dashboard/events/${event.id}/edit`);
  await expect(async () => {
    if (!(await designer.isVisible())) await hostPage.getByRole("button", { name: "Design invitation" }).click();
    if (!(await colors.isVisible())) await designer.getByRole("button", { name: /^Card: / }).click({ timeout: 1000 });
    await colors.getByRole("button", { name: "None" }).click({ timeout: 1000 });
    await expect(colors.getByRole("button", { name: "None" })).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();
  await designer.getByRole("button", { name: "Done" }).click();
  await saveEventEdits(hostPage);
  await hostPage.waitForURL(`**/dashboard/events/${event.id}?tab=settings`);
  const { data: cleared } = await db.from("events").select("theme_color").eq("id", event.id).single();
  expect(cleared?.theme_color).toBeNull();
  await hostPage.context().close();
});
