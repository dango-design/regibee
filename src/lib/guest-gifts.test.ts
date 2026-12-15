// Run with: node --test src/lib/guest-gifts.test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { guestGiftDetail, guestGiftsFor, guestGiftsInfo, type GiftList, type GuestGiftRow } from "./guest-gifts.ts";

const HOST = "host";
const now = new Date("2027-01-10T12:00:00Z");
const eventDate = "2027-01-23";
const open: GiftList = { id: "list", owner_id: HOST, settings: {} };
const hidden: GiftList = { id: "list", owner_id: HOST, settings: { gift_visibility: "hidden" } };
const someoneElses: GiftList = { id: "list", owner_id: "other", settings: { gift_visibility: "hidden" } };

function row(over: Partial<GuestGiftRow> = {}): GuestGiftRow {
  return {
    id: "gift",
    event_guest_id: "maria",
    title: "Stroller rain cover",
    kind: "item",
    listIds: ["list"],
    quantity: 1,
    amount: null,
    status: "purchased",
    reserved_until: null,
    created_at: "2027-01-06T21:05:00Z",
    hide_giver: false,
    recorded_by: null,
    ...over,
  };
}

const viewer = (...managed: string[]) => ({ id: HOST, managedIds: new Set(managed) });
const gifts = (rows: GuestGiftRow[], lists: GiftList[], opts: { managed?: string[]; eventListIds?: string[]; at?: Date } = {}) =>
  guestGiftsFor(rows, {
    viewer: viewer(...(opts.managed ?? lists.map((l) => l.id))),
    eventListIds: opts.eventListIds ?? ["list"],
    lists,
    revealedThrough: new Map(),
    eventDate,
    now: opts.at ?? now,
  });

test("a host sees what each guest gave on a list they manage", () => {
  const shown = gifts([row()], [open]);
  assert.deepEqual(shown.get("maria")?.map((g) => g.title), ["Stroller rain cover"]);
});

test("a Secret Santa's gift never shows on the giver", () => {
  assert.equal(gifts([row({ hide_giver: true })], [open]).size, 0);
});

test("a cancelled gift or a reservation that ran out doesn't show", () => {
  assert.equal(gifts([row({ status: "cancelled" })], [open]).size, 0);
  assert.equal(gifts([row({ status: "reserved", reserved_until: "2027-01-09T00:00:00Z" })], [open]).size, 0);
  assert.equal(gifts([row({ status: "reserved", reserved_until: "2027-01-12T00:00:00Z" })], [open]).get("maria")?.[0].reserved, true);
});

test("a host who doesn't manage the list sees nothing of it", () => {
  assert.equal(gifts([row()], [someoneElses], { managed: [] }).size, 0);
  // A co-manager sees everything, whatever the owner hides from themselves.
  assert.equal(gifts([row()], [someoneElses], { managed: ["list"] }).size, 1);
});

test("a list not on the event doesn't count, even when the host manages it", () => {
  assert.equal(gifts([row()], [open], { eventListIds: ["another"] }).size, 0);
});

test("the owner of a hiding list sees a gift only once the event reveals it", () => {
  assert.equal(gifts([row()], [hidden]).size, 0);
  // The event's day after, at noon UTC.
  assert.equal(gifts([row()], [hidden], { at: new Date("2027-01-24T12:00:00Z") }).size, 1);
  assert.equal(gifts([row()], [hidden], { at: new Date("2027-01-24T11:59:00Z") }).size, 0);
});

test("an item also on another list that hides gifts from the host stays hidden", () => {
  const lists = [open, { ...hidden, id: "other-list" }];
  assert.equal(gifts([row({ listIds: ["list", "other-list"] })], lists).size, 0);
  // A list that couldn't be read hides it too.
  assert.equal(gifts([row({ listIds: ["list", "unread"] })], [open]).size, 0);
});

test("a gift the host recorded themselves shows on a hiding list", () => {
  assert.equal(gifts([row({ recorded_by: HOST })], [hidden]).size, 1);
});

test("the note about gifts depends only on the lists, never on what was given", () => {
  const info = (lists: GiftList[], managed: string[], eventListIds = ["list"], at = now) =>
    guestGiftsInfo(eventListIds, { viewer: viewer(...managed), lists, eventDate, now: at });
  assert.equal(info([someoneElses], []), null);
  assert.deepEqual(info([open], ["list"]), { hidden: false, hiddenUntil: null, complete: true });
  assert.deepEqual(info([hidden], ["list"]), { hidden: true, hiddenUntil: "2027-01-24", complete: false });
  assert.deepEqual(info([hidden], ["list"], ["list"], new Date("2027-01-25T00:00:00Z")), { hidden: false, hiddenUntil: null, complete: false });
  // One of two lists the host can't see: a guest with nothing may have given on it.
  assert.deepEqual(info([open, { ...someoneElses, id: "b" }], ["list"], ["list", "b"]), { hidden: false, hiddenUntil: null, complete: false });
});

test("a gift reads as reserved, bought or an amount", () => {
  const base = { id: "g", title: "Crib", kind: "item" as const, quantity: 1, amount: null, reserved: true, at: now.toISOString() };
  assert.equal(guestGiftDetail(base, "Dec 6"), "Reserved Dec 6");
  assert.equal(guestGiftDetail({ ...base, reserved: false }, "Dec 6"), "Bought · reserved Dec 6");
  assert.equal(guestGiftDetail({ ...base, kind: "fund", amount: 50, reserved: false }, "Dec 8"), "Gave $50 on Dec 8");
});
