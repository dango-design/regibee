// The host's review of guests' answers to the RSVP questions, on the event's
// Guests tab. Two views of the same answers:
// - by question: how many gave each answer, and who they were
//   (questionResponses)
// - by guest: each guest's answers to every question (guestResponses)
//
// A question asked of each person counts people, up to each guest's party
// size. A question asked once counts RSVPs. The plus-ones' names question is
// left out: its answers are names, which the guest list already shows.
//
// The website and the phone app both use these rules, so this file imports
// only other shared files.

import { goingMembers, storedMembers } from "./households.ts";
import { partyNames, storedParty } from "./rsvp-party.ts";
import { isChoice, isNamesQuestion, personAnswer, personName, storedAnswers, type RsvpAnswers, type RsvpQuestion } from "./rsvp-questions.ts";

/** Whose answers count: guests going, or guests going and those who said maybe. */
export type ResponseAudience = "yes" | "yes_maybe";

export const RESPONSE_AUDIENCES: { value: ResponseAudience; label: string }[] = [
  { value: "yes", label: "Going" },
  { value: "yes_maybe", label: "Going and maybe" },
];

/** What the review reads from each guest. */
export interface ResponseGuest {
  id: string;
  name: string;
  rsvp_status: string;
  answers?: unknown;
  party_size?: number | null;
  members?: unknown;
  party?: unknown;
}

/** Someone who gave an answer: a guest, or one of the people on their RSVP. */
export interface Responder {
  guestId: string;
  guestName: string;
  /** The person's own name, when the answer is one person's and they aren't the guest themselves. */
  person: string | null;
}

/** One answer and everyone who gave it. */
export interface ResponseGroup {
  answer: string;
  /** A choice question's answer that a guest wrote in ("Other"). */
  own: boolean;
  people: Responder[];
}

export interface QuestionResponses {
  question: RsvpQuestion;
  /**
   * A choice question: each choice in the host's order, then the answers
   * guests wrote in, most given first. A short answer: each answer, most
   * given first. Answers that match except for case count together.
   */
  groups: ResponseGroup[];
  /** People (for each person) or RSVPs (once) with no answer. */
  unanswered: Responder[];
  /** How many people or RSVPs were asked. */
  asked: number;
  /** How many of them answered. */
  answered: number;
}

/** The questions the review shows, in the host's order. */
export function reviewedQuestions(questions: RsvpQuestion[]): RsvpQuestion[] {
  return questions.filter((q) => !isNamesQuestion(q));
}

/** The guests whose answers count. */
export function respondingGuests<G extends ResponseGuest>(guests: G[], audience: ResponseAudience): G[] {
  return guests.filter((g) => g.rsvp_status === "yes" || (audience === "yes_maybe" && g.rsvp_status === "maybe"));
}

interface ReadGuest {
  guest: ResponseGuest;
  answers: RsvpAnswers;
  people: number;
  /** The name of the person at each place in the party. */
  names: string[];
}

function readGuest(guest: ResponseGuest, questions: RsvpQuestion[]): ReadGuest {
  const answers = storedAnswers(guest.answers);
  const named = goingMembers(storedMembers(guest.members)).map((m) => m.name);
  const party = Array.isArray(guest.party) ? partyNames(storedParty(guest.party)) : null;
  // An RSVP from before parties were saved names its plus-ones in the names question.
  const plusOnes = party ?? plusOneNames(questions, answers);
  const people = Math.max(guest.party_size ?? 1, 1);
  const names = Array.from({ length: people }, (_, i) => personName(i, plusOnes, named, guest.name));
  return { guest, answers, people, names };
}

