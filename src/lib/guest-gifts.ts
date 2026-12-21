// What a guest gave, for the host's view of that guest: which gifts this host
// may see, and how each one reads ("Reserved Dec 6", "Gave $50 on Dec 8").
// The reads are in src/lib/guest-gifts-server.ts. The phone app shares this
// file, so it imports only other shared files.
//
// A gift is tied to a guest only when they reserved it through the event's
// invitation (purchases.event_guest_id). Three rules decide whether a host
// sees it, and the first one that says no wins:
//
// - A Secret Santa's gift never shows. Its row keeps the giver's guest id, so
//   showing it on the giver would tell the host who drew whom.
// - The host must own or co-manage one of the event's lists the gift is on. A
//   host who manages none of them sees no gifts, and isn't told there are none.
// - When the host owns a list the gift is on, and that list hides who gave
//   what from them, the gift waits until it's revealed, by the same rule as
//   the list's own page (isGiftRevealed in src/lib/gifts.ts).

import { isExpiredReservation, isGiftRevealed, isOpenReservation, reservationsHiddenFrom } from "./gifts.ts";
import { formatAmount } from "./money.ts";
import { revealDateFor, revealMomentFor } from "./reveal.ts";

/** One gift on a guest, as the host's page gets it. */
export interface GuestGift {
  id: string;
  /** The item's or the gift fund's name. */
  title: string;
  kind: "item" | "fund";
  quantity: number;
  /** What they gave to a fund, in dollars. Null for an item. */
  amount: number | null;
  /** Reserved, but not bought yet. */
  reserved: boolean;
  at: string;
}

/** What the page can say about gifts on every guest, whoever gave one. */
export interface GuestGiftsInfo {
  /** One of the host's own lists hides gifts from them now, so a guest may have given one that isn't shown. */
  hidden: boolean;
  /** YYYY-MM-DD: the day hidden gifts show, when an event decides it. */
  hiddenUntil: string | null;
  /** The host sees every gift on every list, so a guest with none hasn't given one in their name. */
  complete: boolean;
}

/** A list, as the rules need it. Server only: settings say what the owner hides. */
export interface GiftList {
  id: string;
  owner_id: string;
  settings: unknown;
}

/** A gift reserved through the event's invitation, as the database keeps it. Server only. */
export interface GuestGiftRow {
  id: string;
  event_guest_id: string;
  title: string;
  kind: "item" | "fund";
  /** Every list the gift's item is on, or the fund's list. */
  listIds: string[];
  quantity: number | null;
  amount: number | string | null;
  status: string;
  reserved_until: string | null;
  created_at: string;
  hide_giver: boolean | null;
  recorded_by: string | null;
}

export interface GiftViewer {
  /** The host's account. */
  id: string;
  /** The lists, among all of these, the host owns or co-manages. */
  managedIds: ReadonlySet<string>;
}

/** Each guest's gifts this host may see, by guest id, newest first. */
export function guestGiftsFor(
  rows: readonly GuestGiftRow[],
  {
    viewer,
    eventListIds,
    lists,
    revealedThrough,
    eventDate,
    now = new Date(),
  }: {
    viewer: GiftViewer;
    /** The lists linked to the event. */
    eventListIds: readonly string[];
    /** Every list any of the gifts is on. */
    lists: readonly GiftList[];
    /** Each list's own reveal moment (gifts_revealed_through), by list id. */
    revealedThrough: ReadonlyMap<string, string | null>;
    eventDate: string | null;
    now?: Date;
  },
): Map<string, GuestGift[]> {
  const byId = new Map(lists.map((list) => [list.id, list]));
  const eventRevealAt = eventDate ? revealMomentFor(eventDate).toISOString() : null;
  const result = new Map<string, GuestGift[]>();
  const newestFirst = [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at));
  for (const row of newestFirst) {
    if (row.status === "cancelled" || row.hide_giver || isExpiredReservation(row, now.getTime())) continue;
    if (!row.listIds.some((id) => eventListIds.includes(id) && viewer.managedIds.has(id))) continue;
    const shown = row.listIds.every((id) => {
      const list = byId.get(id);
      // A list that couldn't be read might hide the gift.
      if (!list) return false;
      if (!reservationsHiddenFrom(list, viewer.id, viewer.managedIds.has(list.id))) return true;
      return isGiftRevealed(
        row.created_at,
        revealedThrough.get(id),
        { recorded: Boolean(row.recorded_by) && row.recorded_by === viewer.id, eventRevealAt },
        now,
      );
    });
    if (!shown) continue;
    const gift: GuestGift = {
      id: row.id,
      title: row.title,
      kind: row.kind,
      quantity: row.quantity || 1,
      amount: row.kind === "fund" ? Number(row.amount) || null : null,
      reserved: row.kind === "item" && isOpenReservation(row),
      at: row.created_at,
    };
    const gifts = result.get(row.event_guest_id);
    if (gifts) gifts.push(gift);
    else result.set(row.event_guest_id, [gift]);
  }
  return result;
}

/**
 * What the page says about gifts on every guest. It depends only on the lists
 * and the event, never on what was given, so it says nothing about a hidden
 * gift. Null when the host manages none of the event's lists.
 */
export function guestGiftsInfo(
  eventListIds: readonly string[],
  {
    viewer,
    lists,
    eventDate,
    now = new Date(),
  }: { viewer: GiftViewer; lists: readonly GiftList[]; eventDate: string | null; now?: Date },
): GuestGiftsInfo | null {
  const managed = lists.filter((list) => eventListIds.includes(list.id) && viewer.managedIds.has(list.id));
  if (managed.length === 0) return null;
  const hides = managed.some((list) => reservationsHiddenFrom(list, viewer.id, true));
  const moment = eventDate ? revealMomentFor(eventDate).getTime() : null;
  // Once the event's day after comes, the gifts given through its invitation show.
  const revealed = moment !== null && moment <= now.getTime();
  return {
    hidden: hides && !revealed,
    hiddenUntil: hides && !revealed && eventDate ? revealDateFor(eventDate) : null,
    complete: !hides && managed.length === new Set(eventListIds).size,
  };
}

/** "Reserved Dec 6", "Bought · reserved Dec 6" or "Gave $50 on Dec 8". `day` is the gift's date in the reader's time zone. */
export function guestGiftDetail(gift: GuestGift, day: string): string {
  if (gift.kind === "fund") return gift.amount ? `Gave ${formatAmount(gift.amount)} on ${day}` : `Gave on ${day}`;
  return gift.reserved ? `Reserved ${day}` : `Bought · reserved ${day}`;
}

/** "2x Diapers", or the name alone for one. */
export function guestGiftTitle(gift: GuestGift): string {
  return gift.quantity > 1 ? `${gift.quantity}x ${gift.title}` : gift.title;
}

/** Said on every guest while some gifts are hidden from the host, whoever gave one, so it gives nothing away. */
export function hiddenGiftsText(info: GuestGiftsInfo): string {
  if (!info.hiddenUntil) return "Gifts are hidden.";
  const day = new Date(`${info.hiddenUntil}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `Gifts are hidden until ${day}.`;
}
