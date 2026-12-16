// What a guest's details show about a family: the answers that belong to the
// whole family, and each person's own. The guest list's family rows use the
// same split (familySharedFacts in src/lib/guest-table.ts), so the two always
// agree:
//
// - The whole family: a question asked once per RSVP when everyone coming who
//   answered gave the same answer, a sign-up when only one person signed up,
//   and the message when only one person left one.
// - Each person: their RSVP, the questions asked of each person, anything the
//   family answered differently, and their gifts.
//
// The words both show for a guest's reply, contact details and timeline are
// here too.
//
// The phone app shares this file (mobile/src/components/event/guest-details.tsx),
// so it imports only other shared files.

import { STOPPED_LABEL } from "./email-bounces.ts";
import { canEmail } from "./guest-emails.ts";
import type { GuestGift } from "./guest-gifts.ts";
import { SEEN_LABELS, guestTimeline, type GuestProgress, type GuestStep } from "./guest-opens.ts";
import { familySharedFacts, guestProgress, lastSent, type TableGuest } from "./guest-table.ts";
import { familyOf, firstName, namesList } from "./households.ts";
import { messageOf, type GuestMessage } from "./guest-messages.ts";
import { answerLines, storedAnswers, type RsvpAnswers, type RsvpQuestion } from "./rsvp-questions.ts";
import { formatPhone } from "./text-invites.ts";

export interface DetailFact {
  label: string;
  value: string;
}

/** A person, as the split needs them. */
export interface DetailPerson {
  id: string;
  name: string;
  rsvp_status: string;
  answers?: RsvpAnswers | unknown;
  rsvp_note?: string | null;
  message?: GuestMessage | null;
  responded_at?: string | null;
}

export interface PersonFacts {
  facts: DetailFact[];
  message: GuestMessage | null;
}

export interface FamilyDetails {
  /** What belongs to the whole family. */
  shared: { facts: DetailFact[]; message: GuestMessage | null; messageBy: string | null };
  /** Each person's own, by id. */
  own: Map<string, PersonFacts>;
}

export const SIGNED_UP_LABEL = "Signed up for";

function coming(status: string): boolean {
  return status === "yes" || status === "maybe" || status === "waitlist";
}

/**
 * The family's answers, split into the whole family's and each person's. A
 * guest on their own is a family of one: everything is theirs. Only people
 * coming have answers, as on the guest list.
 */
export function familyDetails(
  people: readonly DetailPerson[],
  questions: RsvpQuestion[],
  signups?: Record<string, string[]>,
): FamilyDetails {
  const isFamily = people.length >= 2;
  const shared = isFamily
    ? familySharedFacts(people, questions, signups)
    : { answers: {} as Record<string, string>, signups: null, message: null };
  const sharedFacts: DetailFact[] = questions
    .filter((q) => shared.answers[q.id])
    .map((q) => ({ label: q.label, value: shared.answers[q.id] }));
  if (shared.signups) sharedFacts.push({ label: SIGNED_UP_LABEL, value: shared.signups.join(" · ") });
  const sharedLabels = new Set(questions.filter((q) => shared.answers[q.id]).map((q) => q.label));

  const own = new Map<string, PersonFacts>();
  let messageBy: string | null = null;
  for (const person of people) {
    const lines = coming(person.rsvp_status) ? answerLines(questions, storedAnswers(person.answers as RsvpAnswers)) : [];
    const facts = lines.filter((line) => !sharedLabels.has(line.label));
    const theirSignups = signups?.[person.id] ?? [];
    if (theirSignups.length > 0 && !shared.signups) facts.push({ label: SIGNED_UP_LABEL, value: theirSignups.join(" · ") });
    const message = messageOf({ rsvp_note: person.rsvp_note ?? null, message: person.message });
    if (shared.message && message && message.text === shared.message.text && !messageBy) messageBy = person.name;
    own.set(person.id, { facts, message: shared.message ? null : message });
  }
  return { shared: { facts: sharedFacts, message: shared.message, messageBy }, own };
}

