// Households: one invitation for several named people, like a family or a
// couple. The screens call it a family. A household is a guest row
// (event_guests) with two or more people in `members`. It keeps one link, one
// email address and one RSVP, and each person in it is going or not.
//
// - The host adds a household by typing "Maria & Luis Garcia" (parseHouseholdName),
//   by adding people to a guest, or by combining guests they already added.
// - The guest picks who's coming. party_size is the people going plus any
//   others the host lets them bring, and kids_count the kids among them, so
//   every count, limit and waitlist rule works as it does for any guest.
// - A household can RSVP for its people and no more, unless the host gives it
//   a bigger limit (householdLimit).
// - A host can give any person their own email address. It's kept in its own
//   table, never in `members`, and gets a copy of every email the family gets
//   (src/lib/family-emails.ts).
//
// The website, the server and the phone app all use these rules. No imports,
// so the phone app can share it (@shared/households) and its tests run on
// plain Node.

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

/** A person typed into a form, before they have an id. */
export interface MemberInput {
  id?: string;
  name: string;
  kid?: boolean;
  /**
   * Their own email address. Missing, as from an older phone app, keeps the
   * saved one. Null or empty removes it.
   */
  email?: string | null;
}

/** The most people one invitation can name. */
export const MAX_MEMBERS = 12;
export const MAX_MEMBER_NAME_LENGTH = 100;

const ID_PATTERN = /^m\d{1,4}$/;

function nextIdAfter(ids: Iterable<string>): number {
  let max = 0;
  for (const id of ids) {
    const n = Number(id.slice(1));
    if (ID_PATTERN.test(id) && n > max) max = n;
  }
  return max + 1;
}

/** Reads members saved on a guest, skipping anything that doesn't fit. */
export function storedMembers(raw: unknown): HouseholdMember[] {
  if (!Array.isArray(raw)) return [];
  const members: HouseholdMember[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { id, name, kid, going } = item as Record<string, unknown>;
    if (typeof id !== "string" || !ID_PATTERN.test(id) || ids.has(id)) continue;
    if (typeof name !== "string" || !name.trim()) continue;
    ids.add(id);
    members.push({
      id,
      name: name.trim().slice(0, MAX_MEMBER_NAME_LENGTH),
      ...(kid === true ? { kid: true } : {}),
      ...(typeof going === "boolean" ? { going } : {}),
    });
  }
  return members.slice(0, MAX_MEMBERS);
}

/** Whether a guest's members make it a household: two or more people. */
export function isHousehold(members: readonly unknown[] | null | undefined): boolean {
  return Array.isArray(members) && members.length >= 2;
}

/** An email address as typed, trimmed and in lower case, or undefined when empty. */
function typedEmail(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim().toLowerCase().slice(0, 254) : undefined;
}

/**
 * The people a host typed for one invitation, checked. Keeps each person's id
 * and answer from `saved` when the host sent their id back, and gives new
 * people the next free id. Fewer than two people is no household: it comes
 * back empty, and the guest is one person again.
 *
 * A person's email comes along as typed (src/lib/family-emails.ts checks
 * it). A person sent without an `email` key, as from an older phone app,
 * keeps the one in `saved`.
 */
export function cleanMembers(
  raw: unknown,
  saved: HouseholdMember[] = [],
): { members: HouseholdMember[] } | { error: string } {
  if (raw === null) return { members: [] };
  if (!Array.isArray(raw)) return { error: "The people on this invitation didn't come through. Try again." };
  const byId = new Map(saved.map((m) => [m.id, m]));
  let next = nextIdAfter(saved.map((m) => m.id));
  const used = new Set<string>();
  const members: HouseholdMember[] = [];
  for (const item of raw) {
    const name = typeof item?.name === "string" ? item.name.trim().slice(0, MAX_MEMBER_NAME_LENGTH) : "";
    if (!name) continue;
    const old = typeof item.id === "string" && !used.has(item.id) ? byId.get(item.id) : undefined;
    const id = old ? old.id : `m${next++}`;
    used.add(id);
    const email = item && typeof item === "object" && "email" in item ? typedEmail(item.email) : old?.email;
    members.push({
      id,
      name,
      ...(item.kid === true ? { kid: true } : {}),
      ...(old && typeof old.going === "boolean" ? { going: old.going } : {}),
      ...(email ? { email } : {}),
    });
  }
  if (members.length > MAX_MEMBERS) return { error: `One invitation can name up to ${MAX_MEMBERS} people.` };
  return { members: members.length >= 2 ? members : [] };
}

/** The members as event_guests.members keeps them: without anyone's email. */
export function membersToStore(members: HouseholdMember[]): HouseholdMember[] {
  return members.map(({ email: _email, ...m }) => m);
}

