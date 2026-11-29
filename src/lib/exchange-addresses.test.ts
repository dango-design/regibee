// Run with: node --test src/lib/exchange-addresses.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { addressAudience, addressFieldHint, seesGuestAddress } from "./exchange-addresses.ts";

test("an exchange with nothing saved shows addresses to every guest", () => {
  assert.equal(addressAudience(null), "guests");
  assert.equal(addressAudience({}), "guests");
  assert.equal(addressAudience({ address_audience: "nonsense" }), "guests");
  assert.equal(addressAudience({ address_audience: "givers" }), "givers");
});

test("every guest taking part sees every address", () => {
  assert.equal(seesGuestAddress({ audience: "guests", isYou: false, viewerInExchange: true, gaveToThem: false }), true);
});

test("only givers see an address when the host chose that", () => {
  assert.equal(seesGuestAddress({ audience: "givers", isYou: false, viewerInExchange: true, gaveToThem: false }), false);
  assert.equal(seesGuestAddress({ audience: "givers", isYou: false, viewerInExchange: true, gaveToThem: true }), true);
});

test("someone not taking part sees no one else's address", () => {
  for (const audience of ["guests", "givers"] as const) {
    assert.equal(seesGuestAddress({ audience, isYou: false, viewerInExchange: false, gaveToThem: true }), false);
  }
});

test("you always see your own", () => {
  assert.equal(seesGuestAddress({ audience: "givers", isYou: true, viewerInExchange: false, gaveToThem: false }), true);
});

test("the RSVP hint says who sees the address", () => {
  assert.match(addressFieldHint("guests"), /Everyone/);
  assert.match(addressFieldHint("givers"), /reserve a gift/);
});
