// Profile photos: adding one on the Account page, where it shows, how small
// it's stored, and that replaced and removed photos are deleted
// (src/lib/upload-profile-photo.ts and setProfilePhoto in
// src/lib/actions/profile.ts).

import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "./test";
import { createAccount, db, signIn, uniqueId, waitForReact } from "./fixtures";

const BUCKET = "profile-photos";

/** A photo like a phone's: a noisy JPEG, `width` by `height`, made in the browser. */
async function makePhoto(page: Page, width: number, height: number, type = "image/jpeg") {
  const base64 = await page.evaluate(
    async ({ width, height, type }) => {
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext("2d")!;
      const gradient = context.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, "#f6c445");
      gradient.addColorStop(1, "#3b82f6");
      context.fillStyle = gradient;
      context.fillRect(0, 0, width, height);
      // Noise, so the file is big like a real photo.
      const image = context.getImageData(0, 0, width, height);
      for (let i = 0; i < image.data.length; i += 4) {
        const n = (Math.random() - 0.5) * 80;
        image.data[i] += n;
        image.data[i + 1] += n;
        image.data[i + 2] += n;
      }
      context.putImageData(image, 0, 0);
      const blob = await canvas.convertToBlob({ type, quality: 0.95 });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(binary);
    },
    { width, height, type },
  );
  return Buffer.from(base64, "base64");
}

/** The Account page's photo picker, once React has taken it over. */
async function photoPicker(page: Page) {
  const input = page.locator('#profile input[type="file"]');
  await waitForReact(input);
  return input;
}

/** The files in the account's photo folder. */
async function storedPhotos(publicId: string) {
  const { data, error } = await db.storage.from(BUCKET).list(publicId);
  if (error) throw error;
  return (data ?? []).filter((file) => file.id);
}

/** The width, height and size in bytes of the image at `url`. */
async function imageFacts(page: Page, url: string) {
  return page.evaluate(async (url) => {
    const blob = await (await fetch(url)).blob();
    const bitmap = await createImageBitmap(blob);
    return { width: bitmap.width, height: bitmap.height, bytes: blob.size, type: blob.type };
  }, url);
}

test("adding, changing and removing a profile photo", async ({ page }) => {
  const account = await createAccount("Remi Photo");
  const { data: profile } = await db.from("profiles").select("public_id").eq("id", account.id).single();
  const publicId = profile!.public_id as string;

  await signIn(page, account);
  await page.goto("/dashboard/account");
  const card = page.locator("#profile");
  await expect(card.getByText("RP", { exact: true })).toBeVisible();

  // A big landscape photo, as a phone takes them.
  const big = await makePhoto(page, 4000, 3000);
  expect(big.length).toBeGreaterThan(1_000_000);
  await (await photoPicker(page)).setInputFiles({ name: "big.jpg", mimeType: "image/jpeg", buffer: big });
  await expect(card.getByRole("button", { name: "Change photo" })).toBeVisible();

  // It's stored as a small square JPEG, and saved on the profile.
  const photo = card.locator("img");
  await expect(photo).toHaveAttribute("src", new RegExp(`/storage/v1/object/public/${BUCKET}/${publicId}/[0-9a-f-]+\\.jpg$`));
  const firstUrl = (await photo.getAttribute("src"))!;
  const facts = await imageFacts(page, firstUrl);
  expect(facts).toMatchObject({ width: 384, height: 384, type: "image/jpeg" });
  expect(facts.bytes).toBeLessThan(80 * 1024);
  const { data: saved } = await db.from("profiles").select("avatar_url").eq("id", account.id).single();
  expect(saved?.avatar_url).toBe(firstUrl);
  expect(await storedPhotos(publicId)).toHaveLength(1);

  // The menu at the top shows it too, and so does the profile page.
  await expect(page.getByRole("button", { name: /Account menu/ }).locator("img")).toHaveAttribute("src", firstUrl);
  await page.goto(`/u/${publicId}`);
  await expect(page.getByRole("heading", { name: "Remi Photo" })).toBeVisible();
  await expect(page.locator("main img").first()).toHaveAttribute("src", firstUrl);

  // A small PNG replaces it. It's cropped to a square, not enlarged, and the
  // old photo is deleted.
  await page.goto("/dashboard/account");
  const small = await makePhoto(page, 200, 120, "image/png");
  await (await photoPicker(page)).setInputFiles({ name: "small.png", mimeType: "image/png", buffer: small });
  await expect(photo).not.toHaveAttribute("src", firstUrl);
  const secondUrl = (await photo.getAttribute("src"))!;
  expect(await imageFacts(page, secondUrl)).toMatchObject({ width: 120, height: 120, type: "image/jpeg" });
  const files = await storedPhotos(publicId);
  expect(files.map((file) => file.name)).toEqual([secondUrl.split("/").pop()]);

  // Removing it goes back to initials and deletes the file.
  await card.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("dialog", { name: "Remove your photo?" }).getByRole("button", { name: "Remove photo" }).click();
  await expect(card.getByRole("button", { name: "Upload photo" })).toBeVisible();
  await expect(card.getByText("RP", { exact: true })).toBeVisible();
  await expect.poll(async () => (await storedPhotos(publicId)).length).toBe(0);
  const { data: removed } = await db.from("profiles").select("avatar_url").eq("id", account.id).single();
  expect(removed?.avatar_url).toBeNull();
});