function plusOneNames(questions: RsvpQuestion[], answers: RsvpAnswers): string[] {
  const names = questions.find(isNamesQuestion);
  const value = names ? answers[names.id] : undefined;
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function responder(read: ReadGuest, index: number | null): Responder {
  const person = index === null ? null : read.names[index];
  return {
    guestId: read.guest.id,
    guestName: read.guest.name,
    person: person && person !== read.guest.name ? person : null,
  };
}

/** The picks in one answer: a choose-any list, or a single answer. */
function picksIn(entry: string | string[] | undefined): string[] {
  const list = Array.isArray(entry) ? entry : entry ? [entry] : [];
  return list.map((p) => p.trim()).filter(Boolean);
}

/** Each person's answer (for each person) or the RSVP's (once), with who gave it. */
function entriesFor(question: RsvpQuestion, read: ReadGuest): { who: Responder; picks: string[] }[] {
  if (question.per === "person") {
    return Array.from({ length: read.people }, (_, i) => ({
      who: responder(read, read.people > 1 ? i : null),
      picks: picksIn(personAnswer(read.answers, question.id, i)),
    }));
  }
  const value = read.answers[question.id];
  const flat = Array.isArray(value) ? (value as (string | string[])[]).flat() : value;
  return [{ who: responder(read, null), picks: picksIn(flat) }];
}

/**
 * For each question, every answer guests gave and who gave it, among the
 * guests the audience counts.
 */
export function questionResponses(
  questions: RsvpQuestion[],
  guests: ResponseGuest[],
  audience: ResponseAudience = "yes",
): QuestionResponses[] {
  const read = respondingGuests(guests, audience).map((g) => readGuest(g, questions));
  return reviewedQuestions(questions).map((question) => {
    const choices = isChoice(question) ? question.options : [];
    const groups = new Map<string, ResponseGroup>();
    for (const option of choices) groups.set(option.toLowerCase(), { answer: option, own: false, people: [] });
    const unanswered: Responder[] = [];
    let asked = 0;
    for (const guest of read) {
      for (const { who, picks } of entriesFor(question, guest)) {
        asked += 1;
        if (picks.length === 0) unanswered.push(who);
        for (const pick of picks) {
          const key = pick.toLowerCase();
          const group = groups.get(key) ?? { answer: pick, own: isChoice(question), people: [] };
          group.people.push(who);
          groups.set(key, group);
        }
      }
    }
    const listed = [...groups.values()];
    const fixed = listed.filter((g) => !g.own && choices.length > 0);
    const rest = listed.filter((g) => !fixed.includes(g)).sort((a, b) => b.people.length - a.people.length);
    return { question, groups: [...fixed, ...rest], unanswered, asked, answered: asked - unanswered.length };
  });
}

/** One person's answer (or the RSVP's) in a guest's row. */
export interface ResponseCell {
  /** The person, when the question is asked of each person and the RSVP has more than one. */
  person: string | null;
  /** Empty when they didn't answer. */
  value: string;
}

export interface GuestResponses {
  guestId: string;
  guestName: string;
  rsvp_status: string;
  people: number;
  /** By question id. */
  cells: Record<string, ResponseCell[]>;
  /** How many questions have no answer at all on this RSVP. */
  missing: number;
}

/** Each guest the audience counts, with their answer to every question. */
export function guestResponses(
  questions: RsvpQuestion[],
  guests: ResponseGuest[],
  audience: ResponseAudience = "yes",
): GuestResponses[] {
  const shown = reviewedQuestions(questions);
  return respondingGuests(guests, audience).map((guest) => {
    const read = readGuest(guest, questions);
    const cells: Record<string, ResponseCell[]> = {};
    let missing = 0;
    for (const question of shown) {
      const entries = entriesFor(question, read);
      // Each cell is one person's answer, so a comma between picks reads fine.
      cells[question.id] = entries.map(({ who, picks }) => ({
        person: question.per === "person" && read.people > 1 ? (who.person ?? guest.name) : null,
        value: picks.join(", "),
      }));
      if (entries.every((e) => e.picks.length === 0)) missing += 1;
    }
    return { guestId: guest.id, guestName: guest.name, rsvp_status: guest.rsvp_status, people: read.people, cells, missing };
  });
}

/** Who gave an answer, as a name to show: "Luis (Maria & Luis Garcia)" for one person on another's RSVP. */
export function responderName(who: Responder): string {
  return who.person ? `${who.person} (${who.guestName})` : who.guestName;
}

/** "12 of 14 people answered", or "5 of 6 RSVPs" for a question asked once. */
export function answeredText(responses: QuestionResponses): string {
  const noun = responses.question.per === "person" ? (responses.asked === 1 ? "person" : "people") : responses.asked === 1 ? "RSVP" : "RSVPs";
  return `${responses.answered} of ${responses.asked} ${noun} answered`;
}

/** The share of answers a group holds, from 0 to 100, for a bar. */
export function groupShare(group: ResponseGroup, responses: QuestionResponses): number {
  return responses.answered === 0 ? 0 : Math.round((group.people.length / responses.answered) * 100);
}
