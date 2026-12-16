// Reading the guests a host types or pastes into an event's guest list, or a
// group. The website and the phone app share it, through src/lib/events.ts.
// It imports only households.ts and text-invites.ts, which import nothing, so
// `npm test` can run guest-input.test.ts on it.

import { householdName, parseHouseholdName, type MemberInput } from "./households.ts";
import { cleanPhone } from "./text-invites.ts";

const EMAIL_PATTERN = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/;

export function isEmail(value: string): boolean {
  return value.length <= 254 && EMAIL_PATTERN.test(value);
}

export interface ParsedGuest {
  name: string;
  email: string | null;
  /** For texting them their link. Left out when there's none. A family's goes to its first person. */
  phone?: string;
  /**
   * A family's people (src/lib/households.ts), each of whom becomes a guest.
   * Read from a name like "Maria & Luis Garcia", or typed by the host.
   */
  members?: MemberInput[];
}

/** The people a name names, as members, or nothing for one person. */
function membersIn(name: string): MemberInput[] | undefined {
  const people = parseHouseholdName(name);
  return people.length >= 2 ? people.map((person) => ({ name: person })) : undefined;
}

// A run of digits with the marks people put in phone numbers, between spaces,
// commas or tabs. cleanPhone then checks how many digits it has.
const PHONE_PATTERN = /(^|[\s,;"'])(\+?[(\d][\d ().-]{5,}\d)(?=$|[\s,;"'])/g;

/** Takes the phone numbers out of a pasted line. The first one is the guest's. */
function takePhone(line: string): { phone: string | null; rest: string } {
  let phone: string | null = null;
  const rest = line.replace(PHONE_PATTERN, (match, before: string, typed: string) => {
    const cleaned = cleanPhone(typed);
    if (!cleaned || cleaned === "invalid") return match;
    phone ??= cleaned;
    return before;
  });
  return { phone, rest: phone ? rest.replace(/^[\s,;]+|[\s,;]+$/g, "") : line };
}

/**
 * Reads a pasted guest list, one guest per line. Understands the ways people
 * copy addresses: "Glinda Upland <glinda@example.com>", "Glinda, glinda@…",
 * a tab between them (from a spreadsheet), or a name or an address alone.
 * A name like "Maria & Luis Garcia" is a family of two: a guest each.
 * With `phones`, a phone number on the line is the guest's, wherever it is.
 * A group keeps no phone numbers, so it doesn't ask for them.
 * Lines it can't make sense of come back in `skipped`.
 */
export function parseGuestList(text: string, { phones = false }: { phones?: boolean } = {}): { guests: ParsedGuest[]; skipped: string[] } {
  const guests: ParsedGuest[] = [];
  const skipped: string[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const typed = rawLine.trim();
    if (!typed) continue;
    const { phone, rest: line } = phones ? takePhone(typed) : { phone: null, rest: typed };

    const angle = line.match(/^(.*?)<\s*([^>]+?)\s*>\s*$/);
    let name: string;
    let email: string | null = null;
    if (angle) {
      name = angle[1].replace(/^["'\s]+|["',\s]+$/g, "");
      email = angle[2];
    } else {
      const found = line.match(/[^\s,;<>"]+@[^\s,;<>"]+/);
      if (found) {
        email = found[0];
        name = line.replace(found[0], "").replace(/^[\s,;\t"']+|[\s,;\t"']+$/g, "");
      } else {
        name = line.replace(/[\t,;]+/g, " ").trim();
      }
    }

    // Columns copied from a spreadsheet keep a tab between the first and
    // last name. Saved that way, it shows as a wide gap, or none in the app.
    name = name.replace(/\s+/g, " ").trim();

    if (email && !isEmail(email)) {
      skipped.push(typed);
      continue;
    }
    // An address alone: use the part before the @ until the host names them.
    if (!name && email) name = email.split("@")[0];
    if (!name || name.length > 100) {
      skipped.push(typed);
      continue;
    }
    const members = membersIn(name);
    guests.push({ name, email: email ? email.toLowerCase() : null, ...(phone ? { phone } : {}), ...(members ? { members } : {}) });
  }
  return { guests, skipped };
}

/** One row of the add guests form, as typed. */
export interface GuestRow {
  name: string;
  email: string;
  /** Only on an event's form. A group keeps no phone numbers. */
  phone?: string;
  /**
   * The people the host listed for this invitation, or null to read them
   * from the name ("Maria & Luis Garcia").
   */
  members?: MemberInput[] | null;
}

export type GuestRowsResult =
  | { guests: ParsedGuest[]; error: null }
  | { guests: null; error: string; row: number; field: GuestRowField };

/** A field on a row that can need fixing. */
export type GuestRowField = "name" | "email" | "phone";

/**
 * Reads the add guests form, where a host types a name and an optional email
 * and phone number on each row. Rows left blank are skipped. Every other row
 * needs a name, and an email or a phone number has to look like one. On the first problem it says which row
 * (counting from 0) and which field, so the form can point at it. A row with
 * two or more people listed, or a name that names them, is a family: a
 * guest each.
 */
export function readGuestRows(rows: GuestRow[]): GuestRowsResult {
  const guests: ParsedGuest[] = [];
  for (const [row, typed] of rows.entries()) {
    const members = rowMembers(typed);
    // A family with no name of its own is named after its people.
    const name = typed.name.trim() || (members ? householdName(members) : "");
    const email = typed.email.trim();
    const phone = cleanPhone(typed.phone);
    if (!name && !email && !phone) continue;
    if (!name) {
      const error = rows.length > 1 ? "Add a name for each guest." : "Add the guest's name.";
      return { guests: null, error, row, field: "name" };
    }
    if (email && !isEmail(email)) {
      return { guests: null, error: "That email address doesn't look right.", row, field: "email" };
    }
    if (phone === "invalid") {
      return { guests: null, error: "That phone number doesn't look right.", row, field: "phone" };
    }
    guests.push({ name, email: email ? email.toLowerCase() : null, ...(phone ? { phone } : {}), ...(members ? { members } : {}) });
  }
  if (guests.length === 0) return { guests: null, error: "Add the guest's name.", row: 0, field: "name" };
  return { guests, error: null };
}

/** The people on a row's invitation: the ones the host listed, or the ones its name names. */
export function rowMembers(row: GuestRow): MemberInput[] | undefined {
  if (row.members) {
    const listed = row.members
      .map((m) => ({ ...m, name: m.name.trim() }))
      .filter((m) => m.name);
    return listed.length >= 2 ? listed : undefined;
  }
  return membersIn(row.name.trim());
}

/** How many rows of the add guests form have something typed in them. */
export function filledGuestRows(rows: GuestRow[]): number {
  return rows.filter(
    (row) => row.name.trim() || row.email.trim() || row.phone?.trim() || (row.members ?? []).some((m) => m.name.trim()),
  ).length;
}