/** New members from plain names, with ids m1, m2… */
export function membersFromNames(people: MemberInput[]): HouseholdMember[] {
  const cleaned = cleanMembers(people);
  return "members" in cleaned ? cleaned.members : [];
}

// ── Reading names ────────────────────────────────────────────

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
  if (parts.length < 2 || parts.length > MAX_MEMBERS) return [];
  const last = parts[parts.length - 1].split(/\s+/);
  const firstNamesOnly = parts.slice(0, -1).every((part) => !/\s/.test(part));
  if (last.length >= 2 && firstNamesOnly) {
    const surname = last[last.length - 1];
    return parts.map((part, i) => (i === parts.length - 1 ? part : `${part} ${surname}`));
  }
  return parts;
}

/**
 * A name for an invitation from its people, for when the host combines guests
 * or leaves the name empty: "Maria & Luis Garcia", "Maria Garcia & Ana Ruiz",
 * "The Garcia family" for three or more who share a family name, or "Maria
 * Garcia & family" for three or more who don't.
 */
export function householdName(members: Pick<HouseholdMember, "name">[]): string {
  const names = members.map((m) => m.name.trim()).filter(Boolean);
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  const split = names.map((n) => n.split(/\s+/));
  const surnames = new Set(split.map((words) => (words.length >= 2 ? words[words.length - 1] : "")));
  const shared = surnames.size === 1 && !surnames.has("") ? [...surnames][0] : null;
  if (shared && names.length > 2) return `The ${shared} family`;
  if (names.length > 2) return `${names[0]} & family`.slice(0, 100);
  const firsts = shared ? split.map((words) => words.slice(0, -1).join(" ")) : names;
  const joined = `${firsts.slice(0, -1).join(", ")} & ${firsts[firsts.length - 1]}`;
  return (shared ? `${joined} ${shared}` : joined).slice(0, 100);
}

/** First names only, for short lists: "Maria Garcia" is "Maria". */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

// ── Limits and answers ───────────────────────────────────────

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

/**
 * The household after an RSVP: who's going, from the ids the guest or host
 * picked. Ids that aren't on the guest are ignored. A "no" marks everyone not
 * going.
 */
export function withGoing(members: HouseholdMember[], goingIds: readonly string[] | null, status: string): HouseholdMember[] {
  if (status === "no") return members.map((m) => ({ ...m, going: false }));
  if (status === "pending") return members.map(({ going: _going, ...m }) => m);
  if (!goingIds) return members;
  const going = new Set(goingIds);
  return members.map((m) => ({ ...m, going: going.has(m.id) }));
}

/** The people going, in the household's order. */
export function goingMembers(members: HouseholdMember[]): HouseholdMember[] {
  return members.filter((m) => m.going === true);
}

/**
 * The party an RSVP saves for a household: everyone going plus the others
 * they bring, and the kids among them. `extraKids` counts only when the event
 * asks about kids.
 */