test("a person's photo shows wherever people are listed, except once they're blocked", async ({ page }) => {
  const viewer = await createAccount("Vera Viewer");
  const name = `Photo ${uniqueId()}`;
  const friend = await createAccount(name);
  const { data: profile } = await db.from("profiles").select("public_id").eq("id", friend.id).single();
  const file = `${profile!.public_id}/${randomUUID()}.jpg`;
  await signIn(page, viewer);
  const { error: uploadError } = await db.storage
    .from(BUCKET)
    .upload(file, await makePhoto(page, 100, 100), { contentType: "image/jpeg" });
  if (uploadError) throw uploadError;
  const url = db.storage.from(BUCKET).getPublicUrl(file).data.publicUrl;
  await db.from("profiles").update({ avatar_url: url, discoverable: true }).eq("id", friend.id);
  // Each follows the other.
  const { error: followError } = await db.from("follows").insert([
    { follower_id: viewer.id, followee_id: friend.id, status: "approved" },
    { follower_id: friend.id, followee_id: viewer.id, status: "approved" },
  ]);
  if (followError) throw followError;

  // The Friends tab: people you follow, and search.
  await page.goto("/dashboard/following");
  await expect(page.getByRole("listitem").filter({ hasText: name }).locator("img")).toHaveAttribute("src", url);
  const search = page.getByRole("searchbox", { name: "Find people" });
  await waitForReact(search);
  await search.fill(name);
  // Once in the results, once under People you follow.
  await expect(page.getByRole("listitem").filter({ hasText: name }).locator("img")).toHaveCount(2);

  // Followers and Following on the Account page.
  await page.goto("/dashboard/account");
  await expect(page.locator(`#followers img[src="${url}"]`)).toHaveCount(1);
  await expect(page.locator(`#following img[src="${url}"]`)).toHaveCount(1);

  // A photo from anywhere else on the web doesn't count.
  await db.from("profiles").update({ avatar_url: "https://example.com/someone.jpg" }).eq("id", friend.id);
  await page.reload();
  await expect(page.locator("#followers").getByText(name)).toBeVisible();
  await expect(page.locator("#followers img, #following img")).toHaveCount(0);

  // Someone blocked shows as initials.
  await db.from("profiles").update({ avatar_url: url }).eq("id", friend.id);
  await db.from("follows").delete().or(`follower_id.eq.${viewer.id},followee_id.eq.${viewer.id}`);
  await db.from("user_blocks").insert({ blocker_id: viewer.id, blocked_id: friend.id });
  await page.reload();
  await expect(page.getByRole("link", { name })).toBeVisible();
  await expect(page.locator(`img[src="${url}"]`)).toHaveCount(0);
});

