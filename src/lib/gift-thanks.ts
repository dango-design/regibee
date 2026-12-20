// Thanking someone for a gift. A list's manager sends the giver a heart, with
// words if they like, from Gift Activity or the gift itself. The giver gets an
// email, and a push if they have the app, and sees it beside the gift on
// Saved → Given. Only the two of them and the list's other managers see it.
// Each gift gets one thank-you.
//
// The phone app shares this file, so it imports only other shared files.
// Sending is in src/lib/actions/gift-thanks.ts, and reading in
// src/lib/gift-thanks-server.ts.

export const MAX_THANKS_LENGTH = 1000;

/** A thank-you as pages show it. No account id leaves the server. */
export interface GiftThanks {
  /** Who sent it. */
  name: string;
  /** Null when they sent only a heart. */
  body: string | null;
  created_at: string;
  /** The viewer sent it. */
  mine: boolean;
}

/** The parts of a gift that say whether its giver can be thanked. */
export interface ThankableGift {
  status: string;
  buyer_email: string | null;
  /** A Secret Santa's gift: the managers don't know who gave it. */
  hide_giver?: boolean | null;
}

/**
 * Whether a manager can thank the giver: for a gift that was given, with an
 * email. Not for a reservation, since it may still run out, and not for a
 * Secret Santa, whose name the managers don't know. A gift a manager marked
 * counts when they typed the giver's email: the thank-you is the only email
 * that person ever gets about it, and only when a manager sends one.
 */
export function canThankGift(gift: ThankableGift): boolean {
  return gift.status === "purchased" && Boolean(gift.buyer_email?.trim()) && !gift.hide_giver;
}

/** The words as typed, cleaned up. Null sends only the heart. */
export function cleanThanks(value: unknown): { body: string | null } | { error: string } {
  const body = typeof value === "string" ? value.trim().replace(/\n{3,}/g, "\n\n") : "";
  if (body.length > MAX_THANKS_LENGTH) return { error: `Keep it under ${MAX_THANKS_LENGTH} characters.` };
  return { body: body || null };
}

/** "You said thanks" or "Maya said thanks". */
export function thanksLine(thanks: Pick<GiftThanks, "name" | "mine">): string {
  return `${thanks.mine ? "You" : thanks.name} said thanks`;
}

/** The thank-you email's subject, and the push's title. */
export function thanksSubject(name: string, giftTitle: string): string {
  return `${name} says thank you for “${giftTitle}”`;
}
