// Run with: node --test src/lib/gifts.test.ts
// Node runs TypeScript directly since version 23.6.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_GIFT_HOLD_HOURS,
  GIFT_HOLD_CHOICES,
  MAX_GIFT_HOLD_HOURS,
  giftHoldHours,
  holdLength,
  reminderDue,
  canEditGift,
  canRemoveGift,
  checkGiftEdit,
  checkRecordedGift,
  giftDay,
  giftDayToIso,
  giftEditChanges,
  mostForGift,
  removeGiftText,
  fundAsUnpledged,
  giftActivityTag,
  fellowGuestLabels,
  leftToMarkGifted,
  fundsPosition,
  guestItemStatus,
  takenItemText,
  hidesReservations,
  itemAsRevealed,
  itemProgress,
  listProgress,
  listProgressParts,
  ownerItemStatus,
  readReservationPrivacy,
  reservationsHiddenFrom,
  heldFromManagers,
  giftStatusHiddenFrom,
  settingsWithEventHold,
  settingsAfterEventHold,
  showsEverythingAfterHold,
  settingsWithOverride,
  settingsWaitingToRelease,
  takenByOthers,
  takenLast,
  isOwnWishlist,
  settingsForNewList,
  eventCanHide,
  offersHidingGifts,
  hiddenByRegibee,
  reservationsHiddenText,
  giftVisibility,
  hidesGiftStatus,
  eventHoldText,
  showsMore,
  showMoreWarning,
} from "./gifts.ts";

const OWNER = "owner-id";
const MANAGER = "manager-id";

test("reservations show by default", () => {
  assert.equal(hidesReservations({}), false);
  assert.equal(hidesReservations(null), false);
  assert.equal(reservationsHiddenFrom({ owner_id: OWNER, settings: {} }, OWNER), false);
});

test("hiding applies to the owner only, with no event holding the list", () => {
  const registry = { owner_id: OWNER, settings: { hide_reservations: true } };
  assert.equal(reservationsHiddenFrom(registry, OWNER), true);
  assert.equal(reservationsHiddenFrom(registry, MANAGER), false);
  assert.equal(reservationsHiddenFrom(registry, null), false);
  assert.equal(reservationsHiddenFrom(registry, undefined), false);
});

test("an event's hold hides gifts from co-managers too", () => {
  const held = {
    owner_id: OWNER,
    settings: { gift_visibility: "hidden", hide_reservations: true, event_hold: { before: "full", since: "2026-12-01T00:00:00Z" } },
  };
  assert.equal(heldFromManagers(held.settings), true);
  assert.equal(reservationsHiddenFrom(held, MANAGER, true), true);
  assert.equal(giftStatusHiddenFrom(held, MANAGER, true), true);
  // Only when the caller knows they manage it: a guest still sees what's taken.
  assert.equal(giftStatusHiddenFrom(held, MANAGER), false);

  // Hidden by the owner's own choice, with no event holding it.
  const chosen = { owner_id: OWNER, settings: { gift_visibility: "hidden", hide_reservations: true } };
  assert.equal(reservationsHiddenFrom(chosen, MANAGER, true), false);

  // The owner chose to see gifts during the hold.
  const overridden = {
    owner_id: OWNER,
    settings: {
      gift_visibility: "full",
      hide_reservations: false,
      event_hold: { before: "hidden", since: "2026-12-01T00:00:00Z", overridden_at: "2026-12-02T00:00:00Z" },
    },
  };
  assert.equal(heldFromManagers(overridden.settings), false);
  assert.equal(reservationsHiddenFrom(overridden, MANAGER, true), false);
});

test("a list kept for a child always shows reservations", () => {
  const registry = { owner_id: OWNER, settings: { hide_reservations: true, for_child: true } };
  assert.equal(hidesReservations(registry.settings), false);
  assert.equal(reservationsHiddenFrom(registry, OWNER), false);
});

test("reads only the values it knows", () => {
  assert.deepEqual(readReservationPrivacy({ hide_reservations: "yes", hide_reservations_source: "guest", for_child: 1 }), {
    hide_reservations: undefined,
    hide_reservations_source: undefined,
    for_child: false,
  });
  assert.deepEqual(readReservationPrivacy({ hide_reservations: false, hide_reservations_source: "owner" }), {
    hide_reservations: false,
    hide_reservations_source: "owner",
    for_child: false,
  });
});

test("an item shows nothing reserved, unless the owner bought it", () => {
  assert.equal(itemAsRevealed({ quantity_fulfilled: 2, quantity_needed: 3, is_parent_purchased: false }, []).quantity_fulfilled, 0);
  assert.equal(itemAsRevealed({ quantity_fulfilled: 3, quantity_needed: 3, is_parent_purchased: true }, []).quantity_fulfilled, 3);
  assert.equal(fundAsUnpledged({ current_amount: 75, title: "Trip" }).current_amount, 0);
});

const NOW = new Date("2026-12-10T08:00:00Z");
const wishlist = (settings: Record<string, unknown> | null) => ({ registry_type: "personal", event_type: null, settings });

