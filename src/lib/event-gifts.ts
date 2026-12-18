// The Gifts tab of an event's host page: what it's called, what its note about
// gifts says about where guests see it, and when it offers a gift exchange.
// The phone app shares this file, so it only imports other shared files.

import { offersGiftExchange, usuallyHasGifts } from "./occasions.ts";

/** A linked list. `isRegistry` (src/lib/occasions.ts) is missing from older servers. */
interface GiftList {
  isRegistry?: boolean;
}

/**
 * The tab is "Registry" when every linked list is one: a baby or wedding
 * registry, or a list for a new home. With a wishlist, or no list yet, it's
 * "Gifts".
 */
export function giftsTabLabel(lists: readonly GiftList[]): "Registry" | "Gifts" {
  return lists.length > 0 && lists.every((list) => list.isRegistry) ? "Registry" : "Gifts";
}

/**
 * Where guests see the note about gifts. The invitation shows it above the
 * lists. An invitation email starts with gifts on when the occasion usually
 * has them or a list is linked (defaultSendContent in src/lib/event-sends.ts),
 * and never shows them when everyone gives everyone.
 */
export function giftNoteUse(event: { eventType: string; lists: readonly GiftList[]; everyoneGives: boolean }): string {
  const { eventType, lists, everyoneGives } = event;
  if (everyoneGives) return "Guests see this on the invitation, above everyone's wishlists.";
  if (lists.length > 0) {
    const noun = giftsTabLabel(lists) === "Registry" ? (lists.length > 1 ? "registries" : "registry") : lists.length > 1 ? "gift lists" : "gift list";
    return `Guests see this on the invitation, above the ${noun}, and in invitation emails.`;
  }
  return usuallyHasGifts(eventType)
    ? "Guests see this on the invitation and in invitation emails."
    : "Guests see this on the invitation.";
}

/** An example of a note, for an event that has none. "No gifts" would be odd under a linked list. */
export function giftNoteExample(lists: readonly GiftList[]): string {
  return lists.length > 0 ? "Like “Gifts are optional.”" : "Like “No gifts, please.”";
}

/**
 * Whether the Gifts tab offers to set up a gift exchange: the occasion suits
 * one (offersGiftExchange), and nobody has linked a list or been asked for
 * one. Any other event can still turn one on from its Settings tab.
 */
export function offersExchangeOnGiftsTab(event: {
  eventType: string;
  lists: number;
  listRequests: number;
  hasExchange: boolean;
}): boolean {
  return !event.hasExchange && event.lists === 0 && event.listRequests === 0 && offersGiftExchange(event.eventType);
}
