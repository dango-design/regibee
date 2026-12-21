// Which kinds of event have a ready-made plan. A new kind goes in a file of its
// own, like src/lib/shower-plan.ts, and is listed here. The Planning tab, its
// setup screen and the Overview's card then work for it.
//
// Only shared files here.

import { BIRTHDAY, KIDS_BIRTHDAY } from "./birthday-plan.ts";
import type { PlanStarterChoices } from "./event-planning.ts";
import type { ReadyFacts, ReadyPlan, ReadyPlanKind } from "./ready-plan.ts";
import { storedQuestions } from "./rsvp-questions.ts";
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
  hasRegistry: boolean,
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
      gifts: hasRegistry || Boolean(event.gift_note),
      diet: storedQuestions(event.rsvp_questions).some((question) => question.kind === "diet"),
    },
    minutes: from !== null && to !== null && to > from ? to - from : null,
  };
}
