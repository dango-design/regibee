// Which kinds of event have a ready-made plan. A new kind goes in a file of its
// own, like src/lib/shower-plan.ts, and is listed here. The Planning tab, its
// setup screen and the Overview's card then work for it.
//
// Only shared files here.

import { BIRTHDAY, KIDS_BIRTHDAY } from "./birthday-plan.ts";
import type { PlanStarterChoices } from "./event-planning.ts";
import type { ReadyFacts, ReadyPlan, ReadyPlanKind, ReadyStart } from "./ready-plan.ts";
import { asksDiet, storedQuestions } from "./rsvp-questions.ts";
import { SHOWER } from "./shower-plan.ts";

export const READY_PLANS: ReadyPlanKind[] = [SHOWER, BIRTHDAY, KIDS_BIRTHDAY];

/** The ready-made plan for this type of event, or null. */
export const readyPlanFor = (eventType: string): ReadyPlanKind | null => READY_PLANS.find((kind) => kind.id === eventType) ?? null;

/**
 * The plan some saved choices made, by the kind they were saved for. An event
 * can change its type, such as from a birthday to a kid's birthday, and its
 * next plan then replaces this one.
 */
export function planFromStarter(starter: PlanStarterChoices | null): ReadyPlan | null {
  const kind = starter && typeof starter.kind === "string" ? readyPlanFor(starter.kind) : null;
  const choices = kind?.read(starter);
  return kind && choices ? kind.plan(choices) : null;
}

/** What an event's ready-made plan goes by. */
export interface ReadySetup {
  eventType: string;
  title: string;
  facts: ReadyFacts;
  /** How long the party is, when it has an end time. */
  minutes: number | null;
  /** Whether the person it's for is hosting (hostingFrom). */
  hosting?: ReadyStart["hosting"];
}

/** Whose a linked list is, when it's one of the event's hosts'. */
export type ListOwnedBy = "owner" | "cohost" | null;

const wordsIn = (text: string) => text.toLowerCase().split(/[\s&+,.:!?()/'’"“”–—-]+/).filter(Boolean);

/**
 * Whether the person the party is for is one of its hosts, going by two
 * things: a host owns a list on the invitation, or the event's title has a
 * host's first name in it, like "Remi's Baby Shower". When only a co-host
 * fits, whoever made the event is hosting with them. It's a guess the host
 * can change on the first step, so null, for friends or family hosting, is fine.
 */
export function hostingFrom(title: string, lists: { ownedBy?: ListOwnedBy }[], hosts: { name: string; isOwner: boolean }[]): ReadyStart["hosting"] {
  const inTitle = new Set(wordsIn(title));
  const isFor = (owner: boolean) =>
    lists.some((list) => list.ownedBy === (owner ? "owner" : "cohost")) || hosts.some((host) => host.isOwner === owner && inTitle.has(wordsIn(host.name)[0] ?? ""));
  return isFor(true) ? "self" : isFor(false) ? "both" : null;
}

/**
 * What the event's ready-made plan goes by, or null for a kind of event
 * without one. The website and the phone app both call this.
 */
export function readyPlanSetup(
  event: {
    event_type: string;
    title: string;
    event_date: string | null;
    start_time: string | null;
    end_time: string | null;
    location_name: string | null;
    gift_note: string | null;
    rsvp_questions?: unknown;
  },
  guests: { invited_at: string | null }[],
  lists: { ownedBy?: ListOwnedBy }[],
  hosts: { name: string; isOwner: boolean }[],
): ReadySetup | null {
  if (!readyPlanFor(event.event_type)) return null;
  const at = (time: string | null) => (time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) : null);
  const [from, to] = [at(event.start_time), at(event.end_time)];
  return {
    eventType: event.event_type,
    title: event.title,
    facts: {
      date: Boolean(event.event_date),
      place: Boolean(event.location_name),
      guests: guests.length > 0,
      invited: guests.some((guest) => guest.invited_at),
      gifts: lists.length > 0 || Boolean(event.gift_note),
      diet: storedQuestions(event.rsvp_questions).some(asksDiet),
    },
    minutes: from !== null && to !== null && to > from ? to - from : null,
    hosting: hostingFrom(event.title, lists, hosts),
  };
}
