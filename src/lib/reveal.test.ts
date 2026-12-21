// Run with: node --test src/lib/reveal.test.ts
// Node runs TypeScript directly since version 23.6.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addDays, formatRevealDate, nextReveal, revealDateFor, revealMomentFor, revealedThroughAcrossLists, revealedThroughForItem } from "./reveal.ts";
import {
  cardGiftCounts,
  fundAsRevealed,
  giftStatusHiddenFrom,
  isGiftRevealed,
  itemAsRevealed,
  itemsHiddenOnCard,
  reservationsHiddenFrom,
  type CardReveals,
  type GiftVisibility,
} from "./gifts.ts";

const christmas = { title: "Christmas", event_date: "2026-12-25" };
const birthday = { title: "Birthday", event_date: "2027-03-02" };

test("gifts are revealed at 12:00 UTC the day after the event", () => {
  assert.equal(revealDateFor("2026-12-25"), "2026-12-26");
  assert.equal(revealDateFor("2026-12-31"), "2027-01-01");
  assert.equal(revealMomentFor("2026-12-25").toISOString(), "2026-12-26T12:00:00.000Z");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
});

test("the next reveal is the soonest event not yet revealed", () => {
  const before = new Date("2026-12-26T11:59:00Z");
  assert.deepEqual(nextReveal([birthday, christmas], before), { date: "2026-12-26", event: christmas });
  const after = new Date("2026-12-26T12:00:00Z");
  assert.deepEqual(nextReveal([birthday, christmas], after), { date: "2027-03-03", event: birthday });
  assert.equal(nextReveal([{ title: "No date", event_date: null }], before), null);
});

test("a gift is revealed when it was reserved before the reveal", () => {
  const through = "2026-12-26T12:00:00.000Z";
  assert.equal(isGiftRevealed("2026-12-20T09:00:00Z", through), true);
  assert.equal(isGiftRevealed("2026-12-26T12:00:00Z", through), false);
  assert.equal(isGiftRevealed("2026-12-20T09:00:00Z", null), false);
});

test("a gift reserved through an event's invitation shows after that event", () => {
  const now = new Date("2027-01-05T00:00:00Z");
  const christmasReveal = revealMomentFor(christmas.event_date).toISOString();
  const birthdayReveal = revealMomentFor(birthday.event_date).toISOString();
  // From the Christmas invitation: shows after Christmas, though the birthday is still coming.
  assert.equal(isGiftRevealed("2026-12-20T09:00:00Z", null, { eventRevealAt: christmasReveal }, now), true);
  // From the birthday's invitation in December: waits for the birthday.
  assert.equal(isGiftRevealed("2026-12-20T09:00:00Z", christmasReveal, { eventRevealAt: birthdayReveal }, now), false);
  assert.equal(isGiftRevealed("2026-12-20T09:00:00Z", null, { eventRevealAt: birthdayReveal }, new Date("2027-03-04T00:00:00Z")), true);
  // Reserved through an invitation after its event: as from the list's own link.
  assert.equal(isGiftRevealed("2026-12-27T09:00:00Z", null, { eventRevealAt: christmasReveal }, now), false);
});

test("a gift the owner recorded always shows", () => {
  assert.equal(isGiftRevealed("2027-01-02T09:00:00Z", null, { recorded: true }), true);
});

test("an owner's item and fund count only revealed gifts", () => {
  const item = { quantity_needed: 2, quantity_fulfilled: 2, is_parent_purchased: false };
  assert.equal(itemAsRevealed(item, [{ status: "purchased", quantity: 1 }]).quantity_fulfilled, 1);
  assert.equal(itemAsRevealed(item, [{ status: "cancelled", quantity: 1 }]).quantity_fulfilled, 0);
  assert.equal(itemAsRevealed({ ...item, is_parent_purchased: true }, []).quantity_fulfilled, 2);
  assert.equal(fundAsRevealed({ current_amount: 80 }, [{ status: "purchased", amount: "25" }]).current_amount, 25);
});

// ── What a list's card counts ──

const afterChristmas = new Date("2027-01-05T00:00:00Z");
const through = "2026-12-26T12:00:00.000Z";
const gift = (extra = {}) => ({ status: "purchased", created_at: "2026-12-20T09:00:00Z", quantity: 1, ...extra });
const cardItem = (id: string, purchases: ReturnType<typeof gift>[], extra = {}) => ({
  id,
  quantity_needed: 1,
  quantity_fulfilled: purchases.length,
  is_parent_purchased: false,
  purchases,
  ...extra,
});
const reveals = (extra: Partial<CardReveals> = {}): CardReveals => ({
  ownerId: "maya",
  throughByItem: new Map([["scarf", through], ["mittens", through]]),
  eventReveals: new Map(),
  ...extra,
});

