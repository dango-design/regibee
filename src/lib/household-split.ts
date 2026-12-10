// Turning a family saved the old way into one guest per person.
//
// Before 2026-12-08 a family was one event_guests row: its people in
// `members`, each person's own address in event_guest_emails, the people a
// guest brought in `party` (with addresses there too, as "p0", "p1"…), and a
// party_size that could count more people than either named. Now every person
// is their own row, and a shared household_id makes them a family
// (src/lib/households.ts).
//
// planGuestSplit works out the rows for one old guest. The server applies it
// the first time it reads an event's guests (src/lib/household-split-server.ts),
// so nothing has to run by hand and an old family is split before anyone sees
// it the new way. Saved groups get the same with planGroupSplit.
//
// The guest's own row stays, with its id, link, tags, comments, sign-ups and
// gifts: it becomes the family's first person. Everyone else gets a new row
// with their own link. A person with their own address keeps that address's
// tracking, and their row takes the address row's id, so an open image or a
// Resend event for a copy sent before still finds them.
//
// No imports but other shared files, so its tests run on plain Node.

import { MAX_FAMILY, storedMembers, unnamedGuestName } from "./households.ts";
import { storedParty } from "./rsvp-party.ts";
import { isNamesQuestion, storedAnswers, type RsvpAnswers, type RsvpQuestion } from "./rsvp-questions.ts";

/** An old guest row, as much of it as the split reads. */
export interface LegacyGuest {
  id: string;
  name: string;
  email: string | null;
  rsvp_status: string;
  requested_status?: string | null;
  party_size: number;
  kids_count: number;
  max_party_size?: number | null;
  members?: unknown;
  party?: unknown;
  answers?: unknown;
  household_id?: string | null;
  invited_at?: string | null;
  reminded_at?: string | null;
  save_the_date_at?: string | null;
  invite_method?: string | null;
  responded_at?: string | null;
  added_by_guest?: boolean | null;
}

/** A row of event_guest_emails: a person's own address and how it's doing. */
export interface LegacyEmailRow {
  id: string;
  member_id: string;
  email: string;
  email_delivered_at?: string | null;
  email_bounced_at?: string | null;
  email_opened_at?: string | null;
  email_bounces?: number | null;
  email_last_bounce_id?: string | null;
}

/** Whether a guest still holds a family the old way. */
export function needsSplit(guest: Pick<LegacyGuest, "members" | "party" | "party_size">): boolean {
  return storedMembers(guest.members).length >= 2 || storedParty(guest.party).length > 0 || guest.party_size > 1;
}

const COMING = new Set(["yes", "maybe", "waitlist", "requested"]);

/** A new row for one of the family's people. */
export interface SplitRow {
  /** The person's address row's id when they had one, so old copies' tracking finds them. Else null for a new id. */
  id: string | null;
  name: string;
  unnamed: boolean;
  is_kid: boolean;
  email: string | null;
  rsvp_status: string;
  requested_status: string | null;
  party_size: number;
  kids_count: number;
  answers: RsvpAnswers;
  added_by_guest: boolean;
  /** True for the family's own people, who were sent everything the family was. */
  wasInvited: boolean;
  email_delivered_at: string | null;
  email_bounced_at: string | null;
  email_opened_at: string | null;
  email_bounces: number;
  email_last_bounce_id: string | null;
}

export interface GuestSplit {
  /** What changes on the guest's own row, which becomes the first person. */
  update: {
    name: string;
    is_kid: boolean;
    rsvp_status: string;
    party_size: number;
    kids_count: number;
    answers: RsvpAnswers;
    household_id: string;
    max_party_size: number | null;
    members: null;
    party: null;
  };
  /** Everyone else, each a new row in the family. Copy the shared columns from the guest. */
  rows: SplitRow[];
  /** The event_guest_emails rows the split used up, to delete. */
  usedEmailRowIds: string[];
}