test("three levels, read from older settings too", () => {
  assert.equal(giftVisibility({}), "full");
  assert.equal(giftVisibility({ hide_reservations: true }), "hidden");
  assert.equal(giftVisibility({ gift_visibility: "gifted", hide_reservations: true }), "gifted");
  assert.equal(giftVisibility({ gift_visibility: "hidden", for_child: true }), "full");
  // "gifted" hides who gave what, but not what's taken.
  assert.equal(hidesReservations({ gift_visibility: "gifted" }), true);
  assert.equal(hidesGiftStatus({ gift_visibility: "gifted" }), false);
});

test("an event holds a list at hidden, whatever the owner chose, and remembers it", () => {
  const held = settingsWithEventHold(wishlist({ gift_visibility: "full", zip_code: "94110" }), ["e1"], NOW)!;
  assert.equal(held.gift_visibility, "hidden");
  assert.equal(held.hide_reservations, true);
  assert.equal(held.zip_code, "94110");
  assert.deepEqual(held.event_hold, { before: "full", since: NOW.toISOString(), events: ["e1"] });
  assert.equal(hiddenByRegibee(held), "event");
  // Holding it again for the same event changes nothing.
  assert.equal(settingsWithEventHold(wishlist(held), ["e1"], NOW), null);
});

test("the hold ends with the owner's earlier choice", () => {
  const held = settingsWithEventHold(wishlist({ gift_visibility: "gifted" }), ["e1"], NOW)!;
  const after = settingsAfterEventHold(held, NOW);
  assert.equal(after.gift_visibility, "gifted");
  assert.equal("event_hold" in after, false);
  const fromHidden = settingsAfterEventHold(settingsWithEventHold(wishlist({ gift_visibility: "hidden" }), ["e1"], NOW)!, NOW);
  assert.equal(fromHidden.gift_visibility, "hidden");
});

test("the owner can choose to see gifts during an event, until a new event holds it", () => {
  const held = settingsWithEventHold(wishlist({ gift_visibility: "full" }), ["e1"], NOW)!;
  const shown = settingsWithOverride(held, "gifted", NOW);
  assert.equal(shown.gift_visibility, "gifted");
  // The same event leaves the choice alone.
  assert.equal(settingsWithEventHold(wishlist(shown), ["e1"], NOW), null);
  // A new event hides it again, and still goes back to what it was before both.
  const again = settingsWithEventHold(wishlist(shown), ["e1", "e2"], NOW)!;
  assert.equal(again.gift_visibility, "hidden");
  assert.equal((again.event_hold as { before: string }).before, "full");
  // Their choice during the event stands when it ends.
  assert.equal(settingsAfterEventHold(shown, NOW).gift_visibility, "gifted");
});

test("only a hidden list that goes back to everything opens up when its hold ends", () => {
  const held = (before: string) => settingsWithEventHold(wishlist({ gift_visibility: before }), ["e1"], NOW)!;
  assert.equal(showsEverythingAfterHold(held("full")), true);
  assert.equal(showsEverythingAfterHold(held("gifted")), false);
  assert.equal(showsEverythingAfterHold(held("hidden")), false);
  // A choice made during the event stands, and the owner who picked
  // everything has already seen the gifts.
  assert.equal(showsEverythingAfterHold(settingsWithOverride(held("full"), "full", NOW)), false);
  assert.equal(showsEverythingAfterHold(settingsWithOverride(held("full"), "gifted", NOW)), false);
  // No hold, so nothing ends.
  assert.equal(showsEverythingAfterHold({ gift_visibility: "hidden" }), false);
});

test("a list off every event waits, and an event coming back stops the wait", () => {
  const held = settingsWithEventHold(wishlist({}), ["e1"], NOW)!;
  const waiting = settingsWaitingToRelease(held, NOW)!;
  assert.equal((waiting.event_hold as { idle_since: string }).idle_since, NOW.toISOString());
  assert.equal(settingsWaitingToRelease(waiting, NOW), null);
  const back = settingsWithEventHold(wishlist(waiting), ["e1"], NOW)!;
  assert.equal("idle_since" in (back.event_hold as object), false);
});

const REGISTRIES = [
  { registry_type: "baby", event_type: null },
  { registry_type: "personal", event_type: "wedding" },
  { registry_type: "personal", event_type: "housewarming" },
];

test("no event holds a registry or a list kept for a child", () => {
  for (const kind of REGISTRIES) {
    assert.equal(settingsWithEventHold({ ...kind, settings: {} }, ["e1"], NOW), null);
    // An owner who chose to be surprised keeps that choice.
    assert.equal(settingsWithEventHold({ ...kind, settings: { gift_visibility: "hidden" } }, ["e1"], NOW), null);
  }
  assert.equal(settingsWithEventHold(wishlist({ for_child: true }), ["e1"], NOW), null);
  assert.equal(settingsWithEventHold(wishlist({}), [], NOW), null);
});

test("an event can hide a wishlist, and a registry only while an older hold runs", () => {
  for (const event_type of [null, "other", "christmas", "birthday", "graduation"]) {
    assert.equal(eventCanHide({ registry_type: "personal", event_type, settings: null }), true, String(event_type));
  }
  const held = settingsWithEventHold(wishlist({}), ["e1"], NOW)!;
  for (const kind of REGISTRIES) {
    assert.equal(eventCanHide({ ...kind, settings: null }), false);
    assert.equal(eventCanHide({ ...kind, settings: held }), true);
  }
});

