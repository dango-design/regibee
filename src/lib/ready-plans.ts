// Which kinds of event have a ready-made plan. A new kind goes in a file of its
// own, like src/lib/shower-plan.ts, and is listed here. The Planning tab, its
// setup screen and the Overview's card then work for it.
//
// Only shared files here.

import { BIRTHDAY, KIDS_BIRTHDAY } from "./birthday-plan.ts";
import type { PlanStarterChoices } from "./event-planning.ts";
import type { ReadyPlan, ReadyPlanKind } from "./ready-plan.ts";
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
