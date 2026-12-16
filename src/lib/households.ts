// Families: guests who can answer for each other. The screens call it a
// family; the code calls it a household.
//
// Every person is their own guest (event_guests row): their own link, email
// address, RSVP, answers and tags. Guests who share a `household_id` are one
// family, and any of them can answer for all of them from their own link. A
// guest on their own has no household_id. Someone a guest adds on the RSVP
// form becomes a guest in their family, named "Maria's guest" until someone
// gives a name (`unnamed`).
//
// - The host makes a family by typing "Maria & Luis Garcia" (parseHouseholdName),
//   with "Add a family", by adding someone to a guest's family, or by combining
//   guests they already added (planCombine).
// - A family can be as big as its people, or the host's own limit for it when
//   that's bigger (familyLimit). A guest on their own can bring up to the
//   event's limit, which makes them a family.
// - Saved groups keep families the same way (group_members.household_id).
//
// Before 2026-12-08 a family was one row with its people in `members` and
// the people a guest brought in `party`. src/lib/household-split.ts turns
// those into rows; storedMembers below reads the old list for it.
//
// The website, the server and the phone app all use these rules. No imports,
// so the phone app can share it (@shared/households) and its tests run on
// plain Node.

/** The most people one family can have. */
export const MAX_FAMILY = 20;
export const MAX_PERSON_NAME_LENGTH = 100;

/**
 * A person's name as typed or pasted, on one line. A tab from a spreadsheet,
 * a line break or a run of spaces becomes one space: a tab shows as a wide gap
 * in a text field on the website and as no gap at all in the phone app.
 * Every place that saves a guest's or a group member's name reads it with this.
 */
export function cleanPersonName(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, MAX_PERSON_NAME_LENGTH).trim() : "";
}

/**
 * A person typed into a form for a new family: in Add guests, a pasted list
 * or a group. The server makes each one a guest in the family.
 */
export interface MemberInput {
  /** The guest's id, when the person is already on the list. */
  id?: string;
  name: string;
  kid?: boolean;
  /** Their own email address, or empty for none. */
  email?: string | null;
}

/** What these rules need of a guest (or a group's person). */
export interface HouseholdRow {
  id: string;
  household_id?: string | null;
  /** The person's place in their family, from 0. Null goes after the rest, in list order. */
  household_position?: number | null;
}

/** The family a guest is in: its household_id, or the guest's own id when alone. */
export function householdKey(row: HouseholdRow): string {
  return row.household_id ?? row.id;
}

/**
 * A family's people in the host's order: each person's household_position,
 * then the people with none in list order.
 */
export function inFamilyOrder<R extends HouseholdRow>(family: readonly R[]): R[] {
  const place = (r: R) => (typeof r.household_position === "number" ? r.household_position : Number.MAX_SAFE_INTEGER);
  return family
    .map((row, index) => ({ row, index }))
    .sort((a, b) => place(a.row) - place(b.row) || a.index - b.index)
    .map(({ row }) => row);
}

/** The guests in the same family as `row`, itself included, in the family's order. */
export function familyOf<R extends HouseholdRow>(row: R, rows: readonly R[]): R[] {
  const key = householdKey(row);
  const family = rows.filter((r) => householdKey(r) === key);
  return family.length > 0 ? inFamilyOrder(family) : [row];
}

/** Whether a guest has anyone else in their family. */
export function inFamily(row: HouseholdRow, rows: readonly HouseholdRow[]): boolean {
  const key = householdKey(row);
  return rows.some((r) => r.id !== row.id && householdKey(r) === key);
}

/**
 * The guests as families, in the order each family first appears, each in
 * the family's order. A guest on their own is a family of one.
 */
export function byHousehold<R extends HouseholdRow>(rows: readonly R[]): R[][] {
  const families = new Map<string, R[]>();
  for (const row of rows) {
    const key = householdKey(row);
    const family = families.get(key);
    if (family) family.push(row);
    else families.set(key, [row]);
  }
  return [...families.values()].map(inFamilyOrder);
}

/**
 * The positions to save for a family's people in a new order: each id's
 * place, from 0. Ids not in the family are left out, and the family's people
 * missing from `order` go after the rest, in their current order.
 */
export function familyPositions<R extends HouseholdRow>(family: readonly R[], order: readonly string[]): { id: string; position: number }[] {
  const ids = new Set(family.map((r) => r.id));
  const listed = [...new Set(order)].filter((id) => ids.has(id));
  const rest = inFamilyOrder(family)
    .map((r) => r.id)
    .filter((id) => !listed.includes(id));
  return [...listed, ...rest].map((id, position) => ({ id, position }));
}

/**
 * The guests with each family's people together, at the place its first
 * person had. Sorting a list and keeping families together is this after
 * the sort.
 */
export function familiesTogether<R extends HouseholdRow>(rows: readonly R[]): R[] {
  return byHousehold(rows).flat();
}

// ── Names ────────────────────────────────────────────────────

const JOINERS = /\s*(?:&|\+|,|\band\b)\s*/i;

