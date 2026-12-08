// The phone app's RSVP form from before 2026-12-08, when a family was one
// guest with its people in a list. Every person is their own guest now
// (src/lib/households.ts), and the invitation's loader still sends a family
// this old way (`members`, `partySize`) for app builds that read it. The
// phone app's RSVP form uses these until it answers for each person itself;
// then this file goes. Nothing on the website uses it.
//
// The website, the server and the phone app share this file
// (@shared/household-legacy), so it imports only other shared files.

import { isEmail } from "./guest-input.ts";
import { firstName, isHousehold } from "./households.ts";
import { partyPersonLabel, type PartyPerson } from "./rsvp-party.ts";

export { isHousehold };

export interface HouseholdMember {
  /** Short and unique within the guest ("m1", "m2"), so a rename keeps their answer. */
  id: string;
  name: string;
  /** A child, counted in kids_count when they're going. */
  kid?: boolean;
  /** From the RSVP: true when going, false when not, missing before they answer. */
  going?: boolean;
  /**
   * Their own email address, for hosts only (src/lib/family-emails.ts). It's
   * saved in event_guest_emails, never in event_guests.members, so
   * storedMembers leaves it out.
   */
  email?: string;
}

/**
 * How many people a household can RSVP for: its people, or the host's own
 * limit for it when that's bigger. Without a household, partyLimitFor's rule.
 */
export function householdLimit(eventLimit: number, guestLimit: number | null | undefined, memberCount: number): number {
  if (memberCount >= 2) return Math.max(memberCount, guestLimit ?? memberCount);
  return guestLimit ?? eventLimit;
}

/** How many people besides its named ones a household can bring. */
export function extraSpots(limit: number, memberCount: number): number {
  return memberCount >= 2 ? Math.max(limit - memberCount, 0) : 0;
}

/** The people going, in the household's order. */
export function goingMembers(members: HouseholdMember[]): HouseholdMember[] {
  return members.filter((m) => m.going === true);
}

/**
 * The ids to start an RSVP form with: who said they're going, or everyone
 * when the household hasn't answered or answered no.
 */
export function initialGoing(members: HouseholdMember[]): string[] {
  const answered = members.some((m) => m.going === true);
  return members.filter((m) => !answered || m.going === true).map((m) => m.id);
}

/**
 * Who an RSVP form greets: a family by its first names, "Maria, Luis & Sofia",
 * or "everyone" when there are more than four. Anyone else by their name.
 */
export function legacyGreetingName(name: string, members: HouseholdMember[] | null | undefined): string {
  if (!members || !isHousehold(members)) return name;
  if (members.length > 4) return "everyone";
  const firsts = members.map((m) => firstName(m.name));
  return `${firsts.slice(0, -1).join(", ")} & ${firsts[firsts.length - 1]}`;
}

/**
 * Who's coming from a family, as the guest sees it after answering:
 * "Maria, Luis & Sofia", "Maria + 1 guest". Empty when nobody is.
 */
export function comingLine(members: HouseholdMember[], goingIds: readonly string[], partySize: number): string {
  const going = new Set(goingIds);
  const names = members.filter((m) => going.has(m.id)).map((m) => firstName(m.name));
  const others = Math.max(partySize - names.length, 0);
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}` : (names[0] ?? "");
  if (!others) return list;
  const extra = `${others} ${others === 1 ? "guest" : "guests"}`;
  return list ? `${list} + ${extra}` : extra;
}

/**
 * What's wrong with the addresses a guest gave the people they bring, or
 * null. `own` is the guest's own address, which already gets everything.
 * `base` is how many people come before the party, for naming them.
 */
export function partyEmailProblem(party: readonly PartyPerson[], own: string | null, base = 1): string | null {
  const mine = own?.trim().toLowerCase() || null;
  const seen = new Map<string, string>();
  for (const [i, person] of party.entries()) {
    if (!person.email) continue;
    const label = partyPersonLabel(person, i, base);
    if (!isEmail(person.email)) return `${label}'s email doesn't look right.`;
    if (person.email === mine) return `${label}'s email is the same as yours. Leave it empty: you'll get everything.`;
    const other = seen.get(person.email);
    if (other) return `${other} and ${label} have the same email.`;
    seen.set(person.email, label);
  }
  return null;
}

