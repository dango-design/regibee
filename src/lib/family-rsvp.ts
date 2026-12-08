// One RSVP for a family: what each person's answer saves as.
//
// Every person is their own guest (src/lib/households.ts), and anyone in a
// family can answer for all of them from their own link. The RSVP form sends
// one entry per person: Going, Maybe or Can't go, their own answers to the
// questions asked for each person, and for people the guest added
// themselves, a name, whether they're a kid and an email. planFamilyRsvp
// checks it and works out what to save for each person, who to add and who
// to take off. submitRsvp in src/lib/actions/events.ts saves it.
//
// - The person whose link it is must answer. Anyone else in the family left
//   out keeps their answer.
// - People the family added themselves (added_by_guest) can be renamed and
//   taken off. People the host added keep their name and stay.
// - A family can grow to familyLimit. Someone added without a name is
//   "Maria's guest" (unnamedGuestName).
// - Questions asked once are answered once, and every person coming gets the
//   same answer. Questions asked for each person are each person's own.
//
// Older phone app builds send the RSVP the old way: one answer, the ids of
// the family's people going (`going`), the people brought (`people`) or only
// a count (`partySize`, `kidsCount`). legacyEntries turns that into entries.
//
// No imports but other shared files, so the phone app can share it and its
// tests run on plain Node.

import { MAX_FAMILY, MAX_PERSON_NAME_LENGTH, familyLimit, unnamedGuestName } from "./households.ts";
import { readAnswers, storedAnswers, type RsvpAnswers, type RsvpQuestion } from "./rsvp-questions.ts";

export type PersonAnswer = "yes" | "no" | "maybe";

/** One person on the form, as it sends them. */
export interface FamilyEntry {
  /** Their guest id. Missing for someone the guest is adding now. */
  id?: string;
  /** Only for people the family added: their name, or empty for none. */
  name?: string;
  kid?: boolean;
  /** Only for people the family added: their own email, or empty for none. */
  email?: string;
  status: PersonAnswer;
  /** Their own answers to the questions asked for each person. */
  answers?: unknown;
}

/** A person in the family as saved now. */
export interface FamilyMember {
  id: string;
  name: string;
  unnamed?: boolean | null;
  is_kid?: boolean | null;
  email: string | null;
  rsvp_status: string;
  added_by_guest?: boolean | null;
  max_party_size?: number | null;
}

/** What the RSVP saves for one person. */
export interface PlannedPerson {
  /** Null for someone added now. */
  id: string | null;
  name: string;
  unnamed: boolean;
  kid: boolean;
  /** Only set for people the family added: their email as given, or null for none. Undefined keeps it. */
  email?: string | null;
  status: PersonAnswer;
  answers: RsvpAnswers;
}

export interface FamilyPlan {
  people: PlannedPerson[];
  /** People the family added before and took off now. */
  removeIds: string[];
}

const ANSWERS = new Set(["yes", "no", "maybe"]);

function cleanName(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, MAX_PERSON_NAME_LENGTH) : "";
}

function cleanEmail(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase().slice(0, 254) : "";
}

const EMAIL_PATTERN = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/;

/** Answers given for a question asked once, from the RSVP's answers. */
function onceAnswers(questions: RsvpQuestion[], raw: unknown): { answers: RsvpAnswers } | { error: string } {
  const once = questions.filter((q) => q.per !== "person" && q.kind !== "plus_ones");
  return readAnswers(once, raw, 1);
}

/** One person's answers to the questions asked for each person. */
function personAnswers(questions: RsvpQuestion[], raw: unknown, name: string, many: boolean): { answers: RsvpAnswers } | { error: string } {
  const each = questions.filter((q) => q.per === "person");
  const read = readAnswers(each, raw, 1);
  // Name the person when the form has more than one.
  if ("error" in read && many) return { error: `${read.error.replace(/\.$/, "")} for ${name}.` };
  return read;
}

/**
 * Checks a family's RSVP and works out each person's answer. `owner` is the
 * guest whose link it is, and `family` everyone in their family, the owner
 * included. `noParty` is an event where nobody brings anyone, like a mailed
 * gift exchange or a meal train: the family answers, but adds nobody.
 */