test("the account menu adds a first photo, then stops offering", async ({ page }) => {
  const account = await createAccount("Remi Menu");
  await signIn(page, account);
  await page.goto("/dashboard");
  const menuButton = page.getByRole("button", { name: /Account menu/ });
  await waitForReact(menuButton);
  await menuButton.click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("menuitem", { name: "Add a photo" }).click();
  await (await chooser).setFiles({ name: "me.jpg", mimeType: "image/jpeg", buffer: await makePhoto(page, 800, 600) });
  await expect(page.getByText("Photo added")).toBeVisible();
  await expect(menuButton.locator("img")).toHaveAttribute("src", new RegExp(`/${BUCKET}/`));

  await menuButton.click();
  await expect(page.getByRole("menuitem", { name: "Your profile" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Add a photo" })).toHaveCount(0);
});

test("following and approving ask for a photo until it's added or declined", async ({ page }) => {
  const account = await createAccount("Asa Asked");
  const people = await Promise.all(["Flo", "Gus", "Hal"].map((first) => createAccount(`${first} ${uniqueId()}`)));
  const { data } = await db.from("profiles").select("id, public_id, full_name").in("id", people.map((p) => p.id));
  const [flo, gus, hal] = people.map((p) => data!.find((row) => row.id === p.id)!);
  const ask = page.getByText(/^Add a photo so .* can see it's you\.$/);
  const follow = async (person: { public_id: string }) => {
    await page.goto(`/u/${person.public_id}`);
    await page.getByRole("main").getByRole("button", { name: "Follow", exact: true }).click();
    await expect(page.getByRole("button", { name: "Requested" })).toBeVisible();
  };

  await signIn(page, account);
  await follow(flo);
  await expect(ask).toHaveText(`Add a photo so ${flo.full_name} can see it's you.`);

  // Approving the only request on Home takes its card away. The line stays.
  await db.from("follows").insert({ follower_id: gus.id, followee_id: account.id, status: "pending" });
  await page.goto("/dashboard");
  await expect(ask).toHaveCount(0);
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0);
  await expect(ask).toHaveText(`Add a photo so ${gus.full_name} can see it's you.`);

  // "Not now" is for good.
  await page.getByRole("button", { name: "Not now" }).click();
  await expect(ask).toHaveCount(0);
  await expect
    .poll(async () => (await db.from("profiles").select("photo_ask_closed_at").eq("id", account.id).single()).data?.photo_ask_closed_at)
    .toBeTruthy();
  await follow(hal);
  await expect(ask).toHaveCount(0);

  // Someone who never said no can add one right there, and isn't asked again.
  await db.from("profiles").update({ photo_ask_closed_at: null }).eq("id", account.id);
  await db.from("follows").delete().eq("follower_id", account.id);
  await follow(flo);
  const input = page.locator('main input[type="file"]');
  await input.setInputFiles({ name: "me.jpg", mimeType: "image/jpeg", buffer: await makePhoto(page, 600, 600) });
  await expect(page.getByText("Photo added")).toBeVisible();
  await follow(gus);
  await expect(ask).toHaveCount(0);
});

test("a file that isn't a photo is refused", async ({ page }) => {
  const account = await createAccount("Remi Notaphoto");
  await signIn(page, account);
  await page.goto("/dashboard/account");
  const card = page.locator("#profile");
  await (await photoPicker(page)).setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not a photo"),
  });
  await expect(card.getByText("That file isn't a photo. Choose a JPEG, PNG or WebP image.")).toBeVisible();
  await expect(card.getByRole("button", { name: "Upload photo" })).toBeVisible();
});

test("deleting an account deletes its profile photo", async ({ page }) => {
  const account = await createAccount("Remi Leaving");
  const { data: profile } = await db.from("profiles").select("public_id").eq("id", account.id).single();
  const publicId = profile!.public_id as string;

  await signIn(page, account);
  await page.goto("/dashboard/account");
  const card = page.locator("#profile");
  const photo = await makePhoto(page, 800, 800);
  await (await photoPicker(page)).setInputFiles({ name: "me.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(card.getByRole("button", { name: "Change photo" })).toBeVisible();
  expect(await storedPhotos(publicId)).toHaveLength(1);

  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("dialog");
  // The account has no registries or events, so there's nothing to type.
  await dialog.getByRole("button", { name: "Delete account" }).click();
  await page.waitForURL((url) => url.pathname === "/");

  await expect.poll(async () => (await storedPhotos(publicId)).length).toBe(0);
});
