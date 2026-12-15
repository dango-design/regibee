import assert from "node:assert/strict";
import { test } from "node:test";

import { elfsterSyncLine } from "./elfster-sync-words.ts";

test("elfsterSyncLine names one wishlist as Elfster and counts more", () => {
  assert.equal(elfsterSyncLine(1, "5 minutes ago"), "Syncs with Elfster · Last synced 5 minutes ago");
  assert.equal(elfsterSyncLine(2, "Nov 2"), "Syncs with 2 Elfster wishlists · Last synced Nov 2");
});

test("elfsterSyncLine writes the time as part of the sentence", () => {
  assert.equal(elfsterSyncLine(1, "Just now"), "Syncs with Elfster · Last synced just now");
  assert.equal(elfsterSyncLine(1, "Yesterday"), "Syncs with Elfster · Last synced yesterday");
});
