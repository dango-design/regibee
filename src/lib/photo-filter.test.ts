import { test } from "node:test";
import assert from "node:assert/strict";
import { ITEM_LINK_REFUSE_AT, REFUSE_AT, isStoreImage, photoRefused, uploadedPhotoPath } from "./photo-filter.ts";

const scores = (porn: number, hentai: number, sexy = 0) => ({
  Drawing: 0,
  Hentai: hentai,
  Neutral: 1 - porn - hentai - sexy,
  Porn: porn,
  Sexy: sexy,
});

test("refuses a photo the model is sure is porn, drawn or photographed", () => {
  assert.equal(photoRefused(scores(0.95, 0)), true);
  assert.equal(photoRefused(scores(0, 0.9)), true);
  assert.equal(photoRefused(scores(0.5, 0.4)), true);
  assert.equal(photoRefused(scores(REFUSE_AT, 0)), true);
});

test("lets through a photo the model isn't sure about, and ignores its Sexy score", () => {
  assert.equal(photoRefused(scores(0.3, 0.2)), false);
  assert.equal(photoRefused(scores(0.1, 0, 0.89)), false);
});

test("holds an item's photo link to a higher line", () => {
  // Store photos of a nursing pillow and a high chair's buckle scored about this.
  assert.equal(photoRefused(scores(0.83, 0.02)), true);
  assert.equal(photoRefused(scores(0.83, 0.02), ITEM_LINK_REFUSE_AT), false);
  assert.equal(photoRefused(scores(0.9, 0.05), ITEM_LINK_REFUSE_AT), true);
  assert.ok(ITEM_LINK_REFUSE_AT > REFUSE_AT);
});

const SUPABASE = "https://example.supabase.co";

test("finds the bucket and path of an uploaded photo", () => {
  assert.deepEqual(uploadedPhotoPath(`${SUPABASE}/storage/v1/object/public/profile-photos/abc/1.jpg`, SUPABASE), {
    bucket: "profile-photos",
    path: "abc/1.jpg",
  });
  assert.deepEqual(uploadedPhotoPath(`${SUPABASE}/storage/v1/object/public/event-images/e1/p.gif?v=2`, SUPABASE), {
    bucket: "event-images",
    path: "e1/p.gif",
  });
});

test("treats anything else as a link", () => {
  assert.equal(uploadedPhotoPath("https://example.com/photo.jpg", SUPABASE), null);
  assert.equal(uploadedPhotoPath(`${SUPABASE}/storage/v1/object/public/other-bucket/a.jpg`, SUPABASE), null);
  assert.equal(uploadedPhotoPath(`${SUPABASE}/storage/v1/object/public/registry-photos/../secret`, SUPABASE), null);
  assert.equal(uploadedPhotoPath(`${SUPABASE}/storage/v1/object/public/registry-photos/`, SUPABASE), null);
  assert.equal(uploadedPhotoPath(`${SUPABASE}/storage/v1/object/public/registry-photos/a.jpg`, ""), null);
});

test("knows the big stores' picture servers", () => {
  assert.equal(isStoreImage("https://m.media-amazon.com/images/I/71abc.jpg"), true);
  assert.equal(isStoreImage("https://target.scene7.com/is/image/Target/GUEST_1"), true);
  assert.equal(isStoreImage("https://i5.walmartimages.com/asr/1.jpeg"), true);
  assert.equal(isStoreImage("https://assets.pkimgs.com/pkimgs/rk/images/dp/wcm/1/img2m.jpg"), true);
  assert.equal(isStoreImage("https://example.com/m.media-amazon.com.jpg"), false);
  assert.equal(isStoreImage("https://notmedia-amazon.com/a.jpg"), false);
  assert.equal(isStoreImage("not a url"), false);
});
