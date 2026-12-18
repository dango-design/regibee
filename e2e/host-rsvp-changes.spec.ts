// When a host sets a guest's RSVP, the guest's details and the Activity list
// say the host did it, and the guest's own reply stays (src/lib/rsvp-changes.ts).
// The guest never hears of it. An email on the timeline opens as they got it.

import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "./test";
import { createAccount, db, signIn, uniqueEmail, uniqueId, waitForReact } from "./fixtures";

async function openGuest(page: Page, eventId: string, name: string) {
  await page.goto(`/dashboard/events/${eventId}?tab=guests`);
  const see = page.getByRole("button", { name: `See ${name}` });
  await waitForReact(see);
  await see.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name })).toBeVisible();
  return dialog;
}

async function changeRsvp(page: Page, name: string, answer: string) {
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Edit", exact: true }).click();
  await dialog.getByRole("button", { name: /^RSVP/ }).click();
  await dialog.getByRole("radio", { name: answer, exact: true }).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("heading", { name, exact: true })).toBeVisible();
}

test("hosts can tell their own RSVP changes from the guest's reply, and open the emails", async ({ page, browser }) => {
  const maya = await createAccount("Maya Host");
  const cora = await createAccount("Cora Cohost");
  const { data: event } = await db
    .from("events")
    .insert({ owner_id: maya.id, slug: `e2e-changes-${uniqueId()}`, title: "Tea party", event_type: "gathering", event_date: "2099-05-01" })
    .select("id, slug")
    .single();
  await db.from("event_hosts").insert({ event_id: event!.id, user_id: cora.id, role: "manage_guests" });
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const token = randomUUID().replace(/-/g, "");
  const { data: guest } = await db
    .from("event_guests")
    .insert({ event_id: event!.id, token, name: "Glinda Upland", email: uniqueEmail("glinda"), rsvp_status: "yes", invited_at: ago(3), responded_at: ago(2) })
    .select("id")
    .single();
  const { data: send, error } = await db
    .from("event_sends")
    .insert({
      event_id: event!.id, kind: "invitation", status: "sent", created_by: maya.id, guest_ids: [guest!.id],
      content: { subject: "Come for tea", message: "Scones at four." }, sent_at: ago(3), sent_count: 1, email_count: 1,
    })
    .select("id")
    .single();
  if (error) throw error;
  await db.from("event_send_guests").insert({ send_id: send!.id, guest_id: guest!.id, event_id: event!.id, sent_at: ago(3) });

  // Before anyone changes it, it's the guest's own reply.
  await signIn(page, maya);
  const dialog = await openGuest(page, event!.id, "Glinda Upland");
  const timeline = dialog.getByRole("region", { name: "Timeline" });
  await expect(timeline.getByRole("listitem")).toHaveText([/^Glinda replied Going/, /^Invitation sent/]);

  // The email opens as the guest got it.
  await timeline.getByRole("button", { name: /Invitation sent/ }).click();
  const email = page.getByRole("dialog", { name: "Come for tea" });
  await expect(email.frameLocator("iframe").getByText("Scones at four.")).toBeVisible();
  await expect(email.getByRole("list", { name: "Recipients" })).toContainText("Glinda Upland");
  await email.getByRole("button", { name: "Close" }).click();

  await changeRsvp(page, "Glinda Upland", "Can't go");
  await expect(dialog.getByText(/^Changed by you/)).toBeVisible();
  await expect(dialog.getByRole("region", { name: "RSVP" })).toContainText("Glinda replied Going");
  await expect(timeline.getByRole("listitem")).toHaveText([/^You changed RSVP to Can't go/, /^Glinda replied Going/, /^Invitation sent/]);
  await dialog.getByRole("button", { name: "Close" }).click();
  const activity = page.getByRole("region", { name: "Activity" });
  await expect(activity.getByRole("listitem").first()).toContainText("RSVP changed by you");

  // The co-host sees whose change it was, and theirs shows under their name.
  const other = await (await browser.newContext()).newPage();
  await signIn(other, cora);
  const corasDialog = await openGuest(other, event!.id, "Glinda Upland");
  await expect(corasDialog.getByText(/^Changed by Maya/)).toBeVisible();
  await changeRsvp(other, "Glinda Upland", "Maybe");
  await expect(corasDialog.getByText("You changed RSVP to Maybe")).toBeVisible();
  await openGuest(page, event!.id, "Glinda Upland");
  await expect(timeline.getByText("Cora changed RSVP to Maybe")).toBeVisible();

  // The guest's page says nothing about it, not even in its data.
  const guestPage = await (await browser.newContext()).newPage();
  await guestPage.goto(`/e/${event!.slug}?g=${token}`);
  await expect(guestPage.getByRole("heading", { name: "Tea party" }).first()).toBeVisible();
  expect(await guestPage.content()).not.toContain("rsvp_changes");

  // When she answers again, it's her own reply.
  await db.from("event_guests").update({ rsvp_status: "yes", responded_at: new Date().toISOString() }).eq("id", guest!.id);
  await openGuest(page, event!.id, "Glinda Upland");
  await expect(dialog.getByText(/^Replied \w{3}, /)).toBeVisible();
});