/**
 * The time the whole family replied, when everyone did on the same day, so it
 * shows once. `day` turns a time into the reader's calendar day.
 */
export function familyRepliedAt(
  people: readonly DetailPerson[],
  day: (iso: string) => string,
): string | null {
  if (people.length < 2 || people.some((p) => p.rsvp_status === "pending" || !p.responded_at)) return null;
  const first = people[0].responded_at!;
  return people.every((p) => day(p.responded_at!) === day(first)) ? first : null;
}

/** "2 going · 1 no reply": how a family answered. `labels` is RSVP_LABELS (src/lib/events.ts). */
export function answerCounts(people: readonly { rsvp_status: string }[], labels: Record<string, string>): string {
  return ["yes", "maybe", "waitlist", "no", "pending"]
    .map((status) => ({ status, n: people.filter((p) => p.rsvp_status === status).length }))
    .filter((c) => c.n > 0)
    .map((c) => `${c.n} ${c.status === "yes" ? "going" : c.status === "pending" ? "no reply" : labels[c.status].toLowerCase()}`)
    .join(" · ");
}

/**
 * "Replied Sat, Dec 5", or how far a guest who hasn't replied got. `day`
 * writes the reply's date, and `shortDay` the date of the last thing sent.
 */
export function replyLine(
  guest: TableGuest,
  everyone: readonly TableGuest[],
  { day, shortDay = day }: { day: (iso: string) => string; shortDay?: (iso: string) => string },
): { text: string; error: boolean } {
  if (guest.rsvp_status !== "pending" && guest.responded_at) return { text: `Replied ${day(guest.responded_at)}`, error: false };
  const progress = guestProgress(guest, SEEN_LABELS, STOPPED_LABEL, everyone);
  if (progress) return { text: progress.label, error: progress.tone === "error" };
  const sent = lastSent(guest);
  if (sent.none) return { text: "Not invited yet", error: false };
  return { text: sent.at ? `${sent.label} ${shortDay(sent.at)}` : sent.label, error: false };
}

/** The guest's email and phone, or whose emails reach them when they have no address. */
export function contactParts(guest: TableGuest, everyone: readonly TableGuest[]): string[] {
  const parts: string[] = [];
  if (guest.email) parts.push(guest.email);
  else if (guest.email_hidden) parts.push("Private email");
  else if (guest.household_id) {
    const reachers = familyOf(guest, everyone).filter((g) => g.id !== guest.id && canEmail(g));
    if (reachers.length > 0) parts.push(`Emails go to ${namesList(reachers.map((g) => firstName(g.name)))}`);
  }
  if (guest.phone) parts.push(formatPhone(guest.phone));
  return parts;
}

export interface DetailStep {
  key: string;
  label: string;
  at: string;
  kind: GuestStep["kind"] | "gift" | null;
}

/** Everything that happened with the guest, oldest first, with their gifts. `labels` is RSVP_LABELS. */
export function detailTimeline(
  guest: GuestProgress,
  gifts: readonly GuestGift[],
  labels: Record<string, string>,
): DetailStep[] {
  const answer = labels[guest.rsvp_status];
  const stepLabel = (step: GuestStep) => {
    if (step.kind === "reply") return guest.added_by_guest ? `RSVPed ${answer} from the event link` : `Replied ${answer}`;
    if (step.label === "Invited") return "Invitation sent";
    if (step.label === "Save the date") return "Save the date sent";
    return step.label;
  };
  return [
    ...guestTimeline(guest).map((step) => ({ key: `${step.label}-${step.at}`, label: stepLabel(step), at: step.at, kind: step.kind ?? null })),
    ...gifts.map((gift) => ({
      key: gift.id,
      label: gift.kind === "fund" ? "Gave to a gift fund" : gift.reserved ? "Reserved a gift" : "Gave a gift",
      at: gift.at,
      kind: "gift" as const,
    })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
