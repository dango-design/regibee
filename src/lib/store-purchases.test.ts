import assert from "node:assert/strict";
import { test } from "node:test";
import { cardGiftCounts, itemAsRevealed, itemProgress, ownerItemStatus, takenQuantity, withStoreBought } from "./gifts.ts";
import { listPreview } from "./event-list-preview.ts";
import { amazonRegistryIds, amazonRegistryLink, matchStorePurchases, parseStorePurchase, storeReadsDue } from "./store-purchases.ts";

const REGISTRY = "ABCDEFGH12345";
const link = (asin: string, item: string, registry = REGISTRY) =>
  `https://www.amazon.com/Some-Thing/dp/${asin}?colid=${registry}&coliid=${item}&sbo=x%3D`;

test("reads the registry, item and product from an Amazon registry link", () => {
  assert.deepEqual(amazonRegistryLink(link("B000000001", "IAAAAAA1")), {
    registryId: REGISTRY,
    itemId: "IAAAAAA1",
    productId: "B000000001",
  });
  assert.equal(amazonRegistryLink("https://www.amazon.com/dp/B000000001"), null);
  assert.equal(amazonRegistryLink(`https://amazon.com.example.com/dp/B000000001?colid=${REGISTRY}&coliid=IAAAAAA1`), null);
  assert.equal(amazonRegistryLink(null), null);
  assert.deepEqual(amazonRegistryIds([link("B000000001", "IAAAAAA1"), link("B000000002", "IAAAAAA2"), "x"]), [REGISTRY]);
});

test("counts match only items linked from that registry", () => {
  const items = [
    { id: "same", external_url: link("B000000001", "IAAAAAA1") },
    { id: "added-again", external_url: link("B000000002", "IOLDOLD2") },
    { id: "gone", external_url: link("B000000003", "IAAAAAA3") },
    { id: "other-registry", external_url: link("B000000001", "IAAAAAA1", "ZZZZZZZZ99999") },
    { id: "plain", external_url: "https://www.amazon.com/dp/B000000001" },
  ];
  const purchases = [
    { itemId: "IAAAAAA1", productId: "B000000001", bought: 1 },
    { itemId: "INEWNEW2", productId: "B000000002", bought: 0 },
  ];
  assert.deepEqual(matchStorePurchases(items, REGISTRY, purchases), [
    { itemId: "same", bought: 1 },
    { itemId: "added-again", bought: 0 },
  ]);
});

test("refuses counts it can't use", () => {
  const good = { itemId: "IAAAAAA1", productId: "B000000001", bought: 2 };
  assert.deepEqual(parseStorePurchase(good), good);
  assert.equal(parseStorePurchase({ ...good, bought: 500 })?.bought, 99);
  for (const bad of [{ bought: -1 }, { bought: 1.5 }, { bought: "1" }, { itemId: "../x" }, { productId: "" }]) {
    assert.equal(parseStorePurchase({ ...good, ...bad }), null);
  }
});

test("reads a registry again after an hour, and a new one only on a baby list", () => {
  const now = Date.parse("2026-12-27T12:00:00Z");
  const read = (at: string) => new Map([[REGISTRY, at]]);
  assert.deepEqual(storeReadsDue([REGISTRY], read("2026-12-27T11:30:00Z"), true, now), []);
  assert.deepEqual(storeReadsDue([REGISTRY], read("2026-12-27T10:59:00Z"), false, now), [REGISTRY]);
  assert.deepEqual(storeReadsDue([REGISTRY], new Map(), true, now), [REGISTRY]);
  assert.deepEqual(storeReadsDue([REGISTRY], new Map(), false, now), []);
});

const item = { id: "a", quantity_needed: 3, quantity_fulfilled: 1, is_parent_purchased: false };
const bought = (count: number) => ({ store: "Amazon", count });

test("a gift counted by both Regibee and the store counts once", () => {
  assert.equal(takenQuantity({ ...item, store_bought: bought(1) }), 1);
  assert.equal(takenQuantity({ ...item, store_bought: bought(2) }), 2);
  // Never more than the owner wants, and never fewer than Regibee's own gifts.
  assert.equal(takenQuantity({ ...item, store_bought: bought(9) }), 3);
  assert.equal(takenQuantity({ ...item, quantity_fulfilled: 4, store_bought: bought(1) }), 4);
  assert.equal(withStoreBought(item, bought(2)).quantity_fulfilled, 2);
  assert.equal(withStoreBought(item, undefined), item);
  // An item the owner bought takes covers instead.
  assert.equal(withStoreBought({ ...item, is_parent_purchased: true }, bought(3)).quantity_fulfilled, 1);
});

test("the owner's tag says it was bought at the store when nobody gave it on Regibee", () => {
  const one = { ...item, quantity_needed: 1, quantity_fulfilled: 0, store_bought: bought(1) };
  assert.deepEqual(ownerItemStatus(one), { tag: { kind: "gifted", label: "Bought on Amazon" }, quantity: null });
  assert.equal(itemProgress(one), "gifted");
  assert.deepEqual(ownerItemStatus({ ...item, quantity_fulfilled: 0, store_bought: bought(1) }), {
    tag: { kind: "gifted", label: "1 bought on Amazon" },
    quantity: "2 of 3 available",
  });
  assert.equal(
    ownerItemStatus({ ...one, quantity_fulfilled: 1 }, [{ status: "purchased", buyer_name: "Ann", quantity: 1 } as never]).tag?.label,
    "Gifted by Ann",
  );
});

test("an owner who hides gifts never sees the store's count", () => {
  const hidden = { ...item, quantity_needed: 1, quantity_fulfilled: 0, store_bought: bought(1) };
  assert.equal(itemAsRevealed(hidden, []).store_bought, null);
  assert.equal(cardGiftCounts([hidden], { hiddenItemIds: new Set(["a"]) }).progress.gifted, 0);
  assert.equal(cardGiftCounts([hidden], { reveals: { ownerId: "o", throughByItem: new Map(), eventReveals: new Map() } }).progress.gifted, 0);
  assert.equal(cardGiftCounts([hidden]).progress.gifted, 1);

  const preview = { id: "a", title: "A", image_url: null, price: null, quantity_needed: 1, quantity_fulfilled: 0, is_essential: false, is_parent_purchased: false };
  const counts = new Map([["a", bought(1)]]);
  assert.equal(listPreview([preview], 3, undefined, new Set(["a"]), undefined, counts).itemsLeft, 1);
  assert.equal(listPreview([preview], 3, undefined, undefined, undefined, counts).itemsLeft, 0);
});