/**
 * The people in a name a host typed, when it names more than one:
 * "Maria & Luis Garcia" is Maria Garcia and Luis Garcia, "Ana and Tom Lee,
 * and Sam" is three people, "Mom & Dad" is two. A family name only at the end
 * goes on each first name. A single name ("The Garcias") comes back empty.
 */
export function parseHouseholdName(name: string): string[] {
  const parts = name
    .split(JOINERS)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 2 || parts.length > MAX_FAMILY) return [];
  const last = parts[parts.length - 1].split(/\s+/);
  const firstNamesOnly = parts.slice(0, -1).every((part) => !/\s/.test(part));
  if (last.length >= 2 && firstNamesOnly) {
    const surname = last[last.length - 1];
    return parts.map((part, i) => (i === parts.length - 1 ? part : `${part} ${surname}`));
  }
  return parts;
}

export const MAX_FAMILY_NAME_LENGTH = 100;

/**
 * A family's name: the one the host gave it (`household_name`, the same on
 * everyone in it), or else one made from its people, in the family's order.
 * Two people are their first names, "Maria & Luis". Three or more are the
 * first person and family, "Maria Garcia & family". People added without a
 * name are left out.
 */
export function householdName(people: { name: string; unnamed?: boolean | null; household_name?: string | null }[]): string {
  const given = people.find((p) => p.household_name?.trim())?.household_name?.trim();
  if (given) return given.slice(0, MAX_FAMILY_NAME_LENGTH);
  return defaultHouseholdName(people);
}

