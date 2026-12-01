// A co-host invitation that hasn't been accepted shows on the invited
// account's Events tab, so the email isn't the only way to find it.

import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createAccount, db, signIn, uniqueId, waitForReact } from "./fixtures";

test("an emailed co-host invitation shows on the Events tab until it's accepted", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const invited = await createAccount("Cora Cohost");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-event-${id}`, title: `Game Night ${id}`, event_type: "gathering" })
    .select("id, title")
    .single();
  if (error) throw error;
  const { error: inviteError } = await db.from("event_host_invites").insert({
    event_id: event.id,
    invited_by: host.id,
    email: invited.email.toLowerCase(),
    token: randomUUID().replace(/-/g, ""),
  });
  if (inviteError) throw inviteError;

  await signIn(page, invited);
  await page.goto("/dashboard/events");
  const invitations = page.getByRole("region", { name: "Co-host invitations" });
  await expect(invitations).toContainText(`Hal Host asked you to co-host ${event.title}`);
  // Not a co-host yet, so it isn't among the events they host.
  await expect(page.getByRole("heading", { name: "Hosting" })).toHaveCount(0);

  const accept = invitations.getByRole("button", { name: "Co-host this event" });
  await waitForReact(accept);
  await accept.click();
  await page.waitForURL(`**/dashboard/events/${event.id}`);

  await page.goto("/dashboard/events");
  await expect(page.getByRole("heading", { name: "Hosting" })).toBeVisible();
  await expect(page.getByRole("heading", { name: event.title })).toBeVisible();
  await expect(page.getByRole("region", { name: "Co-host invitations" })).toHaveCount(0);
});

test("someone else's co-host invitation doesn't show", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const other = await createAccount("Olive Other");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-event-${id}`, title: `Game Night ${id}`, event_type: "gathering" })
    .select("id")
    .single();
  if (error) throw error;
  // One emailed to another address, and a link with no address.
  const { error: inviteError } = await db.from("event_host_invites").insert([
    { event_id: event.id, invited_by: host.id, email: `someone-else-${id}@example.com`, token: randomUUID().replace(/-/g, "") },
    { event_id: event.id, invited_by: host.id, email: null, token: randomUUID().replace(/-/g, "") },
  ]);
  if (inviteError) throw inviteError;

  await signIn(page, other);
  await page.goto("/dashboard/events");
  await expect(page.getByRole("heading", { name: "Plan your first event" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Co-host invitations" })).toHaveCount(0);
});
