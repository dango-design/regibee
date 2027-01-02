// An event's photo album (src/lib/event-photos.ts): guests and hosts add
// photos and see everyone's, each removes their own, a host removes any, and
// nobody else sees them. See .claude/rules/event-photos.md.

import { randomUUID } from "node:crypto";
import path from "node:path";
import sharp from "sharp";
import { expect, test, type Page } from "./test";
import { createAccount, db, signIn, uniqueEmail, uniqueId, waitForReact } from "./fixtures";

const REFUSED_PHOTO = path.join(__dirname, "files", "refused-photo.png");
const album = (page: Page) => page.getByRole("region", { name: "Photos" });

/** A plain photo with a camera's details in it, GPS among them. */
async function photo(name: string, color: string) {
  const buffer = await sharp({ create: { width: 2400, height: 1800, channels: 3, background: color } })
    .withExif({ IFD0: { Make: "TestCam" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "37/1 46/1 0/1" } })
    .jpeg()
    .toBuffer();
  return { name, mimeType: "image/jpeg", buffer };
}

async function add(page: Page, files: Parameters<ReturnType<Page["locator"]>["setInputFiles"]>[0]) {
  const input = album(page).locator('input[type="file"]');
  await waitForReact(input);
  await input.setInputFiles(files);
}

async function party(extra: Record<string, unknown> = {}) {
  const host = await createAccount("Hal Host");
  const id = uniqueId();
  const { data: event, error } = await db
    .from("events")
    .insert({ owner_id: host.id, slug: `e2e-photos-${id}`, title: `Party ${id}`, event_type: "gathering", allow_photos: true, ...extra })
    .select("id, slug")
    .single();
  if (error) throw error;
  const { data: guests, error: guestError } = await db
    .from("event_guests")
    .insert(["Ann", "Bo"].map((name) => ({ event_id: event.id, name, email: uniqueEmail(name.toLowerCase()), token: randomUUID().replace(/-/g, "") })))
    .select("id, name, token");
  if (guestError) throw guestError;
  const guest = (name: string) => guests.find((g) => g.name === name)!;
  return { host, event: event as { id: string; slug: string }, guest, path: (name: string) => `/e/${event.slug}?g=${guest(name).token}` };
}

const files = async (eventId: string) => ((await db.storage.from("event-albums").list(eventId)).data ?? []).map((f) => f.name);