/** The name a family has when the host hasn't given it one (householdName). */
export function defaultHouseholdName(people: { name: string; unnamed?: boolean | null }[]): string {
  const names = people
    .filter((p) => !p.unnamed)
    .map((p) => p.name.trim())
    .filter(Boolean);
  if (names.length === 0) return people[0]?.name.trim() ?? "";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${firstName(names[0])} & ${firstName(names[1])}`.slice(0, MAX_FAMILY_NAME_LENGTH);
  return `${names[0]} & family`.slice(0, MAX_FAMILY_NAME_LENGTH);
}

/** A family name a host typed: trimmed, or null for none (the name made from its people). */
export function cleanHouseholdName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ").slice(0, MAX_FAMILY_NAME_LENGTH);
  return name || null;
}

/** First names only, for short lists: "Maria Garcia" is "Maria". */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** The name of someone a guest added without one: "Maria's guest". */
export function unnamedGuestName(addedBy: string): string {
  const first = firstName(addedBy) || "A";
  return `${first.endsWith("s") ? `${first}'` : `${first}'s`} guest`.slice(0, MAX_PERSON_NAME_LENGTH);
}

/** Names as a short list: "Maria", "Maria & Luis", "Maria, Luis & Sofia". */
export function namesList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;
}

/**
 * Who an RSVP form or an email greets: a family by its first names, "Maria,
 * Luis & Sofia", or "everyone" when there are more than four. People added
 * without a name are left out.
 */
export function greetingName(people: { name: string; unnamed?: boolean | null }[]): string {
  const named = people.filter((p) => !p.unnamed);
  if (named.length === 0) return people[0]?.name ?? "";
  if (named.length === 1) return named[0].name;
  if (named.length > 4) return "everyone";
  return namesList(named.map((p) => firstName(p.name)));
}

// ── Limits ───────────────────────────────────────────────────

/**
 * How many people a family can have after an RSVP: its people, or the host's
 * own limit for it when that's bigger. A guest on their own uses their own
 * limit, or else the event's.
 */
export function familyLimit(eventLimit: number, ownLimit: number | null | undefined, count: number): number {
  const cap = (n: number) => Math.min(Math.max(n, 1), MAX_FAMILY);
  if (count >= 2) return cap(Math.max(count, ownLimit ?? count));
  return cap(ownLimit ?? eventLimit);
}

/** How many more people a family can add on the RSVP form. */
export function roomToAdd(limit: number, count: number): number {
  return Math.max(limit - count, 0);
}

/**
 * The RSVP form's send button: "Send RSVP" for one person, "Send RSVPs for 3
 * people" when the guest answers for others too. Everyone on the form gets
 * their own RSVP, whether they're going or not.
 */
export function sendRsvpLabel(people: number): string {
  return people > 1 ? `Send RSVPs for ${people} people` : "Send RSVP";
}

// ── Combining guests into a family ───────────────────────────

/** A guest as combining needs them. */
export interface CombinableGuest extends HouseholdRow {
  name: string;
  rsvp_status: string;
}

export type CombinePlan =
  | {
      error: null;
      /** The family they all join: one they're already in, or the first guest's own id. */
      householdId: string;
      /** Every guest in it, the families they were already in included. */
      ids: string[];
    }
  | { error: string };

/**
 * Plans one family out of guests a host picked. Each keeps their own link,
 * answer, address and tags; they only become able to answer for each other.
 * A guest already in a family brings their family along.
 */
export function planCombine(picked: CombinableGuest[], all: readonly CombinableGuest[]): CombinePlan {
  if (picked.length < 2) return { error: "Pick two or more guests to combine." };
  if (picked.some((g) => g.rsvp_status === "requested" || g.rsvp_status === "declined")) {
    return { error: "Approve or decline requests to join before combining them." };
  }
  const keys = new Set(picked.map(householdKey));
  const everyone = all.filter((g) => keys.has(householdKey(g)));
  const ids = [...new Set([...picked.map((g) => g.id), ...everyone.map((g) => g.id)])];
  if (ids.length > MAX_FAMILY) return { error: `A family can have up to ${MAX_FAMILY} people.` };
  if (keys.size === 1 && picked.every((g) => g.household_id)) return { error: "They're already one family." };
  const existing = picked.find((g) => g.household_id)?.household_id;
  return { error: null, householdId: existing ?? picked[0].id, ids };
}

// ── Before 2026-12-08: a family's people in one row ──────────

/** A person in the old `members` list. Only src/lib/household-split.ts reads these. */
export interface LegacyMember {
  id: string;
  name: string;
  kid?: boolean;
  going?: boolean;
}

/** Reads the old `members` list saved on a guest, skipping anything that doesn't fit. */
export function storedMembers(raw: unknown): LegacyMember[] {
  if (!Array.isArray(raw)) return [];
  const members: LegacyMember[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { id, name, kid, going } = item as Record<string, unknown>;
    if (typeof id !== "string" || !/^m\d{1,4}$/.test(id) || ids.has(id)) continue;
    if (typeof name !== "string" || !name.trim()) continue;
    ids.add(id);
    members.push({
      id,
      name: name.trim().slice(0, MAX_PERSON_NAME_LENGTH),
      ...(kid === true ? { kid: true } : {}),
      ...(typeof going === "boolean" ? { going } : {}),
    });
  }
  return members.slice(0, 12);
}

/** Whether an old `members` list made the guest a family: two or more people. */
export function isHousehold(members: readonly unknown[] | null | undefined): boolean {
  return Array.isArray(members) && members.length >= 2;
}

// ── Reaching a family by email ───────────────────────────────

/** One email: the address it goes to, and everyone in the family it's for. */
export interface FamilyReach<G> {
  /** The guest whose address and link the email uses. */
  to: G;
  /** The people it's for, `to` among them only when `to` was picked. */
  covers: G[];
}

/**
 * Who emails to some guests reach. A guest Regibee can email gets their own,
 * with their own link. A guest it can't, like a kid with no address, is
 * reached through every person in their family it can email: that person's
 * email names them, and its link answers for them too. A family member
 * picked as well gets one email for both. `all` is every guest on the event,
 * so a family's other people can be found; `emailable` says whether Regibee
 * still emails a guest's address.
 */
export function reachFamilies<G extends HouseholdRow>(
  picked: readonly G[],
  all: readonly G[],
  emailable: (guest: G) => boolean,
): { reached: FamilyReach<G>[]; unreached: G[] } {
  const byTo = new Map<string, FamilyReach<G>>();
  const unreached: G[] = [];
  const add = (to: G, person: G) => {
    const reach = byTo.get(to.id) ?? { to, covers: [] };
    if (!reach.covers.some((c) => c.id === person.id)) reach.covers.push(person);
    byTo.set(to.id, reach);
  };
  for (const guest of picked) {
    if (emailable(guest)) {
      add(guest, guest);
      continue;
    }
    const through = familyOf(guest, all).filter((g) => g.id !== guest.id && emailable(g));
    if (through.length === 0) unreached.push(guest);
    for (const to of through) add(to, guest);
  }
  return { reached: [...byTo.values()], unreached };
}

/**
 * The name an email to `reach` greets: the person it goes to and the others
 * it's for, "Maria & Sofia".
 */
export function reachGreeting<G extends { id: string; name: string; unnamed?: boolean | null }>(reach: FamilyReach<G>): string {
  const people = [reach.to, ...reach.covers.filter((c) => c.id !== reach.to.id)];
  return greetingName(people);
}

/** Every guest some emails reach, for marking them sent. */
export function reachedIds<G extends { id: string }>(reached: readonly FamilyReach<G>[]): string[] {
  return [...new Set(reached.flatMap((r) => r.covers.map((c) => c.id)))];
}

/**
 * The choices for how many more people a family can add on the RSVP form,
 * for the host's guest dialog: nobody else (null, the default), 1 to 4 more,
 * or no limit. `max` is the most a family can be. A saved limit that isn't
 * one of these stays a choice.
 */
export function familyLimitOptions(count: number, saved: number | null | undefined, max: number): { limit: number | null; label: string }[] {
  const options: { limit: number | null; label: string }[] = [{ limit: null, label: "Nobody else" }];
  for (let more = 1; more <= 4 && count + more < max; more++) {
    options.push({ limit: count + more, label: `${more} more ${more === 1 ? "person" : "people"}` });
  }
  if (saved && saved > count && saved < max && !options.some((o) => o.limit === saved)) {
    options.push({ limit: saved, label: `${saved - count} more people` });
    options.sort((a, b) => (a.limit ?? 0) - (b.limit ?? 0));
  }
  options.push({ limit: max, label: "No limit" });
  return options;
}