test("the event form offers hiding gifts only when it can do something", () => {
  const registry = { eventCanHide: false };
  const wish = { eventCanHide: true };
  const offers = (eventType: string, lists: { eventCanHide?: boolean }[], exchange = false) =>
    offersHidingGifts({ eventType, lists, exchange });
  assert.equal(offers("baby_shower", [registry]), false);
  assert.equal(offers("baby_shower", [registry, wish]), true);
  // Guests giving each other gifts add their own wishlists.
  assert.equal(offers("baby_shower", [registry], true), true);
  // With no list yet, it goes by the list the occasion usually has.
  for (const id of ["baby_shower", "wedding", "housewarming"]) assert.equal(offers(id, []), false, id);
  for (const id of ["birthday", "christmas", "potluck", "other"]) assert.equal(offers(id, []), true, id);
  // An older server doesn't say what kind of list it is.
  assert.equal(offers("baby_shower", [{}]), true);
});

test("a wishlist for any occasion is your own, unless it's a registry or kept for a child", () => {
  for (const event_type of [null, "other", "christmas", "birthday"]) {
    assert.equal(isOwnWishlist({ registry_type: "personal", event_type, settings: null }), true, String(event_type));
  }
  assert.equal(isOwnWishlist({ registry_type: "personal", event_type: "wedding", settings: null }), false);
  assert.equal(isOwnWishlist({ registry_type: "personal", event_type: null, settings: { for_child: true } }), false);
  assert.equal(isOwnWishlist({ registry_type: "baby", event_type: null, settings: null }), false);
});

test("a new wishlist starts hidden, and a registry starts showing everything", () => {
  const settings = settingsForNewList("personal", "other", { tax_enabled: true }, NOW);
  assert.equal(settings.gift_visibility, "hidden");
  assert.equal(settings.hide_reservations, true);
  assert.equal(settings.hide_reservations_source, "default");
  assert.equal(settings.hidden_since, NOW.toISOString());
  assert.equal(settings.tax_enabled, true);
  // A registry, a list kept for a child, and a choice already made stay as they are.
  for (const kind of REGISTRIES) {
    assert.deepEqual(settingsForNewList(kind.registry_type, kind.event_type, { zip_code: "94110" }, NOW), { zip_code: "94110" });
  }
  assert.deepEqual(settingsForNewList("personal", null, { for_child: true }, NOW), { for_child: true });
  assert.deepEqual(settingsForNewList("personal", null, { hide_reservations: false }, NOW), { hide_reservations: false });
});

test("seeing more asks first, with words for what it shows", () => {
  assert.equal(showsMore("hidden", "gifted"), true);
  assert.equal(showsMore("hidden", "full"), true);
  assert.equal(showsMore("gifted", "full"), true);
  assert.equal(showsMore("gifted", "hidden"), false);
  assert.equal(showsMore("full", "gifted"), false);
  assert.equal(showMoreWarning("hidden", "gifted").title, "See gifts already reserved?");
  assert.match(showMoreWarning("hidden", "gifted").body[0], /not who gave it/);
  assert.match(showMoreWarning("hidden", "full").body[0], /who gave each one/);
  assert.equal(showMoreWarning("hidden", "full").confirm, "Show everything");
  assert.equal(showMoreWarning("gifted", "full").title, "See who gave what?");
});

