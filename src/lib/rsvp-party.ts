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
// A person brought can have their own email address, which the guest gives
// on the form. It gets a copy of every email the guest gets, like a family
// person's own address (src/lib/family-emails.ts). The addresses are kept in
// event_guest_emails, with member ids "p0", "p1", … by place in the party,
// never in event_guests.party: that column is read with select("*") in
// places that serve guests. Only the guest's own form and the host's page
// get them back.
//
// The website, the server and the phone app all use these rules. No imports,
// so the phone app can share it (@shared/rsvp-party) and its tests run on
// plain Node.

export interface PartyPerson {
  /** Empty when the guest didn't give a name. */
  name: string;
  /** Counted in kids_count. */
  kid?: boolean;
  /**
   * Their own email address, for a copy of every email the guest gets. Only
   * on the guest's own form and the host's page. Never saved in
   * event_guests.party (partyToSave).
   */
  email?: string;
}

export const MAX_PARTY_NAME_LENGTH = 100;
const MAX_EMAIL_LENGTH = 254;
/** The most people one RSVP can bring, as MAX_PARTY_SIZE_LIMIT in src/lib/events.ts. */
const MAX_PARTY = 20;

/** The party a form sent, trimmed and checked, at most `max` people. Null when it sent none. */
export function cleanParty(raw: unknown, max = MAX_PARTY): PartyPerson[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.slice(0, Math.max(Math.min(max, MAX_PARTY), 0)).map((item) => {
    const name = typeof item?.name === "string" ? item.name.trim().slice(0, MAX_PARTY_NAME_LENGTH) : "";
    const email = typeof item?.email === "string" ? item.email.trim().toLowerCase().slice(0, MAX_EMAIL_LENGTH) : "";
    return { name, ...(item?.kid === true ? { kid: true } : {}), ...(email ? { email } : {}) };
  });
}

/** The party as event_guests.party keeps it: names and kids, never addresses. */
export function partyToSave(party: readonly PartyPerson[]): PartyPerson[] {
  return party.map(({ email: _email, ...person }) => person);
}

/** The id of the person at `index` in the party, as event_guest_emails names them. */
export function partyMemberId(index: number): string {
  return `p${index}`;
}

/** Whether an event_guest_emails member id is a person brought ("p0"), not a family's person ("m1"). */
export function isPartyMemberId(id: string): boolean {
  return /^p[0-9]+$/.test(id);
}

/** The party with each person's own address from `rows`, matched by place. */
export function partyWithEmails<P extends PartyPerson>(
  party: readonly P[],
  rows: readonly { member_id: string; email: string }[],
): P[] {
  const byId = new Map(rows.filter((row) => isPartyMemberId(row.member_id)).map((row) => [row.member_id, row.email]));
  return party.map((person, i) => {
    const { email: _email, ...rest } = person;
    const email = byId.get(partyMemberId(i));
    return (email ? { ...rest, email } : rest) as P;
  });
}

/** How many of the party have their own address. */
export function partyEmailCount(party: readonly PartyPerson[]): number {
  return party.filter((p) => p.email).length;
}

/** The party's own addresses as one line, for hosts: "Sam Ortiz: sam@example.com · Guest 3: leo@example.com", or "". */
export function partyEmailsLine(party: readonly PartyPerson[], base = 1): string {
  return party
    .map((p, i) => (p.email ? `${partyPersonLabel(p, i, base)}: ${p.email}` : ""))
    .filter(Boolean)
    .join(" · ");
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