test("guests and hosts share an album, and only they see it", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const { host, event, path: link } = await party();

  await page.goto(link("Ann"));
  await expect(album(page).getByText("No photos yet.")).toBeVisible();
  await add(page, [await photo("one.jpg", "#a0e4d4"), await photo("two.jpg", "#f9b8b9")]);
  await expect(album(page).getByRole("button", { name: /^Open photo \d of 2, from you$/ })).toHaveCount(2);

  // Each is kept small, in two sizes, without the camera's details.
  const { data: rows } = await db.from("event_photos").select("id, width, height, name").eq("event_id", event.id);
  expect(rows).toHaveLength(2);
  expect(rows![0]).toMatchObject({ width: 1600, height: 1200, name: "Ann" });
  const kept = await db.storage.from("event-albums").download(`${event.id}/${rows![0].id}.jpg`);
  const details = await sharp(Buffer.from(await kept.data!.arrayBuffer())).metadata();
  expect(details.exif).toBeUndefined();
  // The bucket is private.
  const open = db.storage.from("event-albums").getPublicUrl(`${event.id}/${rows![0].id}.jpg`).data.publicUrl;
  expect((await page.request.get(open)).ok()).toBe(false);

  // Bo sees Ann's photo, can report it and can't remove it.
  const bo = await browser.newPage();
  await bo.goto(link("Bo"));
  await album(bo).getByRole("button", { name: "Open photo 1 of 2, from Ann" }).click();
  const photoDialog = bo.getByRole("dialog", { name: "From Ann" });
  await expect
    .poll(() => photoDialog.getByRole("img", { name: "Photo from Ann" }).evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(1600);
  await photoDialog.getByRole("button", { name: "More actions for this photo" }).click();
  await expect(bo.getByRole("menuitem", { name: "Remove photo" })).toHaveCount(0);
  await bo.getByRole("menuitem", { name: "Report photo" }).click();
  const report = bo.getByRole("dialog", { name: "Report photo" });
  await report.getByText("Something else").click();
  await report.getByRole("button", { name: "Send report" }).click();
  await expect(bo.getByText("Report sent")).toBeVisible();
  const { data: reports } = await db.from("content_reports").select("kind, photo_id, copy").eq("event_id", event.id);
  expect(reports).toMatchObject([{ kind: "photo", copy: { name: "Ann" } }]);
  await bo.close();

  // The plain link shows no album.
  const stranger = await browser.newPage();
  await stranger.goto(`/e/${event.slug}`);
  await expect(stranger.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(album(stranger)).toHaveCount(0);
  const sent = await stranger.request.post("/api/event-photos", {
    multipart: { slug: event.slug, photo: await photo("no.jpg", "#000000") },
  });
  expect(await sent.json()).toMatchObject({ error: "Open the link in your invitation to add photos." });
  await stranger.close();

  // Ann removes one of hers. Both of its files go.
  await album(page).getByRole("button", { name: "Open photo 1 of 2, from you" }).click();
  await page.getByRole("button", { name: "More actions for this photo" }).click();
  await page.getByRole("menuitem", { name: "Remove photo" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(album(page).getByRole("button", { name: /^Open photo/ })).toHaveCount(1);
  await expect.poll(() => files(event.id)).toHaveLength(2);

  // The host adds one and removes Ann's.
  const hosting = await browser.newPage();
  await signIn(hosting, host);
  await hosting.goto(`/dashboard/events/${event.id}?tab=photos`);
  await add(hosting, await photo("host.jpg", "#d9c8f0"));
  await expect(album(hosting).getByRole("button", { name: "Open photo 1 of 2, from you" })).toBeVisible();
  await album(hosting).getByRole("button", { name: "Open photo 2 of 2, from Ann" }).click();
  await hosting.getByRole("button", { name: "More actions for this photo" }).click();
  await hosting.getByRole("menuitem", { name: "Remove photo" }).click();
  await hosting.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(album(hosting).getByRole("button", { name: /^Open photo/ })).toHaveCount(1);
  await hosting.close();
});

test("a refused photo is never stored, and one past the limit isn't added", async ({ page }) => {
  const { event, guest, path: link } = await party();
  await page.goto(link("Ann"));
  await add(page, REFUSED_PHOTO);
  await expect(album(page).getByText("That photo can't be used on Regibee. Choose a different one.")).toBeVisible();
  expect(await files(event.id)).toEqual([]);

  await db
    .from("event_photos")
    .insert(Array.from({ length: 30 }, () => ({ event_id: event.id, guest_id: guest("Ann").id, name: "Ann", width: 10, height: 10 })))
    .throwOnError();
  await add(page, await photo("more.jpg", "#a0e4d4"));
  await expect(album(page).getByText("You can add up to 30 photos.")).toBeVisible();
});

test("before the day, guests see no album, and turning it off hides it", async ({ page }) => {
  const day = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { event, path: link } = await party({ event_date: day });
  await page.goto(link("Ann"));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(album(page)).toHaveCount(0);

  await db.from("events").update({ event_date: null }).eq("id", event.id).throwOnError();
  await page.reload();
  await expect(album(page)).toBeVisible();

  await db.from("events").update({ allow_photos: false }).eq("id", event.id).throwOnError();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(album(page)).toHaveCount(0);
});

test("photos follow a block, and an event's deletion takes the files", async ({ page }) => {
  const { host, event, guest, path: link } = await party();
  const ann = await createAccount("Ann Blocked");
  const bo = await createAccount("Bo Blocker");
  await db.from("event_guests").update({ profile_id: ann.id }).eq("id", guest("Ann").id).throwOnError();
  await db.from("event_guests").update({ profile_id: bo.id }).eq("id", guest("Bo").id).throwOnError();
  await page.goto(link("Ann"));
  await add(page, await photo("one.jpg", "#a0e4d4"));
  await expect(album(page).getByRole("button", { name: /^Open photo/ })).toHaveCount(1);
  await db.from("user_blocks").insert({ blocker_id: bo.id, blocked_id: ann.id }).throwOnError();
  await page.goto(link("Bo"));
  await expect(album(page).getByText("No photos yet.")).toBeVisible();

  await signIn(page, host);
  await page.goto(`/dashboard/events/${event.id}`);
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Delete event" }).click();
  const dialog = page.getByRole("dialog");
  const sentence = dialog.getByRole("textbox");
  await sentence.fill("I want to delete this event");
  await dialog.getByRole("button", { name: "Delete event" }).click();
  await page.waitForURL(/\/dashboard\/events$/);
  await expect.poll(() => files(event.id)).toEqual([]);
});
