// How many people one RSVP can count, and the choices a host picks from: the
// event form's "People per RSVP", and one guest's own limit in the guest
// dialog and the app's guest screen. Re-exported from events.ts.
//
// No imports but types, so the phone app can share it
// (@shared/party-limits, through @shared/events) and its tests run on plain Node.

import type { RsvpStatus } from "./events";

/** Most people one RSVP can count. Matches the check on events.max_party_size. */
export const MAX_PARTY_SIZE_LIMIT = 20;

/** "1 person" or "3 people", for a party limit. */
export function peopleCount(count: number): string {
  return count === 1 ? "1 person" : `${count} people`;
}

/**
 * A host limits each RSVP to 1 to this many people, or sets no limit, for the
 * whole event or for one guest. No limit saves MAX_PARTY_SIZE_LIMIT, the most
 * one RSVP can count.
 */
export const MAX_PARTY_CHOICE = 9;

/** A party limit in words: "4 people", or "No limit". */
export function partyLimitText(limit: number): string {
  return limit >= MAX_PARTY_SIZE_LIMIT ? "No limit" : peopleCount(limit);
}

/**
 * The limits a host picks from: 1 to MAX_PARTY_CHOICE, then no limit. A limit
 * saved before these were the choices, such as 12, stays one of them, so
 * opening the form doesn't change it.
 */
export function partyLimitChoices(saved?: number | null): number[] {
  const choices = [...Array.from({ length: MAX_PARTY_CHOICE }, (_, i) => i + 1), MAX_PARTY_SIZE_LIMIT];
  if (saved && !choices.includes(saved)) choices.splice(-1, 0, saved);
  return choices;
}

/**
 * The choices for one guest's "People per RSVP", in the host's guest dialog
 * and the app's guest screen: the event's limit first (`limit: null`), then
 * the same choices as the event form. When the event has no limit, its own
 * choice already says so, so "No limit" is left out unless the guest has it.
 */
export function guestPartyLimitOptions(
  eventLimit: number,
  saved: number | null | undefined,
): { limit: number | null; label: string }[] {
  return [
    { limit: null, label: `${partyLimitText(eventLimit)} (event's limit)` },
    ...partyLimitChoices(saved)
      .filter((limit) => limit < MAX_PARTY_SIZE_LIMIT || eventLimit < MAX_PARTY_SIZE_LIMIT || saved === limit)
      .map((limit) => ({ limit, label: partyLimitText(limit) })),
  ];
}

/**
 * A guest's own party limit on their row in the guest list, or null when they
 * use the event's. Null for someone in a family too: an RSVP that adds people
 * saves the event's limit on the family (submitRsvp), so it isn't always one
 * the host set, and it counts the whole family. Edit family shows it.
 */
export function guestPartyLimitNote(saved: number | null | undefined, inFamily: boolean): string | null {
  if (!saved || inFamily) return null;
  return saved >= MAX_PARTY_SIZE_LIMIT ? "No limit per RSVP" : `${peopleCount(saved)} per RSVP`;
}

/**
 * The answers a host can set for a guest, in the order the guest dialog and
 * the app's guest screen show them. A waitlisted guest also has "Waitlist",
 * so the host can see it and move them to going.
 */
export function hostRsvpChoices(current: RsvpStatus): RsvpStatus[] {
  return ["yes", "maybe", "no", "pending", ...(current === "waitlist" ? (["waitlist"] as const) : [])];
}
