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
import { SEND_CELL_LABELS, familySharedFacts, guestProgress, lastSent, type TableGuest } from "./guest-table.ts";
import { familyOf, firstName, namesList } from "./households.ts";
import { messageOf, type GuestMessage } from "./guest-messages.ts";
import type { GuestEmail } from "./guest-sent-emails.ts";
import { changeLine, setByHost, setByText, type RsvpChange } from "./rsvp-changes.ts";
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
  rsvp_changes?: RsvpChange[];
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
 * shows once. An answer a host set isn't a reply, so then each person's row
 * says whose it was. `day` turns a time into the reader's calendar day.
 */
export function familyRepliedAt(
  people: readonly DetailPerson[],
  day: (iso: string) => string,
): string | null {
  if (people.length < 2 || people.some((p) => p.rsvp_status === "pending" || !p.responded_at || setByHost(p))) return null;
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
 * "Replied Sat, Dec 5", "Changed by you Sat, Dec 5" for an answer a host set,
 * or how far a guest who hasn't replied got. `day` writes the reply's date,
 * and `shortDay` the date of the last thing sent.
 */
export function replyLine(
  guest: TableGuest & { rsvp_changes?: RsvpChange[] },
  everyone: readonly TableGuest[],
  { day, shortDay = day }: { day: (iso: string) => string; shortDay?: (iso: string) => string },
): { text: string; error: boolean } {
  if (guest.rsvp_status !== "pending" && guest.responded_at) {
    const change = setByHost(guest);
    return { text: `${change ? setByText(change) : "Replied"} ${day(guest.responded_at)}`, error: false };
  }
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

/** The picture beside a step. Each platform draws its own. */
export type StepIcon = "reply" | "host" | "bounce" | "gift" | "email" | "reminder" | "sent" | "delivered" | "seen";

export interface DetailStep {
  key: string;
  label: string;
  at: string;
  kind: GuestStep["kind"] | "gift" | "email" | null;
  icon: StepIcon;
  /** For a reply, or an RSVP a host set: the answer. */
  status?: string;
  /** For an email: which one, to open it. */
  email?: Pick<GuestEmail, "type" | "id">;
  /** For an email: how it went, under its name, with the day when that's known. */
  result?: { text: string; at: string | null; error: boolean };
}

/**
 * The guest's own dates for the last time each kind of email went. An email
 * stamps them as it goes, so one sent this close to it is the same email.
 */
const SENT_STEPS = ["Invited", "Reminded", "Save the date"];
const SAME_EMAIL_MS = 10 * 60 * 1000;

const sameEmail = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) <= SAME_EMAIL_MS;

/** Whether one of the emails already says this step, so it doesn't show twice. */
function saidByAnEmail(step: GuestStep, emails: readonly GuestEmail[]): boolean {
  if (SENT_STEPS.includes(step.label)) return emails.some((email) => sameEmail(email.at, step.at));
  if (step.label === SEEN_LABELS.delivered) return emails.some((email) => email.result === "delivered" || email.result === "opened");
  if (step.label === SEEN_LABELS.email_opened) return emails.some((email) => email.result === "opened");
  if (step.kind === "bounce") {
    // The last email before it is the one that bounced.
    const before = emails.filter((email) => Date.parse(email.at) <= Date.parse(step.at) + SAME_EMAIL_MS);
    return before.at(-1)?.result === "bounced";
  }
  return false;
}

function stepIcon(step: GuestStep): StepIcon {
  if (step.kind) return step.kind;
  if (step.label === "Reminded") return "reminder";
  if (step.label === SEEN_LABELS.delivered) return "delivered";
  if (step.label === SEEN_LABELS.email_opened || step.label === SEEN_LABELS.opened) return "seen";
  return "sent";
}

/**
 * Everything that happened with the guest, newest first, with their gifts and
 * each email they got (emailsToGuest in src/lib/guest-sent-emails.ts, oldest
 * first). An email says how it went, in place of a step of its own. `labels`
 * is RSVP_LABELS.
 */
export function detailTimeline(
  guest: GuestProgress & { name?: string; unnamed?: boolean },
  gifts: readonly GuestGift[],
  labels: Record<string, string>,
  emails: readonly GuestEmail[] = [],
): DetailStep[] {
  const happened = guestTimeline(guest);
  const opened = emails.filter((email) => email.result === "opened");
  const stepLabel = (step: GuestStep) => {
    if (step.change) return changeLine(step.change, labels);
    const answer = labels[step.status ?? guest.rsvp_status];
    if (step.kind === "reply") {
      if (guest.added_by_guest) return `RSVPed ${answer} from the event link`;
      return guest.name && !guest.unnamed ? `${firstName(guest.name)} replied ${answer}` : `Replied ${answer}`;
    }
    if (step.label === "Invited") return "Invitation sent";
    if (step.label === "Save the date") return "Save the date sent";
    if (step.label === "Reminded") return "Reminder sent";
    return step.label;
  };
  const steps: DetailStep[] = [
    // An invitation sent by text, or before emails were kept, has no email to open.
    ...happened
      .filter((step) => !saidByAnEmail(step, emails))
      .map((step) => ({
        key: `${step.label}-${step.at}`,
        label: stepLabel(step),
        at: step.at,
        kind: step.kind ?? null,
        icon: stepIcon(step),
        ...((step.status ?? step.change?.to) && { status: step.status ?? step.change?.to }),
      })),
    ...emails.map(({ type, id, label, at, result, reminder }) => {
      // A send is marked sent once every email in it has gone, which can be after this one arrived.
      const stamp = happened.find((step) => SENT_STEPS.includes(step.label) && sameEmail(at, step.at));
      const first = stamp && Date.parse(stamp.at) < Date.parse(at) ? stamp.at : at;
      return {
        key: id,
        label,
        at: first,
        kind: "email" as const,
        icon: reminder ? ("reminder" as const) : ("email" as const),
        email: { type, id },
        ...(result &&
          result !== "sent" && {
            result: {
              text: SEND_CELL_LABELS[result],
              // The guest's row has only the first open of any email.
              at: result === "opened" && opened.length === 1 ? (guest.email_opened_at ?? null) : null,
              error: result === "bounced",
            },
          }),
      };
    }),
    ...gifts.map((gift) => ({
      key: gift.id,
      label: gift.kind === "fund" ? "Gave to a gift fund" : gift.reserved ? "Reserved a gift" : "Gave a gift",
      at: gift.at,
      kind: "gift" as const,
      icon: "gift" as const,
    })),
  ];
  return steps.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).reverse();
}
