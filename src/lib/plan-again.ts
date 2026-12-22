// "Plan it again": copying an event to a new date. The host picks the date
// and what comes along (the dialog on the website, a sheet in the phone app).
// The server makes the copy with the same rules (copyEvent in
// src/lib/actions/events.ts).
//
// Only a relative import of a file with no imports, so the browser, the server,
// the phone app and tests can all use it.

import { isEmptyPlan, type EventPlan } from "./event-planning.ts";

/** What the host can bring to the new event. Its name and occasion always come. */
export type PlanPart =
  | "guests"
  | "co_hosts"
  | "design"
  | "message"
  | "place"
  | "rsvps"
  | "plan"
  | "gifts"
  | "signups"
  | "exchange";

export const PLAN_PARTS: PlanPart[] = ["guests", "co_hosts", "design", "message", "place", "rsvps", "plan", "gifts", "signups", "exchange"];

/** What the host picked. Older app builds send nothing: a year later, with everything. */
export interface PlanAgainOptions {
  /** YYYY-MM-DD, or null to pick the date later. */
  date: string | null;
  bring: PlanPart[];
}

/** What the event has, which decides the choices. */
export interface PlanAgainSource {
  guests: number;
  coHosts: number;
  hasMessage: boolean;
  hasPlace: boolean;
  /** The Planning tab shows and has something on it. */
  hasPlan: boolean;
  hasGifts: boolean;
  hasSignups: boolean;
  hasExchange: boolean;
}

export interface PlanChoice {
  id: PlanPart;
  label: string;
  /** What the label can't say by itself. */
  hint?: string;
}

/** The choices for this event: only what it has. */
export function planChoices(source: PlanAgainSource): PlanChoice[] {
  const choices: (PlanChoice | false)[] = [
    source.guests > 0 && {
      id: "guests",
      label: source.guests === 1 ? "1 guest" : `${source.guests} guests`,
      hint: "Their replies start over.",
    },
    source.coHosts > 0 && { id: "co_hosts", label: source.coHosts === 1 ? "Co-host" : "Co-hosts" },
    { id: "design", label: "Invitation design" },
    source.hasMessage && { id: "message", label: "Message on the invitation" },
    source.hasPlace && { id: "place", label: "Place" },
    { id: "rsvps", label: "RSVP settings and questions" },
    source.hasPlan && { id: "plan", label: "Planning tab", hint: "To-dos and costs start over, and board pictures stay behind." },
    source.hasGifts && { id: "gifts", label: "Gift lists and note" },
    source.hasSignups && { id: "signups", label: "Sign-up sheet", hint: "Nobody is signed up yet." },
    source.hasExchange && { id: "exchange", label: "Gift exchange", hint: "Names are drawn again." },
  ];
  return choices.filter((choice): choice is PlanChoice => Boolean(choice));
}

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

/** A year later, or the first year after that whose day hasn't passed. Null for no date. */
export function yearLater(date: string | null, today?: string): string | null {
  if (!isDate(date)) return null;
  const next = new Date(`${date}T00:00:00Z`);
  do next.setUTCFullYear(next.getUTCFullYear() + 1);
  while (today && next.toISOString().slice(0, 10) < today);
  return next.toISOString().slice(0, 10);
}

/** What a form or the app sent, checked. Null when nothing was sent. */
export function readPlanOptions(raw: unknown): PlanAgainOptions | { error: string } | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "object") return { error: "Pick what to bring." };
  const input = raw as Record<string, unknown>;
  const date = input.date === null || input.date === "" || input.date === undefined ? null : input.date;
  if (date !== null && !isDate(date)) return { error: "Pick a date." };
  const bring = Array.isArray(input.bring) ? PLAN_PARTS.filter((part) => (input.bring as unknown[]).includes(part)) : [];
  return { date: date as string | null, bring };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Moves the event's other dates (reply by, the name draw, the days on a
 * sign-up sheet) as far as the event itself moved, so a reply-by date two
 * weeks before stays two weeks before. `from` is the old event's day, and
 * `to` the new one's. Without both, the other dates can't follow: they're
 * left empty.
 */
export function dateMover(from: string | null, to: string | null): (date: string | null) => string | null {
  if (!isDate(from) || !isDate(to)) return () => null;
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
  return (date) => {
    if (!isDate(date)) return null;
    return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
  };
}

/** What the dialog needs to know about the event being copied. */
export interface PlanAgainEvent extends PlanAgainSource {
  /** The event's day, or the first day on a meal train's sign-up sheet. Null without either. */
  date: string | null;
}

/** That, from what the host's page has (EventPageData). */
export function planAgainEvent(data: {
  event: {
    event_date: string | null;
    message: string | null;
    location_name: string | null;
    location_address: string | null;
    video_url?: string | null;
    gift_note: string | null;
  };
  guests: { unnamed?: boolean }[];
  hosts: { userId: string }[];
  viewerId: string;
  registries: unknown[];
  signupSheet: { rows: { slotDate: string | null }[] } | null;
  exchange: unknown;
  /** Null while a host hides the Planning tab. Missing from older servers and the demo. */
  plan?: { plan: EventPlan } | null;
}): PlanAgainEvent {
  const { event } = data;
  const days = (data.signupSheet?.rows ?? []).map((row) => row.slotDate).filter((day): day is string => Boolean(day));
  return {
    date: event.event_date ?? days.sort()[0] ?? null,
    // Someone a guest added without a name was their answer, so they don't come along.
    guests: data.guests.filter((g) => !g.unnamed).length,
    coHosts: data.hosts.filter((h) => h.userId !== data.viewerId).length,
    hasMessage: Boolean(event.message),
    hasPlace: Boolean(event.location_name || event.location_address || event.video_url),
    hasPlan: Boolean(data.plan && !isEmptyPlan(data.plan.plan)),
    hasGifts: data.registries.length > 0 || Boolean(event.gift_note),
    hasSignups: Boolean(data.signupSheet),
    hasExchange: Boolean(data.exchange),
  };
}