interface Person {
  name: string;
  unnamed: boolean;
  kid: boolean;
  status: string;
  requested: string | null;
  /** Their place among the people coming, for answers asked per person, or null. */
  answerIndex: number | null;
  email: LegacyEmailRow | null;
  fromGuest: boolean;
  wasInvited: boolean;
}

/**
 * One person's answers: their own answer to each question asked for each
 * person, as a list of one, and the RSVP's answers to questions asked once.
 * The plus-ones' names question goes: the names are rows now.
 */
function answersFor(all: RsvpAnswers, questions: RsvpQuestion[], index: number | null): RsvpAnswers {
  if (index === null) return {};
  const mine: RsvpAnswers = {};
  for (const question of questions) {
    if (isNamesQuestion(question)) continue;
    const value = all[question.id];
    if (value === undefined) continue;
    if (question.per === "person") {
      const list = Array.isArray(value) ? value : [value];
      const one = list[index];
      if (one === undefined) continue;
      mine[question.id] = [one] as RsvpAnswers[string];
    } else {
      mine[question.id] = value;
    }
  }
  return mine;
}

/**
 * The rows an old guest becomes. `eventLimit` is the event's max_party_size,
 * so a guest who could bring more people still can. Returns null when the
 * guest needs no split.
 */
export function planGuestSplit(
  guest: LegacyGuest,
  emailRows: readonly LegacyEmailRow[],
  questions: RsvpQuestion[],
  eventLimit: number,
): GuestSplit | null {
  if (!needsSplit(guest)) return null;
  const members = storedMembers(guest.members);
  const party = storedParty(guest.party);
  const family = members.length >= 2;
  const status = guest.rsvp_status;
  const coming = COMING.has(status);
  const requested = status === "requested" ? (guest.requested_status ?? null) : null;
  const emailFor = (memberId: string) => emailRows.find((row) => row.member_id === memberId) ?? null;

  const people: Person[] = [];
  let answerIndex = 0;
  // The family's people, in order. Their answers come first, among those going.
  if (family) {
    for (const [i, m] of members.entries()) {
      // Before going was saved, everyone in a family that answered was going.
      const going = status === "no" ? false : (m.going ?? true);
      const personStatus = coming && !going ? "no" : status;
      people.push({
        name: m.name,
        unnamed: false,
        kid: Boolean(m.kid),
        status: personStatus,
        requested: personStatus === "requested" ? requested : null,
        answerIndex: coming && going ? answerIndex++ : null,
        email: i === 0 ? null : emailFor(m.id),
        fromGuest: false,
        wasInvited: true,
      });
    }
  } else {
    people.push({
      name: guest.name,
      unnamed: false,
      kid: false,
      status,
      requested,
      answerIndex: coming ? answerIndex++ : null,
      email: null,
      fromGuest: false,
      wasInvited: true,
    });
  }
  const goingCount = people.filter((p) => p.answerIndex !== null).length;
  // The people they brought, named or not, then anyone else party_size counts.
  if (coming) {
    const adder = family ? members[0].name : guest.name;
    for (const [i, p] of party.entries()) {
      people.push({
        name: p.name || unnamedGuestName(adder),
        unnamed: !p.name,
        kid: Boolean(p.kid),
        status,
        requested,
        answerIndex: answerIndex++,
        email: emailFor(`p${i}`),
        fromGuest: true,
        wasInvited: false,
      });
    }
    const extra = Math.min(
      Math.max(Math.min(guest.party_size, MAX_FAMILY) - goingCount - party.length, 0),
      Math.max(MAX_FAMILY - people.length, 0),
    );
    // Kids counted but not named among the others. They're the last of the
    // extras: someone who counted a partner and kids named the partner first,
    // in the plus-ones' names question too.
    const kidsLeft = Math.max(guest.kids_count - people.filter((p) => p.kid && p.answerIndex !== null).length, 0);
    const firstKid = extra - kidsLeft;
    // An RSVP from before the people brought were saved named them in the
    // plus-ones' names question.
    const namesQuestion = questions.find(isNamesQuestion);
    const oldNames = party.length === 0 && namesQuestion ? storedAnswers(guest.answers)[namesQuestion.id] : undefined;
    const named = Array.isArray(oldNames) ? oldNames.map((n) => (typeof n === "string" ? n.trim() : "")) : [];
    for (let i = 0; i < extra; i++) {
      people.push({
        name: named[i] || unnamedGuestName(adder),
        unnamed: !named[i],
        kid: i >= firstKid,
        status,
        requested,
        answerIndex: answerIndex++,
        email: null,
        fromGuest: true,
        wasInvited: false,
      });
    }
  }

  const answers = storedAnswers(guest.answers);
  const sizeOf = (s: string) => (s === "no" ? 0 : 1);
  const kidsOf = (p: Person) => (p.kid && COMING.has(p.status) ? 1 : 0);
  // The family's limit as it was: a guest on their own could bring up to
  // their own limit or the event's, a family its people or the host's limit.
  const limit = family
    ? Math.max(members.length, guest.max_party_size ?? members.length)
    : (guest.max_party_size ?? eventLimit);
  const total = people.length;
  const first = people[0];
  return {
    update: {
      name: first.name,
      is_kid: first.kid,
      rsvp_status: first.status,
      party_size: sizeOf(first.status),
      kids_count: kidsOf(first),
      answers: answersFor(answers, questions, first.answerIndex),
      household_id: guest.household_id ?? guest.id,
      // Only a family bigger than its people needs its own limit saved.
      max_party_size: limit > total ? Math.min(limit, MAX_FAMILY) : null,
      members: null,
      party: null,
    },
    rows: people.slice(1).map((p) => ({
      id: p.email?.id ?? null,
      name: p.name,
      unnamed: p.unnamed,
      is_kid: p.kid,
      email: p.email?.email ?? null,
      rsvp_status: p.status,
      requested_status: p.requested,
      party_size: sizeOf(p.status),
      kids_count: kidsOf(p),
      answers: answersFor(answers, questions, p.answerIndex),
      added_by_guest: p.fromGuest || Boolean(guest.added_by_guest),
      wasInvited: p.wasInvited,
      email_delivered_at: p.email?.email_delivered_at ?? null,
      email_bounced_at: p.email?.email_bounced_at ?? null,
      email_opened_at: p.email?.email_opened_at ?? null,
      email_bounces: p.email?.email_bounces ?? 0,
      email_last_bounce_id: p.email?.email_last_bounce_id ?? null,
    })),
    usedEmailRowIds: emailRows.map((row) => row.id),
  };
}