export function planFamilyRsvp(opts: {
  owner: FamilyMember;
  family: FamilyMember[];
  entries: FamilyEntry[];
  /** The RSVP's answers to questions asked once. */
  answers: unknown;
  questions: RsvpQuestion[];
  eventLimit: number;
  askKids: boolean;
  noParty: boolean;
}): FamilyPlan | { error: string } {
  const { owner, family, questions } = opts;
  const byId = new Map(family.map((m) => [m.id, m]));
  const seen = new Set<string>();
  const entries: FamilyEntry[] = [];
  for (const entry of opts.entries.slice(0, MAX_FAMILY * 2)) {
    if (!entry || typeof entry !== "object" || !ANSWERS.has(entry.status)) return { error: "Choose an answer for each person." };
    if (entry.id !== undefined) {
      if (typeof entry.id !== "string" || !byId.has(entry.id) || seen.has(entry.id)) {
        return { error: "Your family changed. Refresh the page and try again." };
      }
      seen.add(entry.id);
    } else if (opts.noParty) {
      continue;
    }
    entries.push(entry);
  }
  if (!seen.has(owner.id)) return { error: "Choose your answer." };

  // Everyone the family added and left out goes. Anyone else left out stays as they are.
  const removeIds = family.filter((m) => m.id !== owner.id && m.added_by_guest && !seen.has(m.id)).map((m) => m.id);
  const kept = family.length - removeIds.length;
  const added = entries.filter((e) => e.id === undefined).length;
  const limit = familyLimit(opts.eventLimit, owner.max_party_size, family.length);
  if (kept + added > limit) {
    const room = Math.max(limit - kept, 0);
    return {
      error: room === 0 ? "You can't add anyone else." : `You can add ${room} more ${room === 1 ? "person" : "people"}.`,
    };
  }

  const coming = entries.some((e) => e.status !== "no");
  const once = coming ? onceAnswers(questions, opts.answers) : { answers: {} as RsvpAnswers };
  if ("error" in once) return once;

  const emails = new Map<string, string>();
  const people: PlannedPerson[] = [];
  for (const entry of entries) {
    // Someone new from the event link stands in with the id "".
    const saved = entry.id !== undefined ? byId.get(entry.id)! : null;
    const editable = !saved || (saved.added_by_guest && saved.id !== owner.id);
    const given = editable ? cleanName(entry.name) : "";
    const name = saved && !editable ? saved.name : given || saved?.name || unnamedGuestName(owner.name);
    const unnamed = editable ? !given && (!saved || Boolean(saved.unnamed)) : Boolean(saved?.unnamed);
    // A kid the host marked stays one. Others say so only when the event asks.
    const kid = editable ? opts.askKids && entry.kid === true : Boolean(saved?.is_kid);
    let email: string | null | undefined;
    if (editable && "email" in entry) {
      const typed = cleanEmail(entry.email);
      if (typed && !EMAIL_PATTERN.test(typed)) return { error: `${name}'s email doesn't look right.` };
      if (typed) {
        const other = emails.get(typed);
        if (other) return { error: `${other} and ${name} have the same email.` };
        if (family.some((m) => m.id !== saved?.id && m.email?.toLowerCase() === typed)) {
          return { error: `${name}'s email is already in your family.` };
        }
        emails.set(typed, name);
      }
      email = typed || null;
    }
    let answers: RsvpAnswers = {};
    if (entry.status !== "no") {
      const own = personAnswers(questions, entry.answers, name, entries.length > 1);
      if ("error" in own) return own;
      answers = { ...once.answers, ...own.answers };
    }
    people.push({ id: saved?.id ?? null, name, unnamed, kid, ...(email !== undefined ? { email } : {}), status: entry.status, answers });
  }
  return { people, removeIds };
}

/**
 * An RSVP from an older phone app build, as entries. `status` was the whole
 * family's answer; `going`, the ids of the family's people going; `people`,
 * everyone the guest brought; and the oldest builds sent only `partySize`
 * and `kidsCount`. `answers` held each person's answers as lists, in the
 * order of the people coming.
 */
export function legacyEntries(opts: {
  owner: FamilyMember;
  family: FamilyMember[];
  status: PersonAnswer;
  going?: unknown;
  people?: unknown;
  partySize?: unknown;
  kidsCount?: unknown;
  answers?: unknown;
  questions: RsvpQuestion[];
}): FamilyEntry[] {
  const { owner, family, status } = opts;
  const hostAdded = family.filter((m) => m.id === owner.id || !m.added_by_guest);
  const brought = family.filter((m) => m.id !== owner.id && m.added_by_guest);
  const goingIds = Array.isArray(opts.going) ? new Set(opts.going.filter((id): id is string => typeof id === "string")) : null;
  const going = (m: FamilyMember) => status !== "no" && (!goingIds || goingIds.has(m.id) || (m.id === owner.id && goingIds.size === 0));
  const all = storedAnswers(opts.answers);
  let place = 0;
  const answersAt = (index: number) =>
    Object.fromEntries(
      opts.questions
        .filter((q) => q.per === "person")
        .map((q) => {
          const value = all[q.id];
          const list = Array.isArray(value) ? value : value === undefined ? [] : [value];
          return [q.id, [list[index]]];
        })
        .filter(([, v]) => (v as unknown[])[0] !== undefined),
    );
  const entries: FamilyEntry[] = hostAdded.map((m) => {
    const yes = going(m);
    return { id: m.id, status: yes ? status : "no", answers: yes ? answersAt(place++) : undefined };
  });
  if (status === "no") return [...entries, ...brought.map((m) => ({ id: m.id, status: "no" as const }))];

  // The people brought: by name when the build sends them, or as a count.
  let others: { name: string; kid: boolean; email?: string }[];
  if (Array.isArray(opts.people)) {
    others = opts.people.map((p) => ({
      name: cleanName(p?.name),
      kid: p?.kid === true,
      ...(p && typeof p === "object" && "email" in p ? { email: cleanEmail(p.email) } : {}),
    }));
  } else {
    const named = entries.filter((e) => e.status !== "no").length;
    const count = Math.max(Math.min(Math.round(Number(opts.partySize)) || 1, MAX_FAMILY) - named, 0);
    const kidsNamed = hostAdded.filter((m) => going(m) && m.is_kid).length;
    let kids = Math.max((Math.round(Number(opts.kidsCount)) || 0) - kidsNamed, 0);
    others = Array.from({ length: count }, (_, i) => {
      const saved = brought[i];
      return { name: saved && !saved.unnamed ? saved.name : "", kid: kids-- > 0 };
    });
  }
  return [
    ...entries,
    ...others.map((person, i) => ({
      ...(brought[i] ? { id: brought[i].id } : {}),
      name: person.name,
      kid: person.kid,
      ...(person.email !== undefined ? { email: person.email } : {}),
      status,
      answers: answersAt(place++),
    })),
  ];
}

/** How many people an RSVP says are coming. */
export function familyComing(people: PlannedPerson[]): number {
  return people.filter((p) => p.status !== "no").length;
}
