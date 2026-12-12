// Renaming a list or an event changes the readable part of its link. Links
// sent before that redirect to the new one (src/lib/list-links.ts,
// src/lib/event-links.ts). "Get a new link" still turns every earlier link
// off, the ones from before a rename too.

import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";
import {
  createAccount,
  createExchangeEvent,
  createWishlist,
  db,
  joinExchange,
  saveEventEdits,
  signIn,
  SITE_URL,
  uniqueEmail,
  uniqueId,
  waitForReact,
} from "./fixtures";
import { localSupabase } from "./local-supabase";

/** Signs a guest's "see your gifts" link, as src/lib/buyer-link.ts does. */
function buyerSig(email: string, slug: string) {
  return createHmac("sha256", localSupabase().serviceRoleKey).update(`${email}:${slug}`).digest("hex").slice(0, 16);
}

test("a renamed list's old link redirects, until its link is replaced", async ({ page, browser }) => {
  const owner = await createAccount("Maya Owner");
  const { registry, item } = await createWishlist(owner.id);
  const oldSlug = registry.slug as string;
  const code = oldSlug.split("-").pop()!;
  const { guests } = await createExchangeEvent(owner.id, [{ name: "Maya", email: owner.email }]);
  await joinExchange(await (await browser.newContext()).newPage(), guests[0].rsvpPath, `${SITE_URL}/r/${oldSlug}`);

  await signIn(page, owner);
  await page.goto(`/dashboard/registry/${registry.id}/settings`);
  const title = page.getByRole("textbox", { name: "Title" });
  await waitForReact(title);
  await title.fill("Maya's Wishlist");
  await page.locator("form", { has: title }).getByRole("button", { name: "Save" }).click();
  // The page's own link changes with it.
  const newSlug = `maya-s-wishlist-${code}`;
  await expect(page.getByText(`/r/${newSlug}`)).toBeVisible();

  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/r/${oldSlug}?item=${item.id}`);
  await expect(guest).toHaveURL(`${SITE_URL}/r/${newSlug}?item=${item.id}`);
  await expect(guest.getByRole("heading", { name: "Maya's Wishlist" })).toBeVisible();
  const { data: rsvp } = await db.from("event_guests").select("wishlist_url").eq("id", guests[0].id).single();
  expect(rsvp?.wishlist_url).toBe(`${SITE_URL}/r/${newSlug}`);

  // A guest's signed "see your gifts" link still proves who they are.
  const email = uniqueEmail("guest");
  const signed = (slug: string) => `/r/${slug}?${new URLSearchParams({ email, sig: buyerSig(email, slug) })}`;
  await guest.goto(signed(oldSlug));
  await expect(guest).toHaveURL(`${SITE_URL}${signed(newSlug)}`);

  // A private list's old link doesn't say what it's called now.
  await db.from("registries").update({ is_public: false, is_private: true }).eq("id", registry.id);
  expect((await guest.goto(`/r/${oldSlug}`))?.status()).toBe(404);
  await expect(guest).toHaveURL(`${SITE_URL}/r/${oldSlug}`);
  await page.goto(`/r/${oldSlug}`);
  await expect(page).toHaveURL(`${SITE_URL}/r/${newSlug}`);
  await db.from("registries").update({ is_private: false }).eq("id", registry.id);
  expect((await guest.goto(`/r/${oldSlug}`))?.status()).toBe(200);

  await page.goto(`/dashboard/registry/${registry.id}/settings`);
  const replace = page.getByRole("button", { name: "Get a new link" });
  await waitForReact(replace);
  await replace.click();
  await page.getByRole("button", { name: "Replace link" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The old link no longer works" })).toBeVisible();
  for (const slug of [oldSlug, newSlug]) {
    expect((await guest.goto(`/r/${slug}`))?.status()).toBe(404);
  }
});

test("a renamed event's old links keep working for guests", async ({ page, browser }) => {
  const owner = await createAccount("Sandra Okafor");
  const code = uniqueId();
  const oldSlug = `leo-turns-three-${code}`;
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: owner.id, slug: oldSlug, title: "Leo turns three", event_type: "birthday", event_date: "2099-06-01", open_rsvp: true })
    .select("id")
    .single();
  if (error) throw error;
  const token = uniqueId() + uniqueId();
  const { error: guestError } = await db
    .from("event_guests")
    .insert({ event_id: event.id, name: "Glinda Guest", email: uniqueEmail("guest"), token });
  if (guestError) throw guestError;

  // A guest has the invitation open while the host renames the event.
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(`/e/${oldSlug}?g=${token}`);
  const going = guest.getByRole("button", { name: "Going" });
  await waitForReact(going);

  await signIn(page, owner);
  await page.goto(`/dashboard/events/${event.id}/edit`);
  const name = page.getByRole("textbox", { name: "Event name" });
  await waitForReact(name);
  await name.fill("Leo turns four!");
  await saveEventEdits(page);
  await page.waitForURL(`**/dashboard/events/${event.id}?tab=settings`);
  const newSlug = `leo-turns-four-${code}`;
  const { data: saved } = await db.from("events").select("slug").eq("id", event.id).single();
  expect(saved?.slug).toBe(newSlug);

  // Their answer still saves.
  await going.click();
  await guest.getByRole("button", { name: "Send RSVP" }).click();
  await expect
    .poll(async () => (await db.from("event_guests").select("rsvp_status").eq("token", token).single()).data?.rsvp_status)
    .toBe("yes");

  // The link in their invitation email goes to the new one, as them.
  await guest.goto(`/e/${oldSlug}?g=${token}`);
  await expect(guest).toHaveURL(`${SITE_URL}/e/${newSlug}?g=${token}`);
  await expect(guest.getByRole("heading", { name: "Leo turns four!" })).toBeVisible();
  const calendar = await guest.request.get(`/e/${oldSlug}/calendar`);
  expect(await calendar.text()).toContain("Leo turns four!");
});