test("the owner's settings say which events hold the list and until when", () => {
  const christmas = { title: "Christmas", event_date: "2026-12-24", hosts: ["Linda"] };
  const birthday = { title: "Jordan's Birthday", event_date: "2027-03-14", hosts: [] };
  const was = eventHoldText([christmas], "full");
  assert.equal(was.line, "Hidden through Dec 24 because you're in Christmas, hosted by Linda. Then it goes back to Everything.");
  assert.match(was.warning.body.join(" "), /We'll email Linda/);
  assert.equal(eventHoldText([christmas], "hidden").line, "Stays hidden. Gifts for Christmas show after Dec 24.");
  // Several events: through the last one, and gifts for each wait for it.
  assert.match(eventHoldText([birthday, christmas], "gifted").line, /^Hidden through Mar 14 because you're in Christmas and Jordan's Birthday\./);
  assert.match(eventHoldText([birthday, christmas], "hidden").line, /invitation show after that event\. Everything else shows after Mar 14\./);
  // An event with no date yet holds the list until the day after it.
  const santa = { title: "Secret Santa", event_date: null, hosts: ["Hal"] };
  assert.equal(
    eventHoldText([santa], "full").line,
    "Hidden until the day after it because you're in Secret Santa, hosted by Hal. Then it goes back to Everything.",
  );
  assert.equal(eventHoldText([santa], "hidden").line, "Stays hidden. Gifts for Secret Santa show the day after it.");
  // An owner who hosts alone isn't told anyone gets an email.
  assert.doesNotMatch(eventHoldText([birthday], "full").warning.body.join(" "), /email/);
});

test("the owner's notice says when an event is hiding gifts", () => {
  assert.equal(hiddenByRegibee({ hide_reservations: true, hide_reservations_source: "exchange" }), "exchange");
  assert.equal(hiddenByRegibee({ hide_reservations: true, hide_reservations_source: "default" }), null);
  assert.match(reservationsHiddenText({ turnedOnByEvent: true }).why, /Your event hides gifts/);
  assert.equal(reservationsHiddenText({ level: "gifted" }).title, "Who gave what is hidden from you");
  // The guest view names no givers, so only the title says some are revealed.
  const guestView = reservationsHiddenText({ level: "hidden", someRevealed: true });
  assert.equal(guestView.title, "New reservations are hidden from you");
  assert.equal(guestView.revealed, null);
});

test("an item with nothing left to give says who has it, without a guest's name", () => {
  assert.equal(takenItemText("gifted", "Remi & Max"), "Someone already gave this one.");
  assert.equal(takenItemText("reserved", "Remi & Max"), "A guest reserved this one.");
  assert.equal(takenItemText("parent-purchased", "Remi & Max"), "Remi & Max already bought this one.");
});

// ── guestItemStatus ─────────────────────────────────────────────────────

const open = { quantity_needed: 2, quantity_fulfilled: 0, is_essential: false, is_parent_purchased: false };

test("an open item says how many are available and offers its buttons", () => {
  const s = guestItemStatus(open, { groupGiftsOn: true });
  assert.equal(s.quantity, "2 of 2 available");
  assert.equal(s.tag, null);
  assert.equal(s.showsActions, true);
  assert.equal(s.canStartGroupGift, true);
  assert.equal(s.looksDone, false);
});

test("a most wanted item is tagged until it's taken", () => {
  assert.deepEqual(guestItemStatus({ ...open, is_essential: true }).tag, { kind: "most-wanted", label: "Most wanted" });
  assert.deepEqual(guestItemStatus({ ...open, is_essential: true, quantity_fulfilled: 2 }).tag, { kind: "gifted", label: "Gifted" });
});

test("a taken item reads as reserved while another guest only holds it", () => {
  const taken = { ...open, quantity_fulfilled: 2 };
  assert.deepEqual(guestItemStatus(taken, { reservedQty: 1 }).tag, { kind: "reserved", label: "Reserved by a guest" });
  const s = guestItemStatus(taken);
  assert.equal(s.showsActions, false);
  assert.equal(s.looksDone, true);
});

test("a card names the event's guests who have an item, without calling a gift reserved", () => {
  const one = { ...open, quantity_needed: 1, quantity_fulfilled: 1 };
  const label = (item: typeof open, opts: Parameters<typeof guestItemStatus>[1], guests: Parameters<typeof fellowGuestLabels>[2]) =>
    fellowGuestLabels(item, guestItemStatus(item, opts), guests);

  // Every one is taken: the tag says who, and nothing else does.
  assert.deepEqual(label(one, {}, { names: ["Ann"], reserved: [] }), { tagLabel: "Gifted by Ann", line: null });
  assert.deepEqual(label(one, { reservedQty: 1 }, { names: ["Ann"], reserved: ["Ann"] }), { tagLabel: "Reserved by Ann", line: null });
  // One bought and one held: a line says both.
  const two = { ...open, quantity_needed: 2, quantity_fulfilled: 2 };
  assert.deepEqual(label(two, { reservedQty: 1 }, { names: ["Ann", "Bo"], reserved: ["Bo"] }), { tagLabel: null, line: "Gifted by Ann · Reserved by Bo" });
  assert.deepEqual(label(two, { reservedQty: 1 }, { names: ["Ann"], reserved: [] }), { tagLabel: null, line: "Gifted by Ann · Reserved by a guest" });
  // Some are left, or the guest has one too: the tag stays about the item or them.
  const some = { ...open, quantity_needed: 3, quantity_fulfilled: 1, is_essential: true };
  assert.deepEqual(label(some, {}, { names: ["Ann"], reserved: [] }), { tagLabel: "Most wanted", line: "Gifted by Ann" });
  const gift = { purchaseId: "p", status: "reserved" as const, reservedUntil: null, quantity: 1 };
  assert.deepEqual(label(some, { gift }, { names: ["Ann"], reserved: ["Ann"], own: true }), { tagLabel: "Reserved for you", line: "Also reserved by Ann" });
  // Guests cover an item the owners bought.
  assert.deepEqual(label({ ...one, is_parent_purchased: true }, { coveredQty: 1 }, { names: ["Ann"], reserved: [] }), { tagLabel: "Already bought", line: "Covered by Ann" });
  // Nobody to name.
  assert.deepEqual(label(one, {}, {}), { tagLabel: "Gifted", line: null });
});

test("the guest's own reservation and gift", () => {
  const reserved = guestItemStatus(open, {
    gift: { purchaseId: "p", status: "reserved", reservedUntil: null, quantity: 1 },
    groupGiftsOn: true,
  });
  assert.deepEqual(reserved.tag, { kind: "reserved", label: "Reserved for you" });
  assert.equal(reserved.myReservation, true);
  assert.equal(reserved.canStartGroupGift, false);

  const given = guestItemStatus({ ...open, quantity_fulfilled: 2 }, {
    gift: { purchaseId: "p", status: "purchased", reservedUntil: null, quantity: 2 },
  });
  assert.deepEqual(given.tag, { kind: "purchased-by-you", label: "You gifted this" });
  assert.equal(given.itemPurchased, true);
  // Still shows "View your gift", though nothing is left.
  assert.equal(given.showsActions, true);
});

test("an item the owners bought counts what guests covered", () => {
  const bought = { ...open, is_parent_purchased: true };
  const s = guestItemStatus(bought, { coveredQty: 1, selfPurchasedLabel: "Already bought", groupGiftsOn: true });
  assert.equal(s.quantity, "1 of 2 available to gift");
  assert.deepEqual(s.tag, { kind: "parent-purchased", label: "Already bought" });
  assert.equal(s.canStartGroupGift, false);
  assert.equal(guestItemStatus(bought, { coveredQty: 2 }).looksDone, true);
  // A cover saved before the cookie held purchase ids.
  assert.equal(guestItemStatus(bought, { cookieValue: "cover" }).itemPurchased, true);
});

test("an item the owners won't let guests cover is done for guests", () => {
  const bought = { ...open, is_parent_purchased: true, guests_can_cover: false };
  const s = guestItemStatus(bought, { selfPurchasedLabel: "Already bought" });
  assert.equal(s.availableToGift, 0);
  assert.equal(s.quantity, "0 of 2 available");
  assert.deepEqual(s.tag, { kind: "parent-purchased", label: "Already bought" });
  assert.equal(s.showsActions, false);
  assert.equal(s.looksDone, true);
  // A guest who covered it before still sees their gift.
  const mine = guestItemStatus(bought, { gift: { purchaseId: "p", status: "purchased", reservedUntil: null, quantity: 1 } });
  assert.equal(mine.showsActions, true);
});

test("an item the owners marked as gifted reads as gifted to guests", () => {
  const s = guestItemStatus({ ...open, is_parent_purchased: true, marked_gifted: true });
  assert.deepEqual(s.tag, { kind: "gifted", label: "Gifted" });
  assert.equal(s.availableToGift, 0);
  assert.equal(s.showsActions, false);
});

test("the guest's group gift replaces the reserve buttons", () => {
  const s = guestItemStatus({ ...open, quantity_fulfilled: 2 }, { groupGift: { token: "t", organizer: true }, groupGiftsOn: true });
  assert.deepEqual(s.tag, { kind: "reserved", label: "Your group gift" });
  assert.equal(s.showsActions, true);
  assert.equal(s.looksDone, false);
});

test("gift funds stay at the top unless the list moved them to the bottom", () => {
  assert.equal(fundsPosition(null), "top");
  assert.equal(fundsPosition({}), "top");
  assert.equal(fundsPosition({ funds_position: "bottom" }), "bottom");
  assert.equal(fundsPosition({ funds_position: "middle" }), "top");
});

// ── Progress and the owner's item status ────────────────────────────────

const item = { quantity_needed: 2, quantity_fulfilled: 0 };
const cover = (quantity: number, buyer_name = "Ana") => ({ status: "purchased", quantity, buyer_name });

test("an item the owner bought isn't gifted until guests cover all of it", () => {
  const bought = { ...item, quantity_fulfilled: 2, is_parent_purchased: true };
  assert.equal(itemProgress(bought, 0), "bought-by-you");
  assert.equal(itemProgress(bought, 1), "bought-by-you");
  assert.equal(itemProgress(bought, 2), "covered");
  assert.equal(itemProgress({ ...bought, marked_gifted: true }, 0), "covered");
  assert.equal(itemProgress({ ...item, quantity_fulfilled: 2 }), "gifted");
  assert.equal(itemProgress({ ...item, quantity_fulfilled: 1 }), "to-buy");
});

test("a list counts covered items as gifted, and bought ones apart", () => {
  const items = [
    { id: "a", ...item },
    { id: "b", ...item, quantity_fulfilled: 2 },
    { id: "c", ...item, quantity_fulfilled: 2, is_parent_purchased: true },
    { id: "d", ...item, quantity_fulfilled: 2, is_parent_purchased: true },
    { id: "e", ...item, quantity_fulfilled: 2, is_parent_purchased: true, marked_gifted: true },
  ];
  const covers: Record<string, number> = { c: 1, d: 2 };
  assert.deepEqual(listProgress(items, (i) => covers[i.id] ?? 0), {
    total: 5,
    toBuy: 1,
    boughtByYou: 1,
    gifted: 3,
    covered: 2,
  });
});

test("the owner sees what they chose for an item they bought", () => {
  const bought = { ...item, quantity_fulfilled: 2, is_parent_purchased: true };
  assert.deepEqual(ownerItemStatus(bought, [cover(1)]), {
    tag: { kind: "purchased-by-you", label: "Purchased by you" },
    quantity: "1 of 2 available to gift",
  });
  assert.equal(ownerItemStatus({ ...bought, guests_can_cover: false }).quantity, "Guests can't cover it");
  assert.deepEqual(ownerItemStatus({ ...bought, marked_gifted: true }).tag, { kind: "gifted", label: "Marked as gifted" });
  assert.deepEqual(ownerItemStatus(bought, [cover(1), cover(1, "Bo")]).tag, {
    kind: "gifted",
    label: "Covered by Ana + 1 other",
  });
});

test("a baby registry's managers see its own words for what they bought", () => {
  const bought = { ...item, quantity_fulfilled: 2, is_parent_purchased: true };
  assert.deepEqual(ownerItemStatus(bought, [], "Bought early").tag, { kind: "purchased-by-you", label: "Bought early" });
  const progress = { total: 3, toBuy: 1, boughtByYou: 2, gifted: 0, covered: 0 };
  assert.deepEqual(
    listProgressParts(progress, "bought early").map((p) => p.label),
    ["2 bought early", "1 to buy"],
  );
  assert.deepEqual(
    listProgressParts(progress).map((p) => p.label),
    ["2 bought by you", "1 to buy"],
  );
});

// ── "0 of 1" ────────────────────────────────────────────────────────────

test("a single item that's taken shows no count, on either view", () => {
  const one = { quantity_needed: 1, quantity_fulfilled: 1, is_essential: false, is_parent_purchased: false };
  assert.equal(guestItemStatus(one).quantity, null);
  assert.deepEqual(guestItemStatus(one).tag, { kind: "gifted", label: "Gifted" });
  assert.equal(ownerItemStatus(one, [cover(1)]).quantity, null);
  assert.equal(guestItemStatus({ ...one, quantity_fulfilled: 0 }).quantity, "1 of 1 available");
  assert.equal(ownerItemStatus({ ...one, quantity_fulfilled: 0 }).quantity, "1 of 1 available");

  // One the owners bought: covered, or not open to covers.
  const bought = { ...one, is_parent_purchased: true };
  assert.equal(guestItemStatus(bought, { coveredQty: 1 }).quantity, null);
  assert.equal(guestItemStatus({ ...bought, guests_can_cover: false }).quantity, null);
  assert.equal(ownerItemStatus(bought, [cover(1)]).quantity, null);
  assert.equal(ownerItemStatus({ ...bought, marked_gifted: true }).quantity, null);
  assert.equal(guestItemStatus(bought).quantity, "1 of 1 available to gift");
});

test("an item that asks for more keeps its count at zero", () => {
  const two = { quantity_needed: 2, quantity_fulfilled: 2, is_essential: false, is_parent_purchased: false };
  assert.equal(guestItemStatus(two).quantity, "0 of 2 available");
  assert.equal(ownerItemStatus(two, [cover(2)]).quantity, "0 of 2 available");
});

test("an item that's partly given names who gave it", () => {
  const two = { quantity_needed: 2, quantity_fulfilled: 1, is_essential: false, is_parent_purchased: false };
  const ann = { status: "purchased", reserved_until: null, buyer_name: "Ann", quantity: 1 };
  assert.deepEqual(ownerItemStatus(two, [ann]), { tag: { kind: "gifted", label: "Gifted by Ann" }, quantity: "1 of 2 available" });
  const ben = { status: "reserved", reserved_until: new Date(Date.now() + 3_600_000).toISOString(), buyer_name: "Ben", quantity: 1 };
  assert.deepEqual(ownerItemStatus(two, [ben]).tag, { kind: "reserved", label: "Reserved by Ben" });
  // Nobody yet, or only a cancelled gift: no tag.
  assert.equal(ownerItemStatus({ ...two, quantity_fulfilled: 0 }).tag, null);
  assert.equal(ownerItemStatus({ ...two, quantity_fulfilled: 0 }, [{ ...ann, status: "cancelled" }]).tag, null);
});

// ── A gift a manager records themselves ─────────────────────────────────

test("any item with some left to give can be marked as gifted", () => {
  const item = { quantity_needed: 3, quantity_fulfilled: 1, is_parent_purchased: false };
  assert.equal(leftToMarkGifted(item), 2);
  assert.equal(leftToMarkGifted({ ...item, quantity_fulfilled: 3 }), 0);
});

test("an item the owner bought can be marked as gifted until it's covered", () => {
  const bought = { quantity_needed: 2, quantity_fulfilled: 2, is_parent_purchased: true };
  assert.equal(leftToMarkGifted(bought), 2);
  assert.equal(leftToMarkGifted(bought, [{ status: "reserved", quantity: 1 }, { status: "cancelled", quantity: 1 }]), 1);
  assert.equal(leftToMarkGifted(bought, [{ status: "purchased", quantity: 2 }]), 0);
  // An older "Mark as gifted" with no giver already counts it as gifted.
  assert.equal(leftToMarkGifted({ ...bought, marked_gifted: true }), 0);
});

test("a recorded gift needs who gave it, and takes at most what's left", () => {
  assert.deepEqual(checkRecordedGift({ name: "  " }, 1), { error: "Add who gave it." });
  assert.deepEqual(checkRecordedGift({ name: "June", email: "not an email" }, 1), { error: "Check the email address." });
  assert.deepEqual(checkRecordedGift({ name: "June", quantity: 3 }, 2), { error: "Only 2 left to give." });
  assert.deepEqual(checkRecordedGift({ name: "June", quantity: 0 }, 2), { error: "Choose how many." });
  assert.deepEqual(checkRecordedGift({ name: "June" }, 0), { error: "Nothing is left to mark as gifted." });
  assert.deepEqual(checkRecordedGift({ name: " June ", email: " june@example.com ", note: " At the shower ", quantity: 2 }, 2), {
    gift: { name: "June", email: "june@example.com", quantity: 2, note: "At the shower" },
  });
  assert.deepEqual(checkRecordedGift({ name: "June", email: "", note: "" }, 1), {
    gift: { name: "June", email: null, quantity: 1, note: null },
  });
});

test("a recorded gift reads as marked as gifted, and its giver shows on the item", () => {
  const recorded = { status: "purchased", reserved_until: null, recorded: true, buyer_name: "June", quantity: 1 };
  assert.deepEqual(giftActivityTag(recorded), { kind: "gifted", label: "Marked as gifted" });
  assert.deepEqual(giftActivityTag(recorded, true), { kind: "covered", label: "Marked as gifted" });
  assert.deepEqual(giftActivityTag({ ...recorded, status: "cancelled" }), { kind: "cancelled", label: "Cancelled" });

  const item = { quantity_needed: 1, quantity_fulfilled: 1, is_parent_purchased: false };
  assert.deepEqual(ownerItemStatus(item, [recorded]).tag, { kind: "gifted", label: "Gifted by June" });
  const bought = { quantity_needed: 1, quantity_fulfilled: 1, is_parent_purchased: true };
  assert.deepEqual(ownerItemStatus(bought, [recorded]).tag, { kind: "gifted", label: "Covered by June" });
});

// ── Fixing a gift's details ──────────────────────────────────────────────

const GIVEN = {
  status: "purchased",
  reserved_until: null,
  buyer_name: "Alex Kim",
  buyer_email: "alex@exmaple.com",
  quantity: 1,
  message: "Congrats!",
  created_at: "2026-11-20T18:00:00Z",
};
const RESERVED = { ...GIVEN, status: "reserved", reserved_until: "2026-12-12T18:00:00Z" };
const asSaved = { name: GIVEN.buyer_name, email: GIVEN.buyer_email, note: GIVEN.message };
const EDITING = { most: 2, now: new Date("2026-12-11T09:00:00Z") };

test("a manager can change any gift on an item but a secret giver's or a cancelled one", () => {
  assert.ok(canEditGift(GIVEN));
  assert.ok(canEditGift(RESERVED));
  assert.equal(canEditGift({ ...GIVEN, hide_giver: true }), false);
  assert.equal(canEditGift({ ...GIVEN, status: "cancelled" }), false);
  assert.equal(canEditGift({ ...GIVEN, cash_fund_id: "fund" }), false);
  // They don't know who a Secret Santa is, but can still take the gift off.
  assert.ok(canRemoveGift({ ...GIVEN, hide_giver: true }));
  assert.equal(canRemoveGift({ ...GIVEN, status: "cancelled" }), false);
  assert.equal(canRemoveGift({ ...GIVEN, cash_fund_id: "fund" }), false);
});

test("an edit is checked and cleaned up, and only what changed is listed", () => {
  const checked = checkGiftEdit(GIVEN, { ...asSaved, email: " alex@example.com ", quantity: 2 }, EDITING);
  assert.deepEqual(checked, {
    edit: { name: "Alex Kim", email: "alex@example.com", quantity: 2, note: "Congrats!", givenAt: null },
  });
  assert.ok("edit" in checked);
  assert.deepEqual(giftEditChanges(GIVEN, checked.edit), [
    { label: "Email", before: "alex@exmaple.com", after: "alex@example.com" },
    { label: "How many", before: "1", after: "2" },
  ]);
  const same = checkGiftEdit(GIVEN, asSaved, EDITING);
  assert.ok("edit" in same);
  assert.deepEqual(giftEditChanges(GIVEN, same.edit), []);
});

test("an edit that can't be saved says why", () => {
  assert.deepEqual(checkGiftEdit(GIVEN, { ...asSaved, name: " " }, EDITING), { error: "Add who gave it." });
  assert.deepEqual(checkGiftEdit(GIVEN, { ...asSaved, email: "alex" }, EDITING), { error: "Check the email address." });
  assert.deepEqual(checkGiftEdit(GIVEN, { ...asSaved, quantity: 3 }, EDITING), { error: "It can be 2 at most." });
  assert.deepEqual(checkGiftEdit(GIVEN, { ...asSaved, quantity: 0 }, EDITING), { error: "Choose how many." });
  assert.deepEqual(checkGiftEdit(GIVEN, { ...asSaved, givenAt: "" }, EDITING), { error: "Check the day." });
  assert.deepEqual(checkGiftEdit(GIVEN, { ...asSaved, givenAt: "2026-12-20T12:00:00Z" }, EDITING), {
    error: "Pick today or an earlier day.",
  });
  assert.deepEqual(checkGiftEdit(RESERVED, { ...asSaved, givenAt: "2026-12-01T12:00:00Z" }, EDITING), {
    error: "The day can't change until it's bought.",
  });
});

test("what a guest already saved can stay, even past the limits for new text", () => {
  const long = { ...GIVEN, message: "x".repeat(1500), quantity: 4 };
  const checked = checkGiftEdit(long, { ...asSaved, note: long.message, quantity: 4 }, EDITING);
  assert.ok("edit" in checked);
  const longer = checkGiftEdit(long, { ...asSaved, note: `${long.message}y` }, EDITING);
  assert.deepEqual(longer, { error: "That message is too long." });
});

test("a day becomes noon that day, and never a time that hasn't come", () => {
  const iso = giftDayToIso("2026-12-01");
  assert.ok(iso);
  assert.equal(giftDay(iso), "2026-12-01");
  assert.equal(giftDayToIso("2026-02-30"), null);
  assert.equal(giftDayToIso("soon"), null);
  const today = checkGiftEdit(GIVEN, { ...asSaved, givenAt: "2026-12-11T20:00:00Z" }, EDITING);
  assert.ok("edit" in today);
  assert.equal(today.edit.givenAt, "2026-12-11T09:00:00.000Z");
});

test("while gifts are hidden from the owner, a shown gift's count and day stay", () => {
  const hiding = { ...EDITING, detailsOnly: true };
  assert.ok("edit" in checkGiftEdit(GIVEN, { ...asSaved, name: "Alexa Kim" }, hiding));
  assert.ok("error" in checkGiftEdit(GIVEN, { ...asSaved, quantity: 2 }, hiding));
  assert.ok("error" in checkGiftEdit(GIVEN, { ...asSaved, givenAt: "2026-12-01T12:00:00Z" }, hiding));
});

test("one gift can grow by what's left", () => {
  assert.equal(mostForGift(GIVEN, 0), 1);
  assert.equal(mostForGift({ ...GIVEN, quantity: 2 }, 3), 5);
});

test("removing a given gift asks for a typed sentence, and says who hears about it", () => {
  const given = removeGiftText(GIVEN);
  assert.equal(given.title, "Remove Alex Kim's gift?");
  assert.ok(given.typed);
  assert.match(given.message, /Alex Kim isn't told\.$/);
  const reserved = removeGiftText(RESERVED);
  assert.equal(reserved.title, "Cancel Alex Kim's reservation?");
  assert.equal(reserved.typed, false);
  assert.match(reserved.message, /Alex Kim gets an email saying so\.$/);
  assert.match(removeGiftText({ ...RESERVED, buyer_email: null }).message, /isn't told\.$/);
  assert.match(removeGiftText({ ...GIVEN, recorded: true }).message, /Nobody is emailed\.$/);
  assert.equal(removeGiftText({ ...GIVEN, hide_giver: true }).title, "Remove Secret Santa's gift?");
});

// ── How long a reservation lasts ─────────────────────────────────────────

test("a list's hold is 24 hours until its managers pick another", () => {
  assert.equal(DEFAULT_GIFT_HOLD_HOURS, 24);
  assert.equal(giftHoldHours(null), 24);
  assert.equal(giftHoldHours({}), 24);
  assert.equal(giftHoldHours({ gift_hold_hours: 72 }), 72);
});

test("a hold that isn't one of the choices reads as the default", () => {
  assert.equal(giftHoldHours({ gift_hold_hours: 5 }), 24);
  assert.equal(giftHoldHours({ gift_hold_hours: "48" }), 24);
  assert.equal(giftHoldHours({ gift_hold_hours: -12 }), 24);
});

test("every choice fits in what the database accepts", () => {
  for (const hours of GIFT_HOLD_CHOICES) assert.ok(hours >= 1 && hours <= MAX_GIFT_HOLD_HOURS);
});

test("hold lengths read in hours up to a day, then days or weeks", () => {
  assert.deepEqual(
    GIFT_HOLD_CHOICES.map(holdLength),
    ["12 hours", "24 hours", "2 days", "3 days", "1 week"],
  );
  assert.equal(holdLength(1), "1 hour");
  assert.equal(holdLength(36), "36 hours");
  assert.equal(holdLength(336), "2 weeks");
});

const HOUR = 60 * 60 * 1000;
const T0 = Date.parse("2026-12-01T10:00:00Z");
function hold(hours: number, remindersSent = 0) {
  return {
    reservedAt: new Date(T0).toISOString(),
    reservedUntil: new Date(T0 + hours * HOUR).toISOString(),
    remindersSent,
  };
}
const at = (hoursIn: number) => new Date(T0 + hoursIn * HOUR);

test("a 24-hour hold reminds with 8 hours left", () => {
  assert.equal(reminderDue(hold(24), at(15)), null);
  assert.equal(reminderDue(hold(24), at(16)), 8);
  assert.equal(reminderDue(hold(24), at(16.5)), 8);
});

test("a 12-hour hold reminds with 4 hours left", () => {
  assert.equal(reminderDue(hold(12), at(7.5)), null);
  assert.equal(reminderDue(hold(12), at(8)), 4);
});

test("long holds remind a day before they end", () => {
  assert.equal(reminderDue(hold(168), at(143)), null);
  assert.equal(reminderDue(hold(168), at(144)), 24);
  // A group gift's year-long hold too.
  assert.equal(reminderDue(hold(365 * 24), at(365 * 24 - 24)), 24);
});

test("the reminder goes once, and never after the hold ends", () => {
  assert.equal(reminderDue(hold(24, 1), at(20)), null);
  assert.equal(reminderDue(hold(24), at(24)), null);
  assert.equal(reminderDue(hold(24), at(23.9)), 1);
});

test("items nobody can give any more go last, and the rest keep their order", () => {
  const item = (quantity_fulfilled: number, quantity_needed = 1) => ({
    quantity_needed,
    quantity_fulfilled,
    is_essential: false,
    is_parent_purchased: false,
  });
  const items = [
    { id: "given", ...item(1) },
    { id: "open", ...item(0) },
    { id: "mine", ...item(1) },
    { id: "partly", ...item(1, 2) },
  ];
  const status = (i: (typeof items)[number]) =>
    guestItemStatus(i, { gift: i.id === "mine" ? { purchaseId: "p", status: "purchased", reservedUntil: null, quantity: 1 } : null });
  assert.deepEqual(
    takenLast(items, (i) => takenByOthers(status(i))).map((i) => i.id),
    ["open", "mine", "partly", "given"],
  );
});
