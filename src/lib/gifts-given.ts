// Saved → Given: the gifts someone has given, on any list. A guest gives
// without an account, so a gift has no account id: it's matched by the email
// the guest typed (`purchases.buyer_email`) to the account's confirmed email,
// as invitations are (listInvitedEventsForUser in src/lib/events-server.ts).
// The loader is src/lib/gifts-given-server.ts.
//
// It imports only shared files, so the phone app can share it.

import type { GiftThanks } from "./gift-thanks.ts";
import { formatAmount } from "./money.ts";

/** The columns of `purchases` these rules read. */
export interface GivenPurchaseRow {
  id: string;
  buyer_email: string | null;
  status: string;
  reserved_until: string | null;
  /** Set when a list's manager recorded the gift. The giver never gave Regibee their address. */
  recorded_by: string | null;
}

/** Emails are saved as the guest typed them, so they're compared without case. */
export function sameEmail(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Whether a saved gift shows on the giver's Given page: one they gave with
 * this email, that's still theirs. A released gift, and a reservation whose
 * time ran out, aren't. A gift a manager recorded isn't either: the manager
 * typed the email, so it never came from its owner.
 */
export function isGiftGivenBy(row: GivenPurchaseRow, email: string, now = Date.now()): boolean {
  if (row.recorded_by) return false;
  if (!sameEmail(row.buyer_email, email)) return false;
  if (row.status === "cancelled") return false;
  if (row.status === "reserved" && row.reserved_until && new Date(row.reserved_until).getTime() <= now) return false;
  return true;
}

/**
 * A `like` pattern that matches the email and nothing else, for the database
 * to narrow the rows before isGiftGivenBy checks each one. PostgREST also
 * reads `*` as a wildcard, which can't be escaped, so this may match a little
 * more than the email: never use it without that check.
 */
export function emailLikePattern(email: string): string {
  return email.trim().replace(/[\\%_]/g, (char) => `\\${char}`);
}

export interface GivenGift {
  /** The purchase's id, or the group gift's. */
  id: string;
  kind: "item" | "fund" | "group";
  title: string;
  imageUrl: string | null;
  quantity: number;
  /** What a gift to a fund, or a chip-in to a group gift, was for. */
  amount: number | null;
  /** Reserved and not bought yet: held until `reservedUntil`. */
  reservedUntil: string | null;
  /** The owners already bought the item, and the guest covered it. */
  covered: boolean;
  /** A group gift: whether the viewer started it or chipped in. */
  groupRole: "organizer" | "pledger" | null;
  /**
   * Where the card goes: a group gift's page, or the gift's item on its list.
   * Null on a list that's private now.
   */
  href: string | null;
  createdAt: string;
  /** What the viewer wrote with it. Missing from older servers' answers, like `thanks`. */
  message?: string | null;
  /** The thank-you its owners sent. A group gift's goes to everyone in it. */
  thanks?: GiftThanks | null;
}

export interface GivenList {
  id: string;
  title: string;
  /** The list's page, or null for a list that's private now. */
  href: string | null;
  gifts: GivenGift[];
}

/** What the Given page loads (loadGiftsGiven in src/lib/gifts-given-server.ts). */
export interface GiftsGivenData {
  /** The confirmed email gifts are matched by, or null before it's confirmed. */
  email: string | null;
  lists: GivenList[];
}

export const GIFTS_GIVEN_INTRO = "Gifts you've given on Regibee.";

/** The empty page's line. Gifts are matched by email, so it says which one. */
export function givenEmptyMessage(email: string | null): string {
  return email
    ? `Gifts you give with ${email} show here.`
    : "Confirm your email address, and the gifts you give with it show here.";
}

/** Lists with the newest gift first, and each list's gifts newest first. */
export function sortGivenLists(lists: GivenList[]): GivenList[] {
  const byNewest = (a: GivenGift, b: GivenGift) => b.createdAt.localeCompare(a.createdAt);
  return lists
    .filter((list) => list.gifts.length > 0)
    .map((list) => ({ ...list, gifts: [...list.gifts].sort(byNewest) }))
    .sort((a, b) => b.gifts[0].createdAt.localeCompare(a.gifts[0].createdAt));
}

/** The short line under a gift's name, such as "2 of them" or "$50". */
export function givenGiftLine(gift: Pick<GivenGift, "kind" | "quantity" | "amount" | "covered" | "groupRole">): string | null {
  if (gift.kind === "group") {
    if (gift.groupRole === "organizer") return "You started this group gift";
    return gift.amount ? `You chipped in ${formatAmount(gift.amount)}` : "You chipped in";
  }
  if (gift.kind === "fund") return gift.amount ? `You gave ${formatAmount(gift.amount)}` : null;
  const count = gift.quantity > 1 ? `${gift.quantity} of them` : null;
  if (gift.covered) return count ? `You covered ${count}` : "You covered it";
  return count;
}