test("a hidden list's card counts the gifts revealed and leaves out newer ones", () => {
  const items = [
    cardItem("scarf", [gift()]),
    cardItem("mittens", [gift({ created_at: "2026-12-28T09:00:00Z" })]),
  ];
  const { progress, revealedGifts } = cardGiftCounts(items, { reveals: reveals(), now: afterChristmas });
  assert.deepEqual([progress.gifted, progress.toBuy, progress.total], [1, 1, 2]);
  assert.equal(revealedGifts, 1);
});

test("a hidden list's card counts nothing before a reveal, or when the reveal can't be read", () => {
  const items = [cardItem("scarf", [gift()])];
  const notYet = reveals({ throughByItem: new Map([["scarf", null]]) });
  const unread = reveals({ throughByItem: new Map() });
  for (const r of [notYet, unread]) {
    const { progress, revealedGifts } = cardGiftCounts(items, { reveals: r, now: afterChristmas });
    assert.equal(progress.gifted, 0);
    assert.equal(revealedGifts, 0);
  }
});

test("an item on another hidden list waits while that list has an event coming", () => {
  const coming = { event_date: birthday.event_date, created_at: "2026-11-01T00:00:00Z" };
  assert.equal(revealedThroughForItem(through, [coming], afterChristmas), null);
  // Once the birthday is over, the gift shows.
  assert.equal(revealedThroughForItem(through, [coming], new Date("2027-03-04T00:00:00Z")), through);
  // This list hasn't revealed anything itself.
  assert.equal(revealedThroughForItem(null, [], afterChristmas), null);
});

test("another hidden list with no event coming holds nothing back", () => {
  // An all-year wishlist on no event, one whose event is over, and one whose event has no date.
  assert.equal(revealedThroughForItem(through, [], afterChristmas), through);
  assert.equal(revealedThroughForItem(through, [{ event_date: "2026-12-01", created_at: "2026-11-01T00:00:00Z" }], afterChristmas), through);
  assert.equal(revealedThroughForItem(through, [{ event_date: null, created_at: "2026-11-01T00:00:00Z" }], afterChristmas), through);
});

test("an event made after the reveal doesn't hide a gift the owner has seen", () => {
  const later = { event_date: birthday.event_date, created_at: "2027-01-02T00:00:00Z" };
  assert.equal(revealedThroughForItem(through, [later], afterChristmas), through);
});

test("an item on several hidden lists is revealed once one of them reveals it", () => {
  const coming = { event_date: birthday.event_date, created_at: "2026-11-01T00:00:00Z" };
  const christmasList = { revealedThrough: through, events: [{ event_date: christmas.event_date, created_at: "2026-11-01T00:00:00Z" }] };
  const across = (...lists: Parameters<typeof revealedThroughAcrossLists>[0]) => revealedThroughAcrossLists(lists, afterChristmas);
  assert.equal(across(christmasList), through);
  // An all-year list holds nothing back, and one on a coming event does.
  assert.equal(across({ revealedThrough: null, events: [] }, christmasList), through);
  assert.equal(across(christmasList, { revealedThrough: null, events: [coming] }), null);
  // The latest of two reveals counts, in either order.
  const earlier = { revealedThrough: "2026-12-10T12:00:00.000Z", events: [] };
  assert.equal(across(christmasList, earlier), through);
  assert.equal(across(earlier, christmasList), through);
  assert.equal(across(), null);
});

test("a gift from a coming event's invitation stays off the card", () => {
  const items = [cardItem("scarf", [gift({ event_guest_id: "guest" })])];
  const coming = reveals({ eventReveals: new Map([["guest", revealMomentFor(birthday.event_date).toISOString()]]) });
  assert.equal(cardGiftCounts(items, { reveals: coming, now: afterChristmas }).revealedGifts, 0);
});

test("a card counts a gift its owner recorded, not one a co-manager did, and no cancelled ones", () => {
  const nothingYet = reveals({ throughByItem: new Map([["scarf", null]]) });
  const count = (g: ReturnType<typeof gift>, r = nothingYet) =>
    cardGiftCounts([cardItem("scarf", [g])], { reveals: r, now: afterChristmas }).revealedGifts;
  assert.equal(count(gift({ recorded_by: "maya" })), 1);
  assert.equal(count(gift({ recorded_by: "sam" })), 0);
  assert.equal(count(gift({ status: "cancelled" }), reveals()), 0);
});

test("a card covers a bought item only with revealed gifts", () => {
  const bought = (created_at: string) => [cardItem("scarf", [gift({ created_at })], { is_parent_purchased: true, quantity_fulfilled: 1 })];
  assert.equal(cardGiftCounts(bought("2026-12-20T09:00:00Z"), { reveals: reveals(), now: afterChristmas }).progress.covered, 1);
  assert.equal(cardGiftCounts(bought("2026-12-28T09:00:00Z"), { reveals: reveals(), now: afterChristmas }).progress.boughtByYou, 1);
});