// ── Groups ───────────────────────────────────────────────────

/** An old group_members row with a family in `members`. */
export interface LegacyGroupMember {
  id: string;
  name: string;
  email: string | null;
  members?: unknown;
  household_id?: string | null;
}

/** A row of group_member_emails. */
export interface LegacyGroupEmailRow {
  id?: string;
  member_id: string;
  email: string;
}

export interface GroupSplit {
  update: { name: string; is_kid: boolean; household_id: string; members: null };
  rows: { name: string; is_kid: boolean; email: string | null }[];
}

/** The rows an old group family becomes, or null when it isn't one. */
export function planGroupSplit(member: LegacyGroupMember, emailRows: readonly LegacyGroupEmailRow[]): GroupSplit | null {
  const people = storedMembers(member.members);
  if (people.length < 2) return null;
  const emailFor = (id: string) => emailRows.find((row) => row.member_id === id)?.email ?? null;
  const familyEmail = member.email?.toLowerCase() ?? null;
  return {
    update: { name: people[0].name, is_kid: Boolean(people[0].kid), household_id: member.household_id ?? member.id, members: null },
    rows: people.slice(1).map((p) => {
      const email = emailFor(p.id);
      return { name: p.name, is_kid: Boolean(p.kid), email: email && email !== familyEmail ? email : null };
    }),
  };
}
