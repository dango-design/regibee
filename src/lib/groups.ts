// Groups: saved guest lists that last, like "the Chens" or "Book club". See
// supabase/migrations/20261111223600_groups.sql. The tables are server-only;
// reads are in src/lib/groups-server.ts and changes in src/lib/actions/groups.ts.
//
// This file has no imports, so the browser, the server and tests can all use it.

export const MAX_GROUP_NAME_LENGTH = 80;
/** The same as an event's guest list, so a whole group always fits on one. */
export const MAX_GROUP_MEMBERS = 300;
export const MAX_GROUPS_PER_OWNER = 50;

export interface Group {
  id: string;
  owner_id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface GroupMember {
  id: string;
  group_id: string;
  profile_id: string | null;
  name: string;
  email: string | null;
  /** Their family in the group (src/lib/households.ts), or null for someone on their own. */
  household_id?: string | null;
  is_kid?: boolean;
  /** Before 2026-12-08: a family in one row. src/lib/household-split.ts splits it. */
  members?: unknown;
  created_at: string;
}

/** A group in a list: its name and how many people are in it. */
export interface GroupSummary {
  id: string;
  name: string;
  memberCount: number;
}

/** An event whose guests came from a group. */
export interface GroupEvent {
  id: string;
  slug: string;
  title: string;
  event_date: string | null;
  created_at: string;
  hasExchange: boolean;
  /** Names have been drawn. */
  drawn: boolean;
  /**
   * How its gift exchange works: "draw" names, or "everyone" gives everyone
   * (ExchangeKind in src/lib/events.ts). "draw" when it has no exchange.
   */
  exchangeKind: "draw" | "everyone";
  /** Its gift exchange is over (exchangeFinished). False when it has none. */
  finished: boolean;
}

/**
 * Whether a group's gift exchange is over, so the group's next one is a new
 * event. Drawing names is over once names are drawn. Everyone gives everyone
 * has no draw, so it's over once its day has passed, or, with no date, once
 * the year it was made in has ended. `today` is YYYY-MM-DD.
 */
export function exchangeFinished(
  exchange: Pick<GroupEvent, "exchangeKind" | "drawn" | "event_date" | "created_at">,
  today: string,
): boolean {
  if (exchange.exchangeKind !== "everyone") return exchange.drawn;
  if (exchange.event_date) return exchange.event_date < today;
  return exchange.created_at.slice(0, 4) < today.slice(0, 4);
}

/**
 * A group's gift exchanges, for its page. `events` is newest first.
 * - current: this year's, while it's going. The newest exchange, unless it's over.
 * - last: the newest one that's over. Starting this year's copies it.
 */
export function groupExchanges(events: GroupEvent[]): { current: GroupEvent | null; last: GroupEvent | null } {
  const exchanges = events.filter((e) => e.hasExchange);
  const current = exchanges[0] && !exchanges[0].finished ? exchanges[0] : null;
  return { current, last: exchanges.find((e) => e.finished) ?? null };
}

/** Someone to add to a group or a guest list: a name and an optional email. */
export interface Person {
  name: string;
  email: string | null;
  /**
   * The account the email came from, for someone invited from a follow
   * (src/lib/guest-emails.ts). Only the server sets it, never from what the
   * browser sends.
   */
  profile_id?: string | null;
  /**
   * Who they're a family with where they come from: a household id, or any
   * key the people being copied share (src/lib/households.ts). Copying gives
   * each family a new household id (newHouseholdIds).
   */
  household?: string | null;
  is_kid?: boolean;
}

/**
 * What makes two people the same person on a list: the email when there is
 * one, otherwise the name. It's how event guest lists skip people already on
 * them, and how a gift exchange recognizes last year's pairs.
 */
export function personKey(person: Person): string {
  return person.email ? `e:${person.email.trim().toLowerCase()}` : `n:${person.name.trim().toLowerCase()}`;
}

/**
 * The people in `incoming` who aren't on `existing` yet, each once, in the
 * order given. Names and emails are trimmed and emails lowercased. Someone's
 * account link comes along when they have one.
 */
export function newPeople(existing: Person[], incoming: Person[]): Person[] {
  const seen = new Set(existing.map(personKey));
  const out: Person[] = [];
  for (const raw of incoming) {
    const name = raw.name.trim();
    if (!name) continue;
    const person: Person = { name, email: raw.email?.trim().toLowerCase() || null };
    if (raw.profile_id) person.profile_id = raw.profile_id;
    if (raw.household) person.household = raw.household;
    if (raw.is_kid) person.is_kid = true;
    const key = personKey(person);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(person);
  }
  return out;
}

/**
 * A new household id for each family among people being copied, by their
 * `household` key. A family copied with only one of its people left is
 * someone on their own: they get none. `newId` makes an id.
 */
export function newHouseholdIds(people: Person[], newId: () => string): Map<string, string> {
  const counts = new Map<string, number>();
  for (const p of people) if (p.household) counts.set(p.household, (counts.get(p.household) ?? 0) + 1);
  const ids = new Map<string, string>();
  for (const [key, count] of counts) if (count >= 2) ids.set(key, newId());
  return ids;
}

/** A group's name, cleaned up, or an error to show. */
export function readGroupName(value: string | null | undefined): { name: string } | { error: string } {
  const name = (value ?? "").trim().replace(/\s+/g, " ");
  if (!name) return { error: "Give the group a name." };
  if (name.length > MAX_GROUP_NAME_LENGTH) {
    return { error: `Keep the name under ${MAX_GROUP_NAME_LENGTH} characters.` };
  }
  return { name };
}

/** "3 people" or "1 person". */
export function memberCountLabel(count: number): string {
  return count === 1 ? "1 person" : `${count} people`;
}

/**
 * Which new guest each group member became, after `newPeople(…, members)`
 * went onto a guest list: group member id to the new guest's id. Matched by
 * personKey, the way newPeople picked them, so a member it skipped as a
 * repeat gets nothing.
 */
export function newGuestIds(
  members: (Person & { id: string })[],
  inserted: { id: string; name: string; email: string | null }[],
): Map<string, string> {
  const byKey = new Map(inserted.map((row) => [personKey(row), row.id]));
  const used = new Set<string>();
  const ids = new Map<string, string>();
  for (const member of members) {
    const id = byKey.get(personKey(member));
    if (!id || used.has(id)) continue;
    used.add(id);
    ids.set(member.id, id);
  }
  return ids;
}
