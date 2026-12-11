// Browser tab titles name the page, and the list, event or group it's about,
// so a person with several tabs open can tell them apart. A page that answers
// "not found" never names the thing in its tab. See src/lib/page-titles-server.ts.

import { expect, test } from "@playwright/test";
import { createAccount, createRegistryWithItem, db, signIn, uniqueId } from "./fixtures";

test("a list's pages name the list in the tab, only for its managers", async ({ page, browser }) => {
  const { owner, registry } = await createRegistryWithItem();

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}`);
  await expect(page).toHaveTitle(`${registry.title} | Regibee`);
  await page.goto(`/dashboard/registry/${registry.id}/settings`);
  await expect(page).toHaveTitle(`${registry.title} settings | Regibee`);
  await page.goto("/dashboard/lists");
  await expect(page).toHaveTitle("Gift lists | Regibee");

  // Someone who doesn't manage the list gets the not-found page, and a tab
  // that doesn't name the list.
  const stranger = await createAccount("Sam Stranger");
  const strangerPage = await browser.newPage();
  await signIn(strangerPage, stranger);
  await strangerPage.goto(`/dashboard/registry/${registry.id}`);
  await expect(strangerPage.getByText("This page could not be found.")).toBeVisible();
  await expect(strangerPage).toHaveTitle("Gift list | Regibee");
  await strangerPage.close();
});

test("an event's pages name the event in the tab, only for its hosts", async ({ page, browser }) => {
  const owner = await createAccount("Hal Host");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: owner.id, slug: `e2e-event-${id}`, title: `Game Night ${id}`, event_type: "gathering" })
    .select("id, title")
    .single();
  if (error) throw error;

  await signIn(page, owner);
  await page.goto(`/dashboard/events/${event.id}?tab=guests`);
  await expect(page).toHaveTitle(`${event.title} | Regibee`);
  await page.goto(`/dashboard/events/${event.id}/edit`);
  await expect(page).toHaveTitle(`Edit ${event.title} | Regibee`);
  await page.goto("/dashboard/events");
  await expect(page).toHaveTitle("Events | Regibee");

  const stranger = await createAccount("Sam Stranger");
  const strangerPage = await browser.newPage();
  await signIn(strangerPage, stranger);
  await strangerPage.goto(`/dashboard/events/${event.id}`);
  await expect(strangerPage.getByText("This page could not be found.")).toBeVisible();
  await expect(strangerPage).toHaveTitle("Event | Regibee");
  await strangerPage.close();
});