export function householdParty(
  members: HouseholdMember[],
  extras: number,
  extraKids: number,
): { partySize: number; kidsCount: number } {
  const going = goingMembers(members);
  const others = Math.max(Math.round(extras) || 0, 0);
  const kids = going.filter((m) => m.kid).length + Math.min(Math.max(Math.round(extraKids) || 0, 0), others);
  return { partySize: going.length + others, kidsCount: kids };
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
 * The household's people as one line for the host: "Maria, Luis, Sofia (kid)",
 * or after a yes "Maria, Luis going · Sofia not going".
 */
export function membersLine(members: HouseholdMember[], status: string): string {
  const label = (m: HouseholdMember) => `${firstName(m.name)}${m.kid ? " (kid)" : ""}`;
  const answered = status === "yes" || status === "maybe" || status === "waitlist";
  if (!answered || !members.some((m) => typeof m.going === "boolean")) return members.map(label).join(", ");
  const going = members.filter((m) => m.going === true).map(label);
  const not = members.filter((m) => m.going !== true).map(label);
  return [going.length ? `${going.join(", ")} going` : null, not.length ? `${not.join(", ")} not going` : null]
    .filter(Boolean)
    .join(" · ");
}

/** "Family of 4", for a household's row. */
export function householdSize(members: readonly unknown[]): string {
  return `Family of ${members.length}`;
}

// ── Combining guests ─────────────────────────────────────────

/** A guest as combining needs them. */
export interface CombinableGuest {
  id: string;
  name: string;
  email: string | null;
  rsvp_status: string;
  invited_at: string | null;
  in_exchange?: boolean;
  members?: unknown;
  /** The family's people's own email addresses, by person id (src/lib/family-emails.ts). */
  memberEmails?: Record<string, string>;
}

export type CombinePlan =
  | {
      error: null;
      /** The guest whose link, answer and tags the family keeps. */
      keepId: string;
      /** The others, removed once their people are on the family. */
      removeIds: string[];
      name: string;
      email: string | null;
      members: HouseholdMember[];
      /** Removed guests who were already sent their own link, which stops working. */
      sentLinks: number;
    }
  | { error: string };

/**
 * Plans one family invitation out of guests a host picked. The family keeps
 * the guest who replied, or else the first one invited, or with an email, so
 * a link already used keeps working. Everyone's people come along, a family's
 * own people included. Only one of them can have replied, and nobody else in
 * a gift exchange, since that would lose an answer.
 */
export function planCombine(guests: CombinableGuest[]): CombinePlan {
  if (guests.length < 2) return { error: "Pick two or more guests to combine." };
  if (guests.some((g) => g.rsvp_status === "requested" || g.rsvp_status === "declined")) {
    return { error: "Approve or decline requests to join before combining them." };
  }
  const replied = guests.filter((g) => g.rsvp_status !== "pending");
  if (replied.length > 1) {
    return { error: `${replied.map((g) => g.name).join(" and ")} have each replied. Only one of the guests you combine can have replied.` };
  }
  const keep = replied[0] ?? guests.find((g) => g.invited_at) ?? guests.find((g) => g.email) ?? guests[0];
  const others = guests.filter((g) => g.id !== keep.id);
  const inExchange = others.find((g) => g.in_exchange);
  if (inExchange) return { error: `Take ${inExchange.name} out of the gift exchange first.` };

  // The family's address: the kept guest's, or the first one there is.
  const email = keep.email ?? others.find((g) => g.email)?.email ?? null;
  const people: MemberInput[] = [];
  // In the order the host sees them. Every address comes along: a guest's
  // own becomes their person's, and a family's that isn't kept goes to its
  // first person without one.
  for (const guest of guests) {
    const own = storedMembers(guest.members);
    if (isHousehold(own)) {
      const emails = own.map((m) => guest.memberEmails?.[m.id] ?? null);
      if (guest.id !== keep.id && guest.email && !emails.includes(guest.email)) {
        const first = emails.indexOf(null);
        if (first !== -1) emails[first] = guest.email;
      }
      people.push(
        ...own.map((m, i) => ({ id: guest.id === keep.id ? m.id : undefined, name: m.name, kid: m.kid, email: emails[i] })),
      );
    } else {
      people.push({ id: undefined, name: guest.name, email: guest.email });
    }
  }
  if (people.length > MAX_MEMBERS) return { error: `One invitation can name up to ${MAX_MEMBERS} people.` };
  // The family's own address isn't anyone's copy, and each address goes to one person.
  const seen = new Set(email ? [email.toLowerCase()] : []);
  for (const person of people) {
    const address = person.email?.trim().toLowerCase();
    if (!address) continue;
    if (seen.has(address)) person.email = null;
    seen.add(address);
  }
  // The kept family's people keep their ids and answers.
  const cleaned = cleanMembers(people, storedMembers(keep.members));
  if ("error" in cleaned) return { error: cleaned.error };
  return {
    error: null,
    keepId: keep.id,
    removeIds: others.map((g) => g.id),
    name: householdName(cleaned.members) || keep.name,
    email,
    members: cleaned.members,
    sentLinks: others.filter((g) => g.invited_at).length,
  };
}

/**
 * Who an RSVP form greets: a family by its first names, "Maria, Luis & Sofia",
 * or "everyone" when there are more than four. Anyone else by their name.
 */
export function greetingName(name: string, members: HouseholdMember[] | null | undefined): string {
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
 * The choices for how many others a family can bring, for the host's guest
 * dialog: nobody else (null, the default), 1 to 4 more, or no limit. `max` is
 * the most one RSVP can count (MAX_PARTY_SIZE_LIMIT). A saved limit that
 * isn't one of these stays a choice.
 */
export function householdLimitOptions(
  memberCount: number,
  saved: number | null | undefined,
  max: number,
): { limit: number | null; label: string }[] {
  const options: { limit: number | null; label: string }[] = [{ limit: null, label: "Nobody else" }];
  for (let more = 1; more <= 4 && memberCount + more < max; more++) {
    options.push({ limit: memberCount + more, label: `${more} more ${more === 1 ? "person" : "people"}` });
  }
  if (saved && saved > memberCount && saved < max && !options.some((o) => o.limit === saved)) {
    const more = saved - memberCount;
    options.push({ limit: saved, label: `${more} more people` });
    options.sort((a, b) => (a.limit ?? 0) - (b.limit ?? 0));
  }
  options.push({ limit: max, label: "No limit" });
  return options;
}
