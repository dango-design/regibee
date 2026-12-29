// Gift reservations, shared by the server and the browser.
//
// A guest reserves an item and buys it, then confirms. A reservation holds the
// item for a while, short on purpose so guests buy right away and a forgotten
// gift goes back on the list soon. Each list's managers pick how long, from
// GIFT_HOLD_CHOICES, on its Settings page. An hourly job sends one reminder
// and releases reservations that ran out (src/lib/gift-reservations-server.ts).
// See supabase/migrations/015_gift_reservations.sql.
//
// The mobile app uses this file too, through its @shared/* path, so it can
// only import other shared files, with relative paths.

import { isOccasionId, isRegistry, occasionFor } from "./occasions.ts";

/** The key in `registries.settings` that holds how many hours a reservation lasts. */
export const GIFT_HOLD_SETTING = "gift_hold_hours";

/** How long a reservation lasts on a list that hasn't picked, in hours. */
export const DEFAULT_GIFT_HOLD_HOURS = 24;

/** The hold lengths a list's managers can pick from, in hours. */
export const GIFT_HOLD_CHOICES = [12, 24, 48, 72, 168] as const;

/** The longest hold reserve_registry_item accepts, in hours (30 days). */
export const MAX_GIFT_HOLD_HOURS = 720;

/**
 * The list a guest is giving from and its hold length. The gift dialog sends
 * the list's id with a reservation, so the server holds the item for that
 * list's choice (an item can be on several lists).
 */
export interface GiftHold {
  listId: string;
  hours: number;
}

/** True for one of GIFT_HOLD_CHOICES. */
export function isGiftHoldChoice(hours: unknown): hours is number {
  return typeof hours === "number" && (GIFT_HOLD_CHOICES as readonly number[]).includes(hours);
}

/** A list's hold length in hours, from its settings. Anything else means the default. */
export function giftHoldHours(settings: unknown): number {
  const value =
    settings && typeof settings === "object" ? (settings as Record<string, unknown>)[GIFT_HOLD_SETTING] : undefined;
  return isGiftHoldChoice(value) ? value : DEFAULT_GIFT_HOLD_HOURS;
}

