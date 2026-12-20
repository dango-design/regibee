// Filtering what people post (src/lib/content-filter.ts and
// src/lib/photo-filter-server.ts): a blocked word stops a comment, and a
// photo the nudity model refuses isn't saved and is deleted from storage.
// See "Filtering" in .claude/rules/reports.md.

import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, test, type Page } from "./test";
import { createAccount, db, signIn, uniqueEmail, uniqueId, waitForReact } from "./fixtures";

// Colored noise, made by nudging pixels until the model scores it as porn.
// It shows nothing, so it's safe to keep in the repo.
const REFUSED_PHOTO = path.join(__dirname, "files", "refused-photo.png");

test("a comment with a blocked word isn't posted, and the guest is told which word", async ({ page }) => {
  const host = await createAccount("Hal Host");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-filter-${id}`, title: `Party ${id}`, event_type: "gathering", allow_comments: true })
    .select("id, slug")
    .single();
  if (error) throw error;
  const token = randomUUID().replace(/-/g, "");
  const { error: guestError } = await db
    .from("event_guests")
    .insert({ event_id: event.id, token, name: "Cy", email: uniqueEmail("cy") });
  if (guestError) throw guestError;

  await page.goto(`/e/${event.slug}?g=${token}`);
  const box = page.getByRole("textbox", { name: "Write a comment" });
  await box.fill("This is going to be f.u.c.k.i.n.g great");
  await page.getByRole("button", { name: "Post" }).click();
  await expect(page.getByText('Take out "fucking" and try again.')).toBeVisible();
  const { count } = await db.from("event_comments").select("id", { count: "exact", head: true }).eq("event_id", event.id);
  expect(count).toBe(0);

  // With the word taken out, it posts.
  await box.fill("This is going to be great");
  await page.getByRole("button", { name: "Post" }).click();
  await expect(page.getByText("This is going to be great")).toBeVisible();
});

async function photoPicker(page: Page) {
  const input = page.locator('#profile input[type="file"]');
  await waitForReact(input);
  return input;
}

test("a refused profile photo isn't saved, and the upload is deleted", async ({ page }) => {
  const account = await createAccount("Pat Filter");
  const { data: profile } = await db.from("profiles").select("public_id").eq("id", account.id).single();
  const publicId = profile!.public_id as string;

  await signIn(page, account);
  await page.goto("/dashboard/account");
  const card = page.locator("#profile");
  await (await photoPicker(page)).setInputFiles({
    name: "photo.png",
    mimeType: "image/png",
    buffer: await readFile(REFUSED_PHOTO),
  });
  await expect(page.getByText("That photo can't be used on Regibee. Choose a different one.")).toBeVisible();
  await expect(card.getByRole("button", { name: "Upload photo" })).toBeVisible();

  const { data: saved } = await db.from("profiles").select("avatar_url").eq("id", account.id).single();
  expect(saved?.avatar_url || null).toBeNull();
  await expect
    .poll(async () => {
      const { data } = await db.storage.from("profile-photos").list(publicId);
      return (data ?? []).filter((file) => file.id).length;
    })
    .toBe(0);
});