test("a card with nothing hidden counts every gift, except on items another list hides", () => {
  const items = [cardItem("scarf", [gift()]), cardItem("mittens", [gift()])];
  assert.equal(cardGiftCounts(items).progress.gifted, 2);
  const { progress, revealedGifts } = cardGiftCounts(items, { hiddenItemIds: new Set(["mittens"]) });
  assert.equal(progress.gifted, 1);
  assert.equal(revealedGifts, 0);
});

test("a card counts an item another list hides once its gift is revealed", () => {
  const card = (created_at: string, extra = {}) =>
    cardGiftCounts([cardItem("mittens", [gift({ created_at })], extra)], {
      hiddenItemIds: new Set(["mittens"]),
      hiddenItemReveals: reveals(),
      now: afterChristmas,
    });
  assert.equal(card("2026-12-20T09:00:00Z").progress.gifted, 1);
  assert.equal(card("2026-12-28T09:00:00Z").progress.gifted, 0);
  // This list hides nothing itself, so it has no hidden gifts to announce.
  assert.equal(card("2026-12-20T09:00:00Z").revealedGifts, 0);
  // An item the owner bought counts as covered only by a revealed gift.
  const bought = { is_parent_purchased: true };
  assert.equal(card("2026-12-20T09:00:00Z", bought).progress.covered, 1);
  assert.equal(card("2026-12-28T09:00:00Z", bought).progress.boughtByYou, 1);
});

test("a card counts an item on two lists as the list's page does, at each pair of levels", () => {
  // Mittens is on both lists, with one gift that hasn't been revealed.
  const levels: GiftVisibility[] = ["full", "gifted", "hidden"];
  const list = (id: string, level: GiftVisibility) => ({ id, owner_id: "maya", settings: { gift_visibility: level } });
  // What the list's page counts as gifted: Everything hides it when the other
  // list hides who gave what, "What's been gifted" only when the other list
  // is at Hidden, and Hidden always.
  const page = (here: GiftVisibility, other: GiftVisibility) =>
    here === "hidden" || (here === "gifted" ? other === "hidden" : other !== "full") ? 0 : 1;
  for (const here of levels) {
    for (const other of levels) {
      const lists = [list("this", here), list("other", other)];
      // As itemsHiddenFromOwner reads them, across every list the item is on.
      const hiddenWhere = (hides: typeof reservationsHiddenFrom) =>
        new Set(lists.some((l) => hides(l, "maya")) ? ["mittens"] : []);
      const hidden = { hidden: hiddenWhere(reservationsHiddenFrom), statusHidden: hiddenWhere(giftStatusHiddenFrom) };
      const items = [cardItem("mittens", [gift({ created_at: "2026-12-28T09:00:00Z" })])];
      const { progress } = cardGiftCounts(items, {
        reveals: giftStatusHiddenFrom(lists[0], "maya") ? reveals() : null,
        hiddenItemIds: itemsHiddenOnCard(lists[0], "maya", hidden),
        hiddenItemReveals: reveals(),
        now: afterChristmas,
      });
      assert.equal(progress.gifted, page(here, other), `this list at ${here}, the other at ${other}`);
    }
  }
});

test("reveal dates are formatted in UTC, with the year only when it isn't this one", () => {
  assert.equal(formatRevealDate("2026-12-26", "2026-11-12"), "Dec 26");
  assert.equal(formatRevealDate("2027-01-01", "2026-11-12"), "Jan 1, 2027");
});

test("the database reveals at the same hour as src/lib/reveal.ts", () => {
  const sql = readFileSync(
    new URL("../../supabase/migrations/20261114035445_everyone_gives_everyone.sql", import.meta.url),
    "utf8",
  );
  assert.match(sql, /\(e\.event_date \+ 1\)::timestamp \+ interval '12 hours'\) at time zone 'UTC'/);
  const latest = readFileSync(new URL("../../supabase/migrations/20261211075739_gift_check_ins.sql", import.meta.url), "utf8");
  assert.match(latest, /\(v_event_date \+ 1\)::timestamp \+ interval '12 hours'\) at time zone 'UTC'/);
  const shared = readFileSync(
    new URL(`../../supabase/migrations/20261212103718_hide_gifts_on_shared_items.sql`, import.meta.url),
    "utf8",
  );
  assert.match(shared, /\(v_event_date \+ 1\)::timestamp \+ interval '12 hours'\) at time zone 'UTC'/);
  assert.match(shared, /\(e\.event_date \+ 1\)::timestamp \+ interval '12 hours'\) at time zone 'UTC'/);
});
