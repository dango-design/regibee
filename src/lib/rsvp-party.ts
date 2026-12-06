// Who's coming, by name. The RSVP form lists everyone coming, one card each:
// the guest (or, for a family, its people who are going), then anyone else
// they bring. The others are saved in event_guests.party
// (supabase/migrations/20261206101350_rsvp_party.sql), each with a name the
// guest may leave empty and whether they're a kid.
//
// party_size and kids_count still hold the totals: the guest or the family's
// people going, plus the party. Answers asked "for each person" follow the
// same order (src/lib/rsvp-questions.ts).
//
// The website, the server and the phone app all use these rules. No imports,
// so the phone app can share it (@shared/rsvp-party) and its tests run on
// plain Node.

export interface PartyPerson {
  /** Empty when the guest didn't give a name. */
  name: string;
  /** Counted in kids_count. */
  kid?: boolean;
}

export const MAX_PARTY_NAME_LENGTH = 100;
/** The most people one RSVP can bring, as MAX_PARTY_SIZE_LIMIT in src/lib/events.ts. */
const MAX_PARTY = 20;

/** The party a form sent, trimmed and checked, at most `max` people. Null when it sent none. */
export function cleanParty(raw: unknown, max = MAX_PARTY): PartyPerson[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.slice(0, Math.max(Math.min(max, MAX_PARTY), 0)).map((item) => {
    const name = typeof item?.name === "string" ? item.name.trim().slice(0, MAX_PARTY_NAME_LENGTH) : "";
    return item?.kid === true ? { name, kid: true } : { name };
  });
}

/** Reads a party saved on a guest. */
export function storedParty(raw: unknown): PartyPerson[] {
  return cleanParty(raw) ?? [];
}

/** How many of the party are kids. */
export function partyKids(party: readonly PartyPerson[]): number {
  return party.filter((p) => p.kid).length;
}

/**
 * The party to start an RSVP form with. `base` is how many people come
 * before it: 1 for a guest, or the family's people going. A guest who
 * answered before parties were saved, or from an older phone app, has only
 * their totals: their plus-ones' names come from the old names question, and
 * the kids are taken to be the last people they bring.
 */
export function initialParty({
  party,
  partySize,
  kidsCount,
  base,
  plusOneNames = [],
}: {
  party: unknown;
  partySize: number;
  kidsCount: number;
  base: number;
  plusOneNames?: readonly string[];
}): PartyPerson[] {
  const others = Math.max(partySize - base, 0);
  if (Array.isArray(party)) return storedParty(party).slice(0, others);
  const kids = Math.min(Math.max(kidsCount, 0), others);
  return Array.from({ length: others }, (_, i) => ({
    name: plusOneNames[i]?.trim() ?? "",
    ...(i >= others - kids ? { kid: true } : {}),
  }));
}

/** The party's names, for naming each person's answers. An empty name stays empty. */
export function partyNames(party: readonly PartyPerson[]): string[] {
  return party.map((p) => p.name);
}

/** A person the guest brings, as the form shows them: their name, or "Guest 2". */
export function partyPersonLabel(person: PartyPerson, index: number, base: number): string {
  return person.name.trim() || `Guest ${base + index + 1}`;
}

/** The people brought, as a line under an answered RSVP: "With Sam Ortiz, Leo and 1 more". Empty with nobody named. */
export function partyLine(party: readonly PartyPerson[]): string {
  const names = party.map((p) => p.name.trim()).filter(Boolean);
  if (names.length === 0) return "";
  const unnamed = party.length - names.length;
  const parts = unnamed > 0 ? [...names, `${unnamed} more`] : names;
  return `With ${parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`}`;
}
