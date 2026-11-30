// Run with: node --test src/lib/store-perks.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStorePerks, canMarkRequested, welcomeBoxLabel, type PerkItem, type PerkPurchase } from "./store-perks.ts";

const babylistItem: PerkItem = { id: "b1", external_url: "https://www.babylist.com/gp/example/0000/0000", is_parent_purchased: false };
const amazonItem: PerkItem = {
  id: "a1",
  external_url: "https://www.amazon.com/dp/B0EXAMPLE1?colid=EXAMPLE&coliid=EXAMPLE1",
  is_parent_purchased: false,
};

function rows(purchases: PerkPurchase[], welcomeBoxDone: ("babylist" | "amazon")[] = []) {
  return buildStorePerks({
    items: [babylistItem, amazonItem],
    purchases,
    linkedRegistries: [{ store: "babylist", url: "https://www.babylist.com/list/example" }],
    dueDate: null,
    today: "2026-11-29",
    state: { welcomeBoxDone, emails: true, sent: [] },
  });
}

const box = (all: ReturnType<typeof rows>, store: string) => all.find((r) => r.storeId === store)!.welcomeBox!;

test("Babylist's box waits for the owner's own order, not a guest's gift", () => {
  for (const purchases of [[], [{ registry_item_id: "b1", status: "reserved" }]]) {
    const babylist = box(rows(purchases), "babylist");
    assert.equal(babylist.status, "waiting");
    assert.equal(babylist.afterGift, false);
    assert.equal(welcomeBoxLabel(babylist), "Needs a $30 Babylist Shop order");
    assert.equal(canMarkRequested(babylist), true);
  }
});

test("Babylist's box shows as requested once the owner says so", () => {
  const babylist = box(rows([], ["babylist"]), "babylist");
  assert.equal(babylist.status, "done");
  assert.equal(welcomeBoxLabel(babylist), "Requested");
  assert.equal(canMarkRequested(babylist), false);
});

test("Amazon's box still waits for the first gift", () => {
  const before = box(rows([]), "amazon");
  assert.equal(before.status, "waiting");
  assert.equal(welcomeBoxLabel(before), "After first gift");
  assert.equal(canMarkRequested(before), false);

  const after = box(rows([{ registry_item_id: "a1", status: "reserved" }]), "amazon");
  assert.equal(after.status, "ready");
  assert.equal(welcomeBoxLabel(after), "Ready to request");
  // The first-gift banner has its own button.
  assert.equal(canMarkRequested(after), false);
});