/** "12 hours", "24 hours", "2 days", "1 week". Up to a day reads in hours. */
export function holdLength(hours: number): string {
  if (hours % 168 === 0) {
    const weeks = hours / 168;
    return weeks === 1 ? "1 week" : `${weeks} weeks`;
  }
  if (hours > 24 && hours % 24 === 0) return `${hours / 24} days`;
  return hours === 1 ? "1 hour" : `${hours} hours`;
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * How long before a reservation ends its one reminder goes out: a third of
 * the hold, and never more than a day. A 24-hour hold reminds with 8 hours
 * left, a week's with a day left. The hourly job sends it on its first run
 * after that, so up to an hour later.
 */
export function reminderLeadMs(holdMs: number): number {
  return Math.min(24 * HOUR_MS, Math.max(0, holdMs) / 3);
}

/**
 * Hours left, rounded, when a reservation's one reminder is due; otherwise
 * null. `reservedAt` is when it was made, which with `reservedUntil` gives
 * the hold's length.
 */
export function reminderDue(
  reservation: { reservedAt: string; reservedUntil: string; remindersSent: number },
  now: Date,
): number | null {
  const until = new Date(reservation.reservedUntil).getTime();
  const msLeft = until - now.getTime();
  if (msLeft <= 0 || reservation.remindersSent > 0) return null;
  if (msLeft > reminderLeadMs(until - new Date(reservation.reservedAt).getTime())) return null;
  return Math.max(1, Math.round(msLeft / HOUR_MS));
}

/** The most of one item a list can ask for, where its quantity is picked with + and −. */
export const MAX_ITEM_QUANTITY = 99;

/** A visitor's own gift on an item, as the public registry page sends it. */
export interface MyItemGift {
  purchaseId: string;
  /** "reserved" is held until reservedUntil. "purchased" means the guest bought it. */
  status: "reserved" | "purchased";
  reservedUntil: string | null;
  quantity: number;
}

interface PurchaseLike {
  status: string;
  reserved_until?: string | null;
}

/**
 * True for a reservation still waiting for the guest to buy it. Gifts saved
 * before reservations had an end date have no reserved_until, and count as
 * given.
 */
export function isOpenReservation(p: PurchaseLike): boolean {
  return p.status === "reserved" && !!p.reserved_until;
}

/**
 * True for a reservation whose time ran out. The daily job releases these, but
 * until it runs, pages treat the item as available again.
 */
export function isExpiredReservation(p: PurchaseLike, now = Date.now()): boolean {
  return isOpenReservation(p) && new Date(p.reserved_until!).getTime() <= now;
}

/**
 * A group gift's reservation (src/lib/group-gifts.ts) is held until its
 * organizer buys it, not for the list's usual hold. Its reserved_until is set this
 * far out only so a forgotten one goes back on the list in the end.
 */
export const GROUP_GIFT_HOLD_DAYS = 365;

/** Ordinary reservations are held 30 days at most (reserve_registry_item). */
const LONGEST_DATED_HOLD_MS = 31 * 24 * 60 * 60 * 1000;

/**
 * True for a reservation held until it's bought, like a group gift's. Pages
 * show it as reserved with no end date, since the far-off date means nothing.
 */
export function isHeldUntilBought(p: PurchaseLike, now = Date.now()): boolean {
  return isOpenReservation(p) && new Date(p.reserved_until!).getTime() - now > LONGEST_DATED_HOLD_MS;
}

export function toMyItemGift(p: PurchaseLike & { id: string; quantity?: number | null }): MyItemGift {
  const open = isOpenReservation(p);
  return {
    purchaseId: p.id,
    status: open ? "reserved" : "purchased",
    reservedUntil: open ? p.reserved_until ?? null : null,
    quantity: p.quantity || 1,
  };
}

/**
 * The name a list's owners and managers see on a Secret Santa's gift, instead
 * of the giver's name. The purchase has hide_giver set. The giver still sees
 * their own name and gets their own emails.
 */
export const SECRET_GIVER_NAME = "Secret Santa";

interface GiverLike {
  buyer_name: string;
  hide_giver?: boolean | null;
}

/** The giver's name as the list's owners and managers may see it. */
export function giverNameForOwner(p: GiverLike): string {
  return p.hide_giver ? SECRET_GIVER_NAME : p.buyer_name;
}

/**
 * A purchase as the list's owners and managers may see it. For a Secret
 * Santa's gift, the name becomes SECRET_GIVER_NAME and the email is removed.
 * The message stays. Other purchases come back unchanged.
 */
export function maskGiverForOwner<T extends GiverLike & { buyer_email?: string | null }>(p: T): T {
  if (!p.hide_giver) return p;
  return {
    ...p,
    buyer_name: SECRET_GIVER_NAME,
    ...("buyer_email" in p ? { buyer_email: null } : {}),
  };
}

// ── An item a list's manager bought themselves ──────────────────────────
//
// A manager can mark an item as bought by them (is_parent_purchased). It isn't
// a gift: nobody gave it to them. Guests stop reserving it. What happens next
// is the manager's choice, and they can change it at any time
// (supabase/migrations/20261127093601_bought_item_choices.sql):
//
// - Guests can cover it, by sending its price. Once guests cover every one
//   the manager bought, it counts as gifted. This is the default.
// - Guests can't cover it. It stays bought by the manager.
// - The manager marks it as gifted, such as when someone paid them back
//   outside Regibee. Guests can't cover it then.

interface BoughtItem {
  is_parent_purchased?: boolean | null;
  /** Missing from older servers' answers, which means guests can cover it. */
  guests_can_cover?: boolean | null;
  /** Missing from older servers' answers, which means it isn't. */
  marked_gifted?: boolean | null;
}

/** True when guests can still send money toward an item the manager bought. */
export function canBeCovered(item: BoughtItem): boolean {
  return Boolean(item.is_parent_purchased) && item.guests_can_cover !== false && !item.marked_gifted;
}

/**
 * How many guests covered, from an item's gifts, cancelled ones included. On
 * an item the manager bought, every gift that isn't cancelled counts, the same
 * as cover_parent_item's cap.
 */
export function coveredQuantity(purchases: { status: string; quantity?: number | null }[] = []): number {
  return purchases.filter((p) => p.status !== "cancelled").reduce((sum, p) => sum + (p.quantity || 1), 0);
}

// ── A gift a manager records themselves ─────────────────────────────────
//
// A list's manager can mark any item as gifted, such as a gift handed over in
// person. They say who gave it, and can add the giver's email, a note and how
// many. It's saved as a gift, with `recorded` set, so it counts everywhere a
// guest's gift does. Nobody is emailed about it
// (supabase/migrations/20261201082102_record_gifts.sql).

interface MarkableItem extends BoughtItem {
  quantity_needed: number;
  quantity_fulfilled: number;
}

/**
 * How many of an item a manager can still mark as gifted: for an item they
 * bought, how many aren't covered yet; for any other, how many aren't given
 * or reserved yet. `purchases` are the item's gifts, cancelled ones included.
 * The website's item card and the app's item menu offer "Mark as gifted"
 * while this is above 0.
 */
export function leftToMarkGifted(item: MarkableItem, purchases: { status: string; quantity?: number | null }[] = []): number {
  if (item.is_parent_purchased) {
    return item.marked_gifted ? 0 : Math.max(0, item.quantity_needed - coveredQuantity(purchases));
  }
  return Math.max(0, item.quantity_needed - item.quantity_fulfilled);
}

/** What a manager types to mark an item as gifted. */
export interface RecordedGiftInput {
  /** Who gave it. */
  name: string;
  email?: string;
  quantity?: number;
  note?: string;
}

/** The longest name and note a recorded gift takes. */
export const RECORDED_GIFT_LIMITS = { name: 100, email: 254, note: 1000 } as const;

function isEmailAddress(email: string): boolean {
  return email.length <= RECORDED_GIFT_LIMITS.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Checks what a manager typed. Returns the error to show, or the cleaned-up
 * gift. `left` is leftToMarkGifted for the item.
 */
export function checkRecordedGift(
  input: Partial<RecordedGiftInput> | null | undefined,
  left: number,
): { error: string } | { gift: { name: string; email: string | null; quantity: number; note: string | null } } {
  const name = String(input?.name ?? "").trim();
  const email = String(input?.email ?? "").trim();
  const note = String(input?.note ?? "").trim();
  const quantity = Number(input?.quantity ?? 1);
  if (!name) return { error: "Add who gave it." };
  if (name.length > RECORDED_GIFT_LIMITS.name) return { error: "That name is too long." };
  if (email && !isEmailAddress(email)) return { error: "Check the email address." };
  if (note.length > RECORDED_GIFT_LIMITS.note) return { error: "That note is too long." };
  if (left < 1) return { error: "Nothing is left to mark as gifted." };
  if (!Number.isInteger(quantity) || quantity < 1) return { error: "Choose how many." };
  if (quantity > left) return { error: `Only ${left} left to give.` };
  return { gift: { name, email: email || null, quantity, note: note || null } };
}

// ── Fixing a gift's details ─────────────────────────────────────────────
//
// A guest can ask a list's manager to fix a mistake in their gift, and a
// manager can fix one they recorded. They change who it's from, the email,
// how many, the day and the message, or remove the gift. The pages keep both
// behind a "…" menu, show what will change before saving it, and ask for a
// typed sentence before removing a gift that was given. Nobody is emailed
// about a change (supabase/migrations/20261212045038_edit_gifts.sql).

/** The parts of a gift the edit form reads. */
export interface EditableGift extends GiverLike, PurchaseLike {
  buyer_email?: string | null;
  quantity?: number | null;
  message?: string | null;
  created_at?: string | null;
  cash_fund_id?: string | null;
  recorded?: boolean | null;
}

/** What a manager types to fix a gift. */
export interface GiftEditInput {
  name: string;
  email: string;
  note: string;
  /** Left out when it can't change. */
  quantity?: number;
  /** When it was given, as an ISO time (giftDayToIso). Left out when it didn't change. */
  givenAt?: string;
}

/** A checked edit, ready to save. `givenAt` is null when the day stays as it is. */
export interface GiftEdit {
  name: string;
  email: string | null;
  quantity: number;
  note: string | null;
  givenAt: string | null;
}

/**
 * Whether a manager can change a gift's details. Not a cancelled gift, one to
 * a gift fund, or a Secret Santa's: the managers don't know who gave that.
 */
export function canEditGift(gift: EditableGift): boolean {
  return gift.status !== "cancelled" && !gift.cash_fund_id && !gift.hide_giver;
}

/** Whether a manager can remove a gift from its item. */
export function canRemoveGift(gift: EditableGift): boolean {
  return gift.status !== "cancelled" && !gift.cash_fund_id;
}

/** The most one gift can count for: its own number plus what's left (leftToMarkGifted). */
export function mostForGift(gift: EditableGift, left: number): number {
  return (gift.quantity || 1) + Math.max(0, left);
}

/** The day a gift was given, as YYYY-MM-DD where the reader is. */
export function giftDay(iso: string): string {
  const day = new Date(iso);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
}

/** Noon on a YYYY-MM-DD day where the reader is, as an ISO time. Null when it isn't a day. */
export function giftDayToIso(day: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  const noon = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
  return giftDay(noon.toISOString()) === day ? noon.toISOString() : null;
}

const DAY_IN_MS = 24 * 60 * 60 * 1000;

/**
 * Checks an edit against the gift as saved. Returns the error to show, or the
 * cleaned-up edit. `most` is mostForGift.
 *
 * `detailsOnly` is for an owner who hides who gave what from themselves and is
 * fixing a gift that's been revealed. The count could tell them about gifts
 * that are still hidden, and a later day could hide this one again, so
 * neither can change.
 */
export function checkGiftEdit(
  gift: EditableGift,
  input: Partial<GiftEditInput> | null | undefined,
  { most, detailsOnly = false, now = new Date() }: { most: number; detailsOnly?: boolean; now?: Date },
): { error: string } | { edit: GiftEdit } {
  const before = {
    name: gift.buyer_name.trim(),
    email: (gift.buyer_email ?? "").trim(),
    note: (gift.message ?? "").trim(),
    quantity: gift.quantity || 1,
  };
  const name = String(input?.name ?? "").trim();
  const email = String(input?.email ?? "").trim();
  const note = String(input?.note ?? "").trim();
  const quantity = Number(input?.quantity ?? before.quantity);

  // What the guest saved can be longer than these limits, and can stay.
  if (!name) return { error: "Add who gave it." };
  if (name !== before.name && name.length > RECORDED_GIFT_LIMITS.name) return { error: "That name is too long." };
  if (email && email !== before.email && !isEmailAddress(email)) return { error: "Check the email address." };
  if (note !== before.note && note.length > RECORDED_GIFT_LIMITS.note) return { error: "That message is too long." };

  if (!Number.isInteger(quantity) || quantity < 1) return { error: "Choose how many." };
  if (quantity !== before.quantity && detailsOnly) return { error: "How many can't change while gifts are hidden from you." };
  if (quantity > before.quantity && quantity > most) return { error: `It can be ${most} at most.` };

  let givenAt: string | null = null;
  if (input?.givenAt != null) {
    if (detailsOnly) return { error: "The day can't change while gifts are hidden from you." };
    // A reservation's start decides its reminder, so it keeps its day.
    if (isOpenReservation(gift)) return { error: "The day can't change until it's bought." };
    const given = Date.parse(String(input.givenAt));
    if (Number.isNaN(given) || given < Date.UTC(2000, 0, 1)) return { error: "Check the day." };
    if (given > now.getTime() + DAY_IN_MS) return { error: "Pick today or an earlier day." };
    // Noon today hasn't come yet in the morning.
    givenAt = new Date(Math.min(given, now.getTime())).toISOString();
  }
  return { edit: { name, email: email || null, quantity, note: note || null, givenAt } };
}

/** One line of "here's what changes". An empty side is an empty string. */
export interface GiftEditChange {
  label: string;
  before: string;
  after: string;
}

/** What an edit changes, for the page to show before it's saved. Empty when nothing does. */
export function giftEditChanges(gift: EditableGift, edit: GiftEdit): GiftEditChange[] {
  const lines: GiftEditChange[] = [
    { label: "From", before: gift.buyer_name.trim(), after: edit.name },
    { label: "Email", before: (gift.buyer_email ?? "").trim(), after: edit.email ?? "" },
    { label: "How many", before: String(gift.quantity || 1), after: String(edit.quantity) },
    ...(edit.givenAt && gift.created_at
      ? [{ label: "Given on", before: formatGiftDate(gift.created_at), after: formatGiftDate(edit.givenAt) }]
      : []),
    { label: giftNoteLabel(gift), before: (gift.message ?? "").trim(), after: edit.note ?? "" },
  ];
  return lines.filter((line) => line.before !== line.after);
}

/** A guest leaves a message. A manager who records a gift leaves a note. */
export function giftNoteLabel(gift: EditableGift): string {
  return gift.recorded ? "Note" : "Message";
}

/**
 * The words that ask before a gift is removed from its item. A gift that was
 * given asks for a typed sentence (`typed`); a reservation doesn't.
 * cancelReservation emails a guest only about an open reservation, and not
 * about a group gift's (reservationToCancel).
 */
export function removeGiftText(gift: EditableGift): { title: string; message: string; button: string; typed: boolean } {
  const name = giverNameForOwner(gift);
  const open = isOpenReservation(gift);
  const emailed = open && !gift.recorded && !isHeldUntilBought(gift) && Boolean(gift.buyer_email || gift.hide_giver);
  const told = gift.recorded ? "Nobody is emailed." : emailed ? `${name} gets an email saying so.` : `${name} isn't told.`;
  return {
    title: open ? `Cancel ${name}'s reservation?` : `Remove ${name}'s gift?`,
    message: `The item goes back on the list for someone else to give. ${told}`,
    button: open ? "Cancel reservation" : "Remove gift",
    typed: !open,
  };
}

// ── How far along a list is ─────────────────────────────────────────────
//
// Each item is in one of four places. An item the manager bought isn't
// counted as gifted until guests cover it or the manager marks it as gifted.
// The owner's progress bar (src/components/list-progress-bar.tsx and the
// app's list screen), the dashboard cards and the guest page's count all use
// this.

export type ItemProgress =
  /** Nobody has given or bought it yet, or not all of them. */
  | "to-buy"
  /** The manager bought it, and it isn't covered yet. */
  | "bought-by-you"
  /** Guests gave or reserved every one. */
  | "gifted"
  /** The manager bought it, then guests covered every one or the manager marked it as gifted. */
  | "covered";

/**
 * How many of an item were bought from the owner's registry at a store, such
 * as Amazon (src/lib/store-purchases.ts). Nobody knows who bought them.
 */
export interface StoreBought {
  /** The store's name, as shown. */
  store: string;
  count: number;
}

interface CountedItem {
  is_parent_purchased?: boolean | null;
  quantity_needed: number;
  quantity_fulfilled: number;
  store_bought?: StoreBought | null;
}

/**
 * How many of an item are taken: its gifts on Regibee, or what the store says
 * was bought, whichever is more. A guest who reserves here and buys through
 * the registry link is counted by both, so the two are never added up.
 */
export function takenQuantity(item: CountedItem): number {
  const atStore = item.is_parent_purchased ? 0 : (item.store_bought?.count ?? 0);
  return Math.max(item.quantity_fulfilled, Math.min(item.quantity_needed, atStore));
}

/**
 * An item with what the store says was bought counted as taken, for someone
 * else's view of the list. A manager's own page keeps the two apart with
 * `store_bought`, since saving an item there sends its count back.
 */
export function withStoreBought<T extends CountedItem>(item: T, bought: StoreBought | undefined): T {
  return bought ? { ...item, quantity_fulfilled: takenQuantity({ ...item, store_bought: bought }) } : item;
}

interface ProgressItem extends BoughtItem {
  quantity_needed: number;
  quantity_fulfilled: number;
  store_bought?: StoreBought | null;
}

/** Where one item stands. `coveredQty` is coveredQuantity of its gifts. */
export function itemProgress(item: ProgressItem, coveredQty = 0): ItemProgress {
  if (item.is_parent_purchased) {
    return item.marked_gifted || coveredQty >= item.quantity_needed ? "covered" : "bought-by-you";
  }
  return takenQuantity(item) >= item.quantity_needed ? "gifted" : "to-buy";
}

export interface ListProgress {
  total: number;
  toBuy: number;
  boughtByYou: number;
  /** Every gifted item, covered ones included. */
  gifted: number;
  /** The part of `gifted` that the manager bought first. */
  covered: number;
}

/** How many of a list's items are in each place. `coveredQty` gives each item's. */
export function listProgress<T extends ProgressItem>(items: T[], coveredQty: (item: T) => number = () => 0): ListProgress {
  const progress: ListProgress = { total: items.length, toBuy: 0, boughtByYou: 0, gifted: 0, covered: 0 };
  for (const item of items) {
    const place = itemProgress(item, item.is_parent_purchased ? coveredQty(item) : 0);
    if (place === "to-buy") progress.toBuy++;
    else if (place === "bought-by-you") progress.boughtByYou++;
    else {
      progress.gifted++;
      if (place === "covered") progress.covered++;
    }
  }
  return progress;
}

export type ListProgressPart = "gifted" | "covered" | "bought-by-you" | "to-buy";

/**
 * The parts of a progress bar, in order, with the words its key shows. Parts
 * with nothing in them are left out. "gifted" here is only what guests gave
 * outright, so the counts add up to the total.
 */
export function listProgressParts(
  p: ListProgress,
  /** The list's words for what its managers bought, from selfPurchasedProgress in registry-copy.ts. */
  boughtLabel = "bought by you",
): { part: ListProgressPart; count: number; label: string }[] {
  const direct = p.gifted - p.covered;
  return [
    { part: "gifted" as const, count: direct, label: `${direct} gifted` },
    { part: "covered" as const, count: p.covered, label: `${p.covered} covered` },
    { part: "bought-by-you" as const, count: p.boughtByYou, label: `${p.boughtByYou} ${boughtLabel}` },
    { part: "to-buy" as const, count: p.toBuy, label: `${p.toBuy} to buy` },
  ].filter((x) => x.count > 0);
}

// ── An item's status on its owner's list ────────────────────────────────
//
// The website's item card (src/components/item-card.tsx) and the app's item
// row (mobile/src/components/item-row.tsx) both show this, so the owner reads
// the same words in both.

interface OwnerItem extends BoughtItem {
  quantity_needed: number;
  quantity_fulfilled: number;
  store_bought?: StoreBought | null;
}

type OwnerItemPurchase = PurchaseLike & GiverLike & { quantity?: number | null };

export interface OwnerItemStatus {
  /** The tag by the item's title: who gave or reserved it. Null while nobody has. */
  tag: { kind: "purchased-by-you" | "gifted" | "reserved"; label: string } | null;
  /**
   * "2 of 3 available", or "1 of 2 available to gift" once the owner bought it.
   * Null for a single item that's taken: its tag already says so.
   */
  quantity: string | null;
}

/**
 * "2 of 3 available". Null for "0 of 1": a single item's tag already says
 * it's taken. Items that ask for more keep "0 of 3", since a tag about one
 * guest's own gift doesn't say whether the rest are gone.
 */
function availableCount(left: number, needed: number, words = "available"): string | null {
  if (needed === 1 && left <= 0) return null;
  return `${left} of ${needed} ${words}`;
}

/**
 * What an item's owner sees about its gifts. `purchases` are the item's gifts,
 * cancelled ones included. A gift that's only reserved reads as reserved until
 * the guest says they bought it.
 */
export function ownerItemStatus(
  item: OwnerItem,
  purchases: OwnerItemPurchase[] = [],
  /** The tag for an item the managers bought, from selfPurchasedOwnerTag in registry-copy.ts. */
  boughtTag = "Purchased by you",
): OwnerItemStatus {
  const active = purchases.filter((p) => p.status !== "cancelled");
  const given = active.filter((p) => !isOpenReservation(p));
  const needed = item.quantity_needed;

  if (item.is_parent_purchased) {
    const covered = coveredQuantity(active);
    const done = availableCount(0, needed);
    if (item.marked_gifted) return { tag: { kind: "gifted", label: "Marked as gifted" }, quantity: done };
    if (covered >= needed) {
      const others = active.length - 1;
      const more = others > 0 ? ` + ${others} other${others > 1 ? "s" : ""}` : "";
      return { tag: { kind: "gifted", label: `Covered by ${giverNameForOwner(active[0])}${more}` }, quantity: done };
    }
    return {
      tag: { kind: "purchased-by-you", label: boughtTag },
      quantity: canBeCovered(item) ? availableCount(needed - covered, needed, "available to gift") : "Guests can't cover it",
    };
  }

  const quantity = availableCount(needed - takenQuantity(item), needed);
  if (active.length === 0 && item.store_bought && item.store_bought.count > 0) {
    const { store, count } = item.store_bought;
    return {
      tag: { kind: "gifted", label: count >= needed ? `Bought on ${store}` : `${count} bought on ${store}` },
      quantity,
    };
  }
  if (active.length === 0) {
    return { tag: item.quantity_fulfilled < needed ? null : { kind: "gifted", label: "Gifted" }, quantity };
  }
  // Partly given ("1 of 2 available") still names who gave the rest, so the
  // owner doesn't have to look it up on Gift Activity.

  const onlyReserved = given.length === 0;
  const first = given[0] ?? active[0];
  const others = active.length - 1;
  const more = others > 0 ? ` + ${others} other${others > 1 ? "s" : ""}` : "";
  return {
    tag: {
      kind: onlyReserved ? "reserved" : "gifted",
      label: `${onlyReserved ? "Reserved" : "Gifted"} by ${giverNameForOwner(first)}${more}`,
    },
    quantity,
  };
}

// ── An item's status on someone else's list ─────────────────────────────
//
// The website's list page (PublicItemCard in
// src/components/public-registry-grid.tsx) and the app's list screen
// (mobile/src/app/r/[slug].tsx) both show this, so a guest reads the same
// words in both.

interface GuestItem extends BoughtItem {
  quantity_needed: number;
  quantity_fulfilled: number;
  is_essential: boolean;
  is_parent_purchased: boolean;
}

export type GuestItemTagKind =
  | "parent-purchased"
  | "reserved"
  | "purchased-by-you"
  | "gifted"
  | "most-wanted";

export interface GuestItemStatus {
  /** Every one the owner asked for is reserved or given. */
  isFulfilled: boolean;
  /** How many are still needed. */
  remaining: number;
  /** How many a guest can still give: for an item the owners bought, how many aren't covered yet. */
  availableToGift: number;
  /**
   * "2 of 3 available", or "1 of 2 available to gift" once the owners bought it.
   * Null for a single item that's taken: its tag already says so.
   */
  quantity: string | null;
  /** The guest gave this item, or covered it. */
  itemPurchased: boolean;
  /** The guest reserved it and hasn't said they bought it yet. */
  myReservation: boolean;
  /** The guest's own group gift on it. */
  myGroupGift?: { token: string; organizer: boolean };
  /** Nothing left for anyone to do: shown faded. */
  looksDone: boolean;
  /** The guest can start a group gift on it. */
  canStartGroupGift: boolean;
  /** The tag under the item's title. Null when there's nothing to say. */
  tag: { kind: GuestItemTagKind; label: string } | null;
  /** Other guests have every one, so the tag is about them ("Gifted"). fellowGuestLabels can put their names in it. */
  takenByGuests: boolean;
  /** The card shows its gift buttons. */
  showsActions: boolean;
}

/**
 * What a guest sees about one item on someone else's list.
 *
 * - `gift` is the guest's own gift on it, matched on the server.
 * - `cookieValue` is what their gifts cookie holds for it: gifts saved before
 *   the cookie held purchase ids say "cover" for an item the owners bought.
 * - `reservedQty` is how many other guests reserved but haven't bought.
 * - `coveredQty` is how many guests covered, for an item the owners bought.
 * - `groupGift` is the guest's own group gift on it. `groupGiftsOn` is false
 *   for the list's managers, who can't start one.
 * - `endedLinkOpen` is true when the guest came from a "reservation ended"
 *   email for this item, so its buttons show even when it's taken.
 */
export function guestItemStatus(
  item: GuestItem,
  opts: {
    gift?: MyItemGift | null;
    cookieValue?: string;
    reservedQty?: number;
    coveredQty?: number;
    groupGift?: { token: string; organizer: boolean };
    groupGiftsOn?: boolean;
    selfPurchasedLabel?: string;
    endedLinkOpen?: boolean;
  } = {},
): GuestItemStatus {
  const gift = opts.gift ?? undefined;
  const isFulfilled = item.quantity_fulfilled >= item.quantity_needed;
  const remaining = item.quantity_needed - item.quantity_fulfilled;
  // Gifts go by what the server matched to this visitor. Covers saved before
  // the cookie held purchase ids left "cover" in it, which still counts.
  const itemPurchased = item.is_parent_purchased ? !!gift || opts.cookieValue === "cover" : gift?.status === "purchased";
  const myReservation = !item.is_parent_purchased && gift?.status === "reserved";
  const coveredQty = opts.coveredQty ?? 0;
  // An item the owners bought takes covers only while they allow it.
  const availableToGift = item.is_parent_purchased
    ? canBeCovered(item)
      ? Math.max(0, item.quantity_needed - coveredQty)
      : 0
    : remaining;
  const nothingToCover = item.is_parent_purchased && availableToGift === 0;
  const myGroupGift = item.is_parent_purchased ? undefined : opts.groupGift;
  const looksDone = (isFulfilled && !item.is_parent_purchased && !myReservation && !myGroupGift) || nothingToCover;
  // Anyone but the list's managers can start a group gift on an open item.
  const canStartGroupGift = Boolean(opts.groupGiftsOn) && !item.is_parent_purchased && remaining > 0 && !gift && !myGroupGift;

  let tag: GuestItemStatus["tag"] = null;
  let takenByGuests = false;
  if (item.is_parent_purchased && item.marked_gifted) tag = { kind: "gifted", label: "Gifted" };
  else if (item.is_parent_purchased) tag = { kind: "parent-purchased", label: opts.selfPurchasedLabel ?? "Already bought" };
  else if (myGroupGift) tag = { kind: "reserved", label: myGroupGift.organizer ? "Your group gift" : "You're chipping in" };
  else if (myReservation) {
    tag = {
      kind: "reserved",
      label: gift?.reservedUntil
        ? `Reserved for you · until ${formatReservedUntil(gift.reservedUntil, "short")}`
        : "Reserved for you",
    };
  } else if (itemPurchased) tag = { kind: "purchased-by-you", label: "You gifted this" };
  else if (isFulfilled) {
    takenByGuests = true;
    tag = (opts.reservedQty ?? 0) > 0 ? { kind: "reserved", label: "Reserved by a guest" } : { kind: "gifted", label: "Gifted" };
  } else if (item.is_essential) tag = { kind: "most-wanted", label: "Most wanted" };

  const showsActions = item.is_parent_purchased
    ? availableToGift > 0 || !!gift || !!opts.endedLinkOpen
    : !isFulfilled || !!gift || !!myGroupGift || !!opts.endedLinkOpen;

  return {
    isFulfilled,
    remaining,
    availableToGift,
    quantity: !item.is_parent_purchased
      ? availableCount(remaining, item.quantity_needed)
      : canBeCovered(item)
        ? availableCount(availableToGift, item.quantity_needed, "available to gift")
        : availableCount(0, item.quantity_needed),
    itemPurchased,
    myReservation,
    myGroupGift,
    looksDone,
    canStartGroupGift,
    tag,
    takenByGuests,
    showsActions,
  };
}

/** "Ann", "Ann and Bo", "Ann, Bo and Cy". */
function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/**
 * How a card names the event guests who have an item, on a list where guests
 * may see that (an everyone-gives-everyone event). `names` is everyone who
 * reserved or gave it, and `reserved` the ones who haven't said they bought it.
 *
 * Once every one is taken, the tag says who ("Gifted by Ann") and there's no
 * line, so a card never says "Reserved by Ann" beside "Gifted". When some are
 * bought and some only reserved, the line says both and there's no tag.
 * Otherwise the tag stays as it is and the line says who has the ones taken.
 */
export function fellowGuestLabels(
  item: { is_parent_purchased: boolean },
  status: Pick<GuestItemStatus, "tag" | "takenByGuests">,
  /** `own` is true when the guest reading has a gift on it too. */
  guests: { names?: string[]; reserved?: string[]; own?: boolean },
): { tagLabel: string | null; line: string | null } {
  const tagLabel = status.tag?.label ?? null;
  const names = guests.names ?? [];
  if (names.length === 0) return { tagLabel, line: null };
  const reserved = names.filter((name) => guests.reserved?.includes(name));
  const given = names.filter((name) => !reserved.includes(name));
  const parts: string[] = [];
  if (given.length > 0) parts.push(`${item.is_parent_purchased ? "Covered" : "Gifted"} by ${joinNames(given)}`);
  if (reserved.length > 0) parts.push(`Reserved by ${joinNames(reserved)}`);
  if (status.takenByGuests) {
    // Someone who isn't on the event's guest list holds the rest.
    if (status.tag?.kind === "reserved" && reserved.length === 0) parts.push(status.tag.label);
    return parts.length === 1 ? { tagLabel: parts[0], line: null } : { tagLabel: null, line: parts.join(" · ") };
  }
  const line = parts.join(" · ");
  return { tagLabel, line: guests.own ? `Also ${line[0].toLowerCase()}${line.slice(1)}` : line };
}

/**
 * What an item's window says when a guest opens one with nothing left to give.
 * `kind` is its tag's kind. It never says which guest: the card does, where
 * guests may see that.
 */
export function takenItemText(kind: GuestItemTagKind | undefined, parentName: string): string {
  if (kind === "parent-purchased") return `${parentName} already bought this one.`;
  if (kind === "reserved") return "A guest reserved this one.";
  return "Someone already gave this one.";
}

/**
 * Whether an item goes after the ones a guest can still give, at the end of
 * its category: nothing is left to do on it, and it isn't the guest's own
 * gift, which stays where they found it.
 */
export function takenByOthers(status: Pick<GuestItemStatus, "looksDone" | "itemPurchased">): boolean {
  return status.looksDone && !status.itemPurchased;
}

/** The items with the taken ones last, each half in the order it came in. */
export function takenLast<T>(items: T[], taken: (item: T) => boolean): T[] {
  return [...items.filter((item) => !taken(item)), ...items.filter(taken)];
}

// ── A gift in its owner's gift activity ─────────────────────────────────
//
// The website's Gift Activity tab and dashboard cards, and the app's Gifts tab
// and registry cards, word each gift the same way.

type ActivityPurchase = PurchaseLike & { cash_fund_id?: string | null; quantity?: number | null; recorded?: boolean | null };

export interface GiftActivityTag {
  kind: "gifted" | "reserved" | "covered" | "contribution" | "cancelled";
  label: string;
}

/**
 * The tag on a gift in the owner's list of gifts. `itemBoughtByOwner` is true
 * when the gift is money toward an item the owner bought themselves.
 */
export function giftActivityTag(p: ActivityPurchase, itemBoughtByOwner = false): GiftActivityTag {
  if (p.status === "cancelled") return { kind: "cancelled", label: "Cancelled" };
  if (p.cash_fund_id) return { kind: "contribution", label: "Contribution" };
  if (p.recorded) return { kind: itemBoughtByOwner ? "covered" : "gifted", label: "Marked as gifted" };
  if (itemBoughtByOwner) return { kind: "covered", label: "Covered by guest" };
  if (isOpenReservation(p)) return { kind: "reserved", label: "Reserved by guest" };
  return { kind: "gifted", label: "Gifted by guest" };
}

/** What the gift was for: "2x Crib · until Nov 15", or the fund's name. */
export function giftActivityFor(p: ActivityPurchase, title: string): string {
  if (p.cash_fund_id) return title;
  const count = (p.quantity ?? 1) > 1 ? `${p.quantity}x ` : "";
  const until =
    isOpenReservation(p) && !isHeldUntilBought(p)
      ? ` · until ${formatReservedUntil(p.reserved_until!, "short")}`
      : "";
  return `${count}${title}${until}`;
}

/** "reserved an item" or "gifted an item", after the giver's name on a registry card. */
export function giftActivityAction(p: PurchaseLike): string {
  return isOpenReservation(p) ? "reserved an item" : "gifted an item";
}

/** "Nov 15, 2026", when the gift was made. */
export function formatGiftDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ── Hiding what's been reserved from a list's owner ─────────────────────
//
// A list's owner chooses how much they see of what people reserved or
// pledged (GiftVisibility): nothing ("hidden"), what's been gifted without
// who or when ("gifted"), or everything ("full"). Guests and co-managers
// always see everything, so nobody buys the same thing twice.
//
// A new wishlist starts hidden (settingsForNewList). While a wishlist is
// on an event that hides gifts from the people they're for
// (events.hide_gifts, on by default), Regibee holds it at hidden whatever
// the owner chose before (settingsWithEventHold), and puts their choice back
// once no such event is coming (settingsAfterEventHold, run by
// src/lib/event-holds-server.ts). The owner can still choose to see gifts
// during an event, after a warning, and the event's hosts are told.
//
// The exceptions: a list kept for a child, which always shows everything, and
// registries (isRegistry in src/lib/occasions.ts: baby, wedding and home),
// whose owners need to know what's covered and who to thank. A registry
// starts out showing everything, and its owner can still choose to be
// surprised. No event holds either of them. Wedding and home registries made
// before 2026-12-17 started hidden, and stay as they are.
//
// This only changes what the owner's own pages, app screens and emails show.
// It keeps a surprise, it isn't a lock.

/** How much a list's owner sees of what's been reserved. */
export type GiftVisibility = "hidden" | "gifted" | "full";

export const GIFT_VISIBILITIES: readonly GiftVisibility[] = ["hidden", "gifted", "full"];

/** The choice's words, on the website and in the app. */
export const GIFT_VISIBILITY_TEXT: Record<GiftVisibility, { label: string; hint: string }> = {
  hidden: { label: "Hidden", hint: "You don't see what's been reserved." },
  gifted: { label: "What's been gifted", hint: "You see what's taken, not who gave it." },
  full: { label: "Everything", hint: "You see who gave what, and when." },
};

/** True when going from `from` to `to` shows the owner more than before. */
export function showsMore(from: GiftVisibility, to: GiftVisibility): boolean {
  return GIFT_VISIBILITIES.indexOf(to) > GIFT_VISIBILITIES.indexOf(from);
}

/**
 * The warning before the owner chooses to see more, when no event holds the
 * list (an event has its own, eventHoldText). Seeing gifts can't be undone,
 * so it asks first, on the website and in the app.
 */
export function showMoreWarning(from: GiftVisibility, to: GiftVisibility) {
  const undo = "You can hide them again, but you can't unsee them.";
  const confirm = to === "full" ? "Show everything" : "Show what's been gifted";
  if (from === "gifted") {
    return {
      title: "See who gave what?",
      body: ["You'll see who gave each gift on this list, and when.", undo],
      keep: "Keep as is",
      confirm,
    };
  }
  return {
    title: "See gifts already reserved?",
    body: [
      to === "full"
        ? "You'll see what people have already reserved or bought for you, who gave each one and when."
        : "You'll see what people have already reserved or bought for you, but not who gave it.",
      undo,
    ],
    keep: "Keep hidden",
    confirm,
  };
}

/**
 * An event holding the list at hidden (registries.settings.event_hold).
 * Its end isn't saved: it's the day after the last event coming that hides
 * gifts, worked out from the events as they are now.
 */
export interface EventHold {
  /** What the owner had chosen before, put back when the hold ends. */
  before: GiftVisibility;
  /** When the hold started. ISO time. */
  since: string;
  /** When the owner chose to see gifts anyway, after the warning. ISO time. */
  overridden_at?: string;
  /** When the list was first found with no event holding it, for the day's wait. ISO time. */
  idle_since?: string;
  /** The events that have held it. A new one hides it again, even after the owner chose to see. */
  events?: string[];
}

/** The reservation settings in registries.settings. */
export interface ReservationPrivacy {
  /** The owner's choice. Missing on lists saved before it; then hide_reservations decides. */
  gift_visibility?: GiftVisibility;
  /** True unless the owner sees everything. Older app builds read only this. */
  hide_reservations?: boolean;
  /**
   * Who last set it: "owner" when the owner chose, "default" for a new
   * wishlist, "event" when an event held it, "exchange" when its owner added
   * it to a gift exchange, before events held lists.
   */
  hide_reservations_source?: HidingSource;
  /** When hiding last turned on. ISO time. Missing on lists from before it was kept. */
  hidden_since?: string;
  /** An event is holding it at hidden. */
  event_hold?: EventHold;
  /** "I manage this list for someone else", such as a child. The owner always sees reservations. */
  for_child?: boolean;
}

/** Who last set hiding (ReservationPrivacy.hide_reservations_source). */
export type HidingSource = "owner" | "default" | "event" | "exchange";

const HIDING_SOURCES: readonly HidingSource[] = ["owner", "default", "event", "exchange"];

function isVisibility(value: unknown): value is GiftVisibility {
  return (GIFT_VISIBILITIES as readonly unknown[]).includes(value);
}

function readHold(raw: unknown): EventHold | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const hold = raw as Record<string, unknown>;
  if (!isVisibility(hold.before) || typeof hold.since !== "string") return undefined;
  return {
    before: hold.before,
    since: hold.since,
    ...(typeof hold.overridden_at === "string" ? { overridden_at: hold.overridden_at } : {}),
    ...(typeof hold.idle_since === "string" ? { idle_since: hold.idle_since } : {}),
    ...(Array.isArray(hold.events) ? { events: hold.events.filter((id): id is string => typeof id === "string") } : {}),
  };
}

/** The reservation settings from a registry's settings, whatever shape they're in. */
export function readReservationPrivacy(settings: unknown): ReservationPrivacy {
  const raw = (settings && typeof settings === "object" ? settings : {}) as Record<string, unknown>;
  const hold = readHold(raw.event_hold);
  return {
    ...(isVisibility(raw.gift_visibility) ? { gift_visibility: raw.gift_visibility } : {}),
    hide_reservations: typeof raw.hide_reservations === "boolean" ? raw.hide_reservations : undefined,
    hide_reservations_source: (HIDING_SOURCES as readonly unknown[]).includes(raw.hide_reservations_source)
      ? (raw.hide_reservations_source as HidingSource)
      : undefined,
    ...(typeof raw.hidden_since === "string" ? { hidden_since: raw.hidden_since } : {}),
    ...(hold ? { event_hold: hold } : {}),
    for_child: raw.for_child === true,
  };
}

/** How much the owner sees. A list kept for a child always shows everything. */
export function giftVisibility(settings: unknown): GiftVisibility {
  const privacy = readReservationPrivacy(settings);
  if (privacy.for_child) return "full";
  if (privacy.gift_visibility) return privacy.gift_visibility;
  return privacy.hide_reservations === true ? "hidden" : "full";
}

/**
 * Why Regibee set hiding, for the owner's notice: "event" while an event
 * holds the list, "exchange" for a list hidden for a gift exchange before
 * events held lists, or null when the owner chose it or it came with the list.
 */
export function hiddenByRegibee(settings: unknown): "event" | "exchange" | null {
  const privacy = readReservationPrivacy(settings);
  if (giftVisibility(settings) === "full") return null;
  if (privacy.event_hold && !privacy.event_hold.overridden_at) return "event";
  return privacy.hide_reservations_source === "exchange" ? "exchange" : null;
}

/** True when the owner doesn't see who gave what: "hidden" or "gifted". */
export function hidesReservations(settings: unknown): boolean {
  return giftVisibility(settings) !== "full";
}

/** True when the owner doesn't even see what's been taken: "hidden". */
export function hidesGiftStatus(settings: unknown): boolean {
  return giftVisibility(settings) === "hidden";
}

/**
 * True while an event holds the list at Hidden and the owner hasn't chosen
 * to see gifts anyway. Then the list's co-managers don't see gifts either:
 * a shared wishlist is often a couple's, and both are at the event.
 */
export function heldFromManagers(settings: unknown): boolean {
  return hiddenByRegibee(settings) === "event" && hidesGiftStatus(settings);
}

/**
 * True when this person shouldn't see who gave what on this list: they're
 * its owner and the list hides it, or they co-manage it (`manages`) and an
 * event holds it (heldFromManagers). Guests always see it. Pass `manages`
 * only when the caller knows the viewer manages the list.
 */
export function reservationsHiddenFrom(
  registry: { owner_id: string; settings?: unknown },
  viewerId: string | null | undefined,
  manages = false,
): boolean {
  if (!viewerId) return false;
  if (registry.owner_id === viewerId) return hidesReservations(registry.settings);
  return manages && heldFromManagers(registry.settings);
}

/** True when this person shouldn't see what's been taken on this list either. */
export function giftStatusHiddenFrom(
  registry: { owner_id: string; settings?: unknown },
  viewerId: string | null | undefined,
  manages = false,
): boolean {
  if (!viewerId) return false;
  if (registry.owner_id === viewerId) return hidesGiftStatus(registry.settings);
  return manages && heldFromManagers(registry.settings);
}

/** Settings as an object, to copy and change. */
function settingsObject(settings: unknown): Record<string, unknown> {
  return (settings && typeof settings === "object" ? settings : {}) as Record<string, unknown>;
}

/**
 * Settings with a new choice, keeping hide_reservations in step for older
 * app builds. `hidden_since` starts again when the list goes from showing
 * everything to hiding, for the gift check-in (src/lib/gift-checkin.ts).
 */
export function settingsWithVisibility(
  settings: unknown,
  level: GiftVisibility,
  source: HidingSource,
  now: Date = new Date(),
): Record<string, unknown> {
  const before = giftVisibility(settings);
  const next: Record<string, unknown> = {
    ...settingsObject(settings),
    gift_visibility: level,
    hide_reservations: level !== "full",
    hide_reservations_source: source,
  };
  if (level !== "full" && before === "full") next.hidden_since = now.toISOString();
  return next;
}

/**
 * Whether a list is a wishlist of the owner's own: not a baby or wedding
 * registry, and not one they keep for a child. The occasion it was made for
 * doesn't matter. The Saved tab saves new things to one of these first.
 */
export function isOwnWishlist(registry: { registry_type: string | null; event_type: string | null; settings: unknown }): boolean {
  return (
    registry.registry_type === "personal" &&
    registry.event_type !== "wedding" &&
    !readReservationPrivacy(registry.settings).for_child
  );
}

/** What decides whether an event can hold a list at hidden. */
export interface HoldableList {
  registry_type: string | null;
  event_type: string | null;
  settings: unknown;
}

/** Whether an event can hold this list: a wishlist, not a registry, and not kept for a child. */
export function canBeHeldByEvent(registry: HoldableList): boolean {
  return !isRegistry(registry.registry_type, registry.event_type) && !readReservationPrivacy(registry.settings).for_child;
}

/**
 * Whether an event's "Hide gifts from the people they're for" does anything
 * for this kind of list: it's a wishlist, or a registry an event already held
 * before registries were left out. That hold runs until its event is over.
 */
export function eventCanHide(registry: HoldableList): boolean {
  return (
    !isRegistry(registry.registry_type, registry.event_type) ||
    Boolean(readReservationPrivacy(registry.settings).event_hold)
  );
}

/**
 * Whether the event form offers "Hide gifts from the people they're for". Not
 * when every list on the event is a registry, since it would do nothing. With
 * no list yet, it goes by the list that goes with the occasion. Guests who
 * give each other gifts add wishlists of their own, so an exchange always
 * offers it. A list from an older server doesn't say, and counts as a wishlist.
 */
export function offersHidingGifts(event: {
  eventType: string;
  lists: readonly { eventCanHide?: boolean }[];
  exchange: boolean;
}): boolean {
  if (event.exchange) return true;
  if (event.lists.length > 0) return event.lists.some((list) => list.eventCanHide !== false);
  if (!isOccasionId(event.eventType)) return true;
  const { list } = occasionFor(event.eventType);
  return !isRegistry(list.registryType, list.eventType);
}

/**
 * A list's settings while it's on events that hide gifts (`eventIds`), or
 * null when nothing changes. Whatever the owner chose, the list goes to
 * hidden and remembers that choice to put back later. If the owner chose to
 * see gifts during these events, that stands until an event the hold hasn't
 * covered comes along. A list waiting out its day with no event (idle_since)
 * stops waiting.
 */
export function settingsWithEventHold(
  registry: HoldableList,
  eventIds: string[],
  now: Date = new Date(),
): Record<string, unknown> | null {
  if (!canBeHeldByEvent(registry) || eventIds.length === 0) return null;
  const privacy = readReservationPrivacy(registry.settings);
  const hold = privacy.event_hold;
  if (hold) {
    const covered = hold.events ?? [];
    const events = [...new Set([...covered, ...eventIds])];
    const newEvent = events.length > covered.length;
    if (hold.overridden_at && !newEvent) {
      return hold.idle_since ? withHold(registry.settings, { ...hold, idle_since: undefined }) : null;
    }
    if (!hold.overridden_at && !hold.idle_since && !newEvent && giftVisibility(registry.settings) === "hidden") return null;
    const next = settingsWithVisibility(registry.settings, "hidden", "event", now);
    return withHold(next, { before: hold.before, since: hold.since, events });
  }
  const before = giftVisibility(registry.settings);
  const source = before === "hidden" ? privacy.hide_reservations_source ?? "owner" : "event";
  const next = settingsWithVisibility(registry.settings, "hidden", source, now);
  return withHold(next, { before, since: now.toISOString(), events: [...new Set(eventIds)] });
}

function withHold(settings: unknown, hold: Partial<EventHold> & Pick<EventHold, "before" | "since">): Record<string, unknown> {
  const clean: EventHold = {
    before: hold.before,
    since: hold.since,
    ...(hold.overridden_at ? { overridden_at: hold.overridden_at } : {}),
    ...(hold.idle_since ? { idle_since: hold.idle_since } : {}),
    ...(hold.events?.length ? { events: hold.events } : {}),
  };
  return { ...settingsObject(settings), event_hold: clean };
}

/** The settings while a held list waits out its day with no event (started `now` if not already). */
export function settingsWaitingToRelease(settings: unknown, now: Date = new Date()): Record<string, unknown> | null {
  const hold = readReservationPrivacy(settings).event_hold;
  if (!hold || hold.idle_since) return null;
  return withHold(settings, { ...hold, idle_since: now.toISOString() });
}

/** The settings once the hold ends: the owner's earlier choice comes back. */
export function settingsAfterEventHold(settings: unknown, now: Date = new Date()): Record<string, unknown> {
  const hold = readReservationPrivacy(settings).event_hold;
  if (!hold) return settingsObject(settings);
  // A choice the owner made during the event stands.
  const level = hold.overridden_at ? giftVisibility(settings) : hold.before;
  const next = settingsWithVisibility(settings, level, hold.overridden_at ? "owner" : hold.before === "full" ? "owner" : "event", now);
  delete next.event_hold;
  return next;
}

/**
 * True when an event hides the list now, and it goes back to showing its owner
 * everything once the hold ends.
 */
export function showsEverythingAfterHold(settings: unknown): boolean {
  if (!readReservationPrivacy(settings).event_hold || !hidesReservations(settings)) return false;
  return !hidesReservations(settingsAfterEventHold(settings));
}

/** The settings once the owner chose to see gifts during an event, after the warning. */
export function settingsWithOverride(settings: unknown, level: GiftVisibility, now: Date = new Date()): Record<string, unknown> {
  const hold = readReservationPrivacy(settings).event_hold;
  const next = settingsWithVisibility(settings, level, "owner", now);
  return hold ? withHold(next, { ...hold, overridden_at: now.toISOString(), idle_since: undefined }) : next;
}

/** An event holding a list, as the owner's settings describe it. */
export interface HoldEvent {
  title: string;
  /** YYYY-MM-DD, or null for an event with no date yet. */
  event_date: string | null;
  /** The names of its hosts other than the list's owner. */
  hosts: string[];
}

/** What a list's Settings page shows about it (loadGiftVisibility). */
export interface GiftVisibilityState {
  level: GiftVisibility;
  /** The list is kept for a child, so the owner always sees everything. */
  forChild: boolean;
  /** The viewer owns the list. Co-managers only read it. */
  isOwner: boolean;
  /** Events holding it at hidden, with what the owner had chosen before. Null when none are. */
  hold: {
    before: GiftVisibility;
    /** The owner chose to see gifts during these events. */
    overridden: boolean;
    events: HoldEvent[];
  } | null;
}

/** "A", "A and B", "A, B and C". */
function names(list: string[]): string {
  if (list.length <= 1) return list[0] ?? "";
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

/** "Dec 24", in UTC like event dates. */
function shortDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** The last day an event holds the list: the latest event's date. Null when one has no date yet. */
export function holdThrough(events: Pick<HoldEvent, "event_date">[]): string | null {
  if (events.length === 0 || events.some((e) => !e.event_date)) return null;
  return events.reduce<string | null>((latest, e) => (!latest || e.event_date! > latest ? e.event_date : latest), null);
}

/**
 * What the owner's settings say while events hold the list, and the warning
 * before they choose to see gifts anyway. `before` is what they had chosen.
 */
export function eventHoldText(events: HoldEvent[], before: GiftVisibility) {
  // Dated events first, in order; an event with no date yet last.
  const sorted = [...events].sort((a, b) => (a.event_date ?? "9999").localeCompare(b.event_date ?? "9999"));
  const through = holdThrough(sorted);
  const titles = names(sorted.map((e) => e.title));
  const hosts = [...new Set(sorted.flatMap((e) => e.hosts))];
  const hostedBy = sorted.length === 1 && hosts.length > 0 ? `, hosted by ${names(hosts)}` : "";
  // "through Dec 24", or "until the day after it" while an event has no date.
  const until = through ? `through ${shortDate(through)}` : sorted.length === 1 ? "until the day after it" : "until the day after the last one";
  const after = through ? `after ${shortDate(through)}` : sorted.length === 1 ? "the day after it" : "the day after the last one";
  const lines: string[] = [];
  if (sorted.length === 0) return { line: "", warning: { title: "", body: [], keep: "Keep hidden" }, hosts };
  if (before === "hidden") {
    lines.push(
      sorted.length === 1
        ? `Stays hidden. Gifts for ${titles} show ${after}.`
        : `Stays hidden. Gifts reserved through an event's invitation show after that event. Everything else shows ${after}.`,
    );
  } else {
    lines.push(`Hidden ${until} because you're in ${titles}${hostedBy}.`);
    lines.push(`Then it goes back to ${GIFT_VISIBILITY_TEXT[before].label}.`);
  }
  return {
    line: lines.join(" "),
    warning: {
      title: "See your gifts now?",
      body: [
        `This list is hidden ${until} because you're in ${titles}${hostedBy}. ${
          sorted.length === 1 ? "The event hides" : "These events hide"
        } gifts from the people they're for.`,
        "If you really need to, you can see what's been gifted, or everything, including who gave what.",
        ...(hosts.length > 0 ? [`We'll email ${names(hosts)} to let ${hosts.length === 1 ? "them" : "them"} know.`] : []),
      ],
      keep: "Keep hidden",
    },
    hosts,
  };
}

/**
 * The notice an owner sees while what's been reserved is hidden from them. The
 * website's ReservationsHiddenNotice and the app's registry screen show it.
 * `next` is the next reveal, when the list is linked to an event.
 */
export function reservationsHiddenText(opts: {
  revealedCount?: number;
  /**
   * Some gifts are revealed, on a page that doesn't say who gave them: the
   * owner's guest view. Only the title changes.
   */
  someRevealed?: boolean;
  next?: { date: string; eventTitle: string } | null;
  turnedOnByExchange?: boolean;
  /** An event is holding the list at hidden. */
  turnedOnByEvent?: boolean;
  /** "gifted": the owner sees what's taken, but not who gave it. */
  level?: GiftVisibility;
}): { title: string; revealed: string | null; next: string | null; why: string } {
  const revealed = opts.revealedCount ?? 0;
  const gifted = opts.level === "gifted";
  return {
    title: gifted
      ? "Who gave what is hidden from you"
      : revealed > 0 || opts.someRevealed
        ? "New reservations are hidden from you"
        : "What's been reserved is hidden from you",
    revealed:
      revealed > 0
        ? `${revealed === 1 ? "1 gift from your last event is" : `${revealed} gifts from your last event are`} shown below, with who gave ${revealed === 1 ? "it" : "them"}.`
        : null,
    next: opts.next ? `Gifts for ${opts.next.eventTitle} show on ${opts.next.date}.` : null,
    why: `${
      opts.turnedOnByExchange
        ? "Regibee turned this on for the gift exchange. "
        : opts.turnedOnByEvent
          ? "Your event hides gifts from the people they're for. "
          : ""
    }Guests still see what's taken.`,
  };
}

/**
 * Deleting an item deletes its gifts and emails each giver. When the owner
 * can't see the gifts, they can't tell whether anyone reserved it, so the
 * delete confirm says so, on the website and in the app. Every item on such
 * a list gets it, so it gives nothing away.
 */
export const HIDDEN_GIFTS_DELETE_WARNING =
  "Gifts are hidden from you. If someone reserved this, their gift is deleted too and they get an email. This cannot be undone.";

/** A cash fund as its owner sees it with reservations hidden: nothing pledged. */
export function fundAsUnpledged<T extends { current_amount: number }>(fund: T): T {
  return { ...fund, current_amount: 0 };
}

// ── Revealing hidden gifts after an event ───────────────────────────────
//
// When a list that hides reservations is linked to an event, its owner sees
// the gifts reserved before the event from the day after it, for thank-you
// notes. The database works out the moment (gifts_revealed_through in
// supabase/migrations/20261114035445_everyone_gives_everyone.sql) and stops
// the owner reading anything later. These helpers show the owner the gifts
// that are revealed and nothing else, whatever the rows say.

/**
 * Whether a gift made at `createdAt` is revealed to an owner who hides who
 * gave what.
 *
 * - A gift the owner recorded themselves (`recorded`) always shows: they said
 *   who gave it. One a co-manager recorded stays hidden like any other.
 * - A gift reserved through an event's invitation was for that event, so it
 *   shows once that event's day after comes (`eventRevealAt`,
 *   revealMomentFor in src/lib/reveal.ts), whatever other events the list is
 *   on. One reserved after that moment counts as from the list's own link.
 * - Any other gift shows once the list's reveal moment passes it
 *   (`revealedThrough`, gifts_revealed_through in the database): the day
 *   after the last event the list is on, or a gift check-in. Nothing says
 *   which event it was for, so it waits for all of them.
 *
 * The database has the same rule (gift_hidden_from_owner for a gift fund, in
 * supabase/migrations/20261211075739_gift_check_ins.sql, and
 * item_gift_hidden_from_owner for an item, in
 * supabase/migrations/20261212103718_hide_gifts_on_shared_items.sql).
 */
export function isGiftRevealed(
  createdAt: string,
  revealedThrough: string | null | undefined,
  gift: { recorded?: boolean; eventRevealAt?: string | null } = {},
  now: Date = new Date(),
): boolean {
  if (gift.recorded) return true;
  const created = new Date(createdAt).getTime();
  if (gift.eventRevealAt) {
    const reveal = new Date(gift.eventRevealAt).getTime();
    if (created < reveal) return reveal <= now.getTime();
  }
  return Boolean(revealedThrough) && created < new Date(revealedThrough!).getTime();
}

interface RevealablePurchase {
  status: string;
  quantity?: number | null;
  amount?: number | string | null;
}

/**
 * An item as its owner sees it with reservations hidden and some gifts
 * revealed: only the revealed gifts count. `revealed` holds the item's
 * revealed purchases. An item the owner marked as bought themselves stays
 * bought, since that was their own doing.
 */
export function itemAsRevealed<
  T extends {
    quantity_fulfilled: number;
    quantity_needed: number;
    is_parent_purchased?: boolean | null;
    store_bought?: StoreBought | null;
  },
>(shown: T, revealed: RevealablePurchase[]): T {
  // What the store says was bought has no date, so nothing says it was revealed.
  const item = shown.store_bought ? { ...shown, store_bought: null } : shown;
  if (item.is_parent_purchased) return item;
  const given = revealed.filter((p) => p.status !== "cancelled").reduce((sum, p) => sum + (p.quantity || 1), 0);
  return { ...item, quantity_fulfilled: Math.min(given, item.quantity_needed) };
}

/** A cash fund as its owner sees it with reservations hidden and some gifts revealed. */
export function fundAsRevealed<T extends { current_amount: number }>(fund: T, revealed: RevealablePurchase[]): T {
  const pledged = revealed.filter((p) => p.status !== "cancelled").reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  return { ...fund, current_amount: pledged };
}

/**
 * On a hidden list's card once some gifts are revealed, after "2 of 8
 * gifted": the count holds only the revealed ones.
 */
export const NEW_GIFTS_HIDDEN = "New gifts hidden";

/** What a list's card reads about one gift. */
export interface CardGift {
  status: string;
  created_at: string;
  quantity?: number | null;
  event_guest_id?: string | null;
  recorded_by?: string | null;
}

/** What decides which hidden gifts one list's card can count. */
export interface CardReveals {
  ownerId: string;
  /**
   * Each item's reveal moment on this list, by item id
   * (revealedThroughForItem in src/lib/reveal.ts). Null or missing: nothing
   * from the list's own link is revealed.
   */
  throughByItem: Map<string, string | null>;
  /** When the event a gift was reserved through reveals its gifts, by event guest id. */
  eventReveals: Map<string, string>;
}

/** Whether one gift on an item has been revealed, by what `reveals` says about the item (isGiftRevealed). */
export function isItemGiftRevealed(
  itemId: string,
  gift: Pick<CardGift, "created_at" | "event_guest_id" | "recorded_by">,
  reveals: CardReveals,
  now: Date = new Date(),
): boolean {
  return isGiftRevealed(
    gift.created_at,
    reveals.throughByItem.get(itemId),
    {
      recorded: Boolean(gift.recorded_by) && gift.recorded_by === reveals.ownerId,
      eventRevealAt: gift.event_guest_id ? reveals.eventReveals.get(gift.event_guest_id) : null,
    },
    now,
  );
}

/** An item's gifts that have been revealed to an owner who hides what's taken. */
export function revealedItemGifts<T extends CardGift>(
  itemId: string,
  gifts: T[],
  reveals: CardReveals,
  now: Date = new Date(),
): T[] {
  return gifts.filter((gift) => gift.status !== "cancelled" && isItemGiftRevealed(itemId, gift, reveals, now));
}

/**
 * What a list's card on Home and the Gift lists tab counts.
 *
 * - `reveals` is set for an owner who hides what's taken. Only gifts already
 *   revealed count, by the same rule as the list's page (isGiftRevealed).
 * - `hiddenItemIds` are items another list hides from this owner, unless
 *   `reveals` decides. Only the gifts `hiddenItemReveals` says are revealed
 *   count on them, and none without it.
 *
 * `revealedGifts` is how many of the gifts this list hides the owner can see
 * now. It's 0 when the list itself hides nothing.
 */
export function cardGiftCounts<
  T extends ProgressItem & { id: string; purchases?: CardGift[] | null },
>(
  items: T[],
  {
    reveals = null,
    hiddenItemIds = new Set<string>(),
    hiddenItemReveals = null,
    now = new Date(),
  }: {
    reveals?: CardReveals | null;
    hiddenItemIds?: Set<string>;
    hiddenItemReveals?: CardReveals | null;
    now?: Date;
  } = {},
): { progress: ListProgress; revealedGifts: number } {
  let revealedGifts = 0;
  const covered = new Map<string, number>();
  const shown = items.map((item) => {
    const gifts = item.purchases ?? [];
    if (reveals) {
      const revealed = revealedItemGifts(item.id, gifts, reveals, now);
      revealedGifts += revealed.length;
      covered.set(item.id, coveredQuantity(revealed));
      return itemAsRevealed(item, revealed);
    }
    if (hiddenItemIds.has(item.id)) {
      const revealed = hiddenItemReveals ? revealedItemGifts(item.id, gifts, hiddenItemReveals, now) : [];
      covered.set(item.id, coveredQuantity(revealed));
      return itemAsRevealed(item, revealed);
    }
    covered.set(item.id, coveredQuantity(gifts));
    return item;
  });
  return { progress: listProgress(shown, (item) => covered.get(item.id) ?? 0), revealedGifts };
}

/**
 * The items a list's card counts only the revealed gifts of, because a list
 * they're on hides them from this person: cardGiftCounts' `hiddenItemIds`.
 * It follows the list's page. `hidden` holds the items a list hides who gave
 * what on, and `statusHidden` the items one hides what's taken on
 * (itemsHiddenFromOwner at "details" and at "status").
 *
 * A list at Everything hides an item that any list hides who gave what on. A
 * list at "What's been gifted" shows what's taken on its items, so only a
 * list at Hidden narrows it there. A list at Hidden counts only revealed
 * gifts on every item anyway (cardGiftCounts' `reveals`).
 */
export function itemsHiddenOnCard(
  registry: { owner_id: string; settings?: unknown },
  viewerId: string,
  { hidden, statusHidden }: { hidden: Set<string>; statusHidden: Set<string> },
  manages = false,
): Set<string> {
  return reservationsHiddenFrom(registry, viewerId, manages) ? statusHidden : hidden;
}

/**
 * A new list's settings, hidden for a wishlist that isn't kept for a child:
 * owners don't see what's been reserved unless they choose to. Registries
 * (isRegistry) show everything.
 */
export function settingsForNewList(
  registryType: string,
  eventType: string | null,
  settings: Record<string, unknown> | null | undefined,
  now: Date = new Date(),
): Record<string, unknown> {
  const base = { ...(settings ?? {}) };
  if (isRegistry(registryType, eventType) || base.for_child === true || "gift_visibility" in base || typeof base.hide_reservations === "boolean") {
    return base;
  }
  return settingsWithVisibility(base, "hidden", "default", now);
}

/** Steps a gift link can open the gift dialog at. */
export const GIFT_LINK_STEPS = ["buy", "confirm", "release"] as const;
export type GiftLinkStep = (typeof GIFT_LINK_STEPS)[number];

export function isGiftLinkStep(value: unknown): value is GiftLinkStep {
  return typeof value === "string" && (GIFT_LINK_STEPS as readonly string[]).includes(value);
}

/**
 * The link in a guest's emails back to their gift. The purchase id in it is
 * what lets the guest confirm or release the gift, the same as the id in their
 * gifts cookie, so it only ever goes to the guest's own email address.
 */
export function giftLinkUrl(opts: {
  siteUrl: string;
  slug: string;
  purchaseId: string;
  step?: GiftLinkStep;
}): string {
  const base = `${opts.siteUrl}/r/${opts.slug}/gift/${opts.purchaseId}`;
  return opts.step ? `${base}?step=${opts.step}` : base;
}

/**
 * When a reservation ends, in the time zone of whatever runs it.
 * "long" is "Sun, Nov 15, 3:40 PM": holds can be as short as 12 hours, so
 * the guest's own dialog shows the time too. Use it only where it runs on the
 * viewer's device, since a server would show its own time zone's clock.
 * "short" is "Nov 15", for tags and activity lines that may be drawn on the
 * server.
 */
export function formatReservedUntil(iso: string, style: "long" | "short" = "long"): string {
  const date = new Date(iso);
  if (style === "short") return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const day = date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return `${day}, ${time}`;
}

/** Where a list's gift funds go on its page: above the items, or after them. */
export type FundsPosition = "top" | "bottom";

/** The key in `registries.settings` that holds the funds' position. */
export const FUNDS_POSITION_SETTING = "funds_position";

/** A list's funds position from its settings. A list with nothing saved keeps them at the top. */
export function fundsPosition(settings: Record<string, unknown> | null | undefined): FundsPosition {
  return settings?.[FUNDS_POSITION_SETTING] === "bottom" ? "bottom" : "top";
}
