// What a guest is told about who sees their gift, in the gift dialogs and the
// emails that confirm it. A list's owner can hide gifts from themselves, and an event can hide
// them until the day after it (GiftVisibility in src/lib/gifts.ts), so "they
// will see it's from you" isn't always true. The phone app uses this file too,
// through its @shared/* path.

import { SECRET_GIVER_NAME, type GiftVisibility } from "./gifts.ts";

export interface GiftSight {
  /** How much the list's owner sees now. */
  visibility: GiftVisibility;
  /**
   * The event whose invitation the gift was given through, while its gifts
   * are still to be revealed. Null for a gift from the list's own link: that
   * guest may not be invited to the events the list is on, so nothing
   * they read names one.
   */
  eventTitle: string | null;
  /** A Secret Santa's gift: the owner never sees the giver's name. */
  secret: boolean;
}

/**
 * The sentence. `name` is from honoreeDisplayName. `paid` is a
 * gift of money: it goes straight to the owner, who can see the payment, so
 * it only says what Regibee shows them.
 */
export function giftSightText(name: string, sight: GiftSight, { paid = false } = {}): string {
  const until = sight.eventTitle ? `until the day after ${sight.eventTitle}` : null;
  if (sight.visibility === "gifted") {
    return `${name} can see the gift on the list, but not who it's from${until && !sight.secret ? ` ${until}` : ""}.`;
  }
  if (sight.visibility === "hidden") {
    const wait = paid
      ? `${name} won't see your gift on Regibee ${until ?? "yet"}.`
      : `It's a surprise for now. ${name} won't see your gift ${until ?? "yet"}.`;
    return sight.secret ? `${wait} It will say it's from ${SECRET_GIVER_NAME}, not you.` : wait;
  }
  return sight.secret ? `${name} will see it's from ${SECRET_GIVER_NAME}, not you.` : `${name} will see it's from you.`;
}

/**
 * The line on "Did you buy it?", before the guest has typed a message. It
 * says the owner isn't told yet. A message is typed on the next step, so it
 * says "any message you add". Null when the owner sees everything now: then
 * nothing is held back, and the next step says they'll see who it's from.
 */
export function giftNoticeText(name: string, sight: GiftSight): string | null {
  if (sight.visibility === "full") return null;
  const until = sight.eventTitle ? `until after ${sight.eventTitle}` : "for now";
  if (sight.visibility === "hidden") return `${name} won't get notified, or see any message you add, ${until}.`;
  // What's been gifted: the owner hears that it's taken, but not from whom, and not the message.
  return sight.secret
    ? `${name} will see it's been bought, but won't see any message you add ${until}.`
    : `${name} will see it's been bought, but won't see who it's from or any message you add ${until}.`;
}

/** The hint under the gift form's message field. Null when the owner sees it with the gift. */
export function messageSightText(name: string, sight: GiftSight): string | null {
  if (sight.visibility === "full") return null;
  return sight.eventTitle ? `${name} sees it after ${sight.eventTitle}.` : `${name} won't see it for now.`;
}

/** The least any of these lists shows its owner. An item's gifts are hidden if one of its lists hides them. */
export function leastVisible(levels: GiftVisibility[]): GiftVisibility {
  if (levels.includes("hidden")) return "hidden";
  return levels.includes("gifted") ? "gifted" : "full";
}
