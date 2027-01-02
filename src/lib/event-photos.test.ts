// Run with: node --test src/lib/event-photos.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_PHOTOS_PER_EVENT,
  MAX_PHOTOS_PER_GUEST,
  albumFullError,
  albumOpenToGuests,
  albumPhotoPaths,
  guestSeesAlbum,
  notAddedText,
} from "./event-photos.ts";

test("guests can add photos from the day of the event", () => {
  assert.equal(albumOpenToGuests("2027-01-10", "2027-01-09"), false);
  assert.equal(albumOpenToGuests("2027-01-10", "2027-01-10"), true);
  assert.equal(albumOpenToGuests("2027-01-10", "2027-03-01"), true);
  assert.equal(albumOpenToGuests(null, "2027-01-09"), true);
});

test("guests see the album once it's open or has a photo", () => {
  assert.equal(guestSeesAlbum({ open: false, photos: 0, cancelled: false }), false);
  assert.equal(guestSeesAlbum({ open: false, photos: 1, cancelled: false }), true);
  assert.equal(guestSeesAlbum({ open: true, photos: 0, cancelled: false }), true);
  assert.equal(guestSeesAlbum({ open: true, photos: 0, cancelled: true }), false);
  assert.equal(guestSeesAlbum({ open: true, photos: 2, cancelled: true }), true);
});

test("a guest has a limit of their own, and everyone shares the album's", () => {
  assert.equal(albumFullError({ own: MAX_PHOTOS_PER_GUEST - 1, all: 100 }), null);
  assert.match(albumFullError({ own: MAX_PHOTOS_PER_GUEST, all: 100 })!, /up to 30/);
  assert.equal(albumFullError({ own: null, all: MAX_PHOTOS_PER_EVENT - 1 }), null);
  assert.match(albumFullError({ own: null, all: MAX_PHOTOS_PER_EVENT })!, /full/);
});

test("a photo's two files sit in the event's folder", () => {
  assert.deepEqual(albumPhotoPaths("e1", "p1"), { full: "e1/p1.jpg", small: "e1/p1-small.jpg" });
});

test("what wasn't added is counted only when several were picked", () => {
  assert.equal(notAddedText(1, 1, "This album is full."), "This album is full.");
  assert.equal(notAddedText(2, 5, "This album is full."), "2 of 5 photos weren't added. This album is full.");
});
