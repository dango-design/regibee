"use client";

// What every part of the Planning tab shares: the plan and how to change it,
// the people it can name, and a few small pieces. See
// src/components/event-planning-panel.tsx.

import { createContext, useContext, type ReactNode } from "react";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cx } from "@/lib/utils/cx";
import { planPeople, shortName, type EventPlan, type Headcount, type PersonKey, type PlanSignupRow, type Supply, type Todo, type VenueOption } from "@/lib/event-planning";
import { initialsFor } from "@/lib/initials";
import type { ReadyChoices, ReadyPlanKind } from "@/lib/ready-plan";
import type { PhotoUploadResult } from "@/lib/upload-registry-photo";

export type PlanSection = "setup" | "summary" | "theme" | "place" | "todos" | "supplies" | "activities" | "schedule" | "map" | "sheet" | "costs";

/** A row on one of the parts, like a to-do, for a link back to it. */
export interface PlanSpot {
  section: PlanSection;
  id: string;
  label: string;
}

export interface PlanContextValue {
  /** The plan with its dates and times worked out from the party's (planOnDay). */
  plan: EventPlan;
  /** Changes the plan. The tab saves what changed a moment later. Does nothing for a host who can't edit. */
  update: (change: (plan: EventPlan) => EventPlan) => void;
  /** The hosts, by key (src/lib/event-planning.ts). */
  hosts: PersonKey[];
  /** The viewer, one of `hosts`. */
  me: PersonKey;
  /** False for a host who can't edit the event, and for the support team. */
  canEdit: boolean;
  /** The guests, for giving something to one of them. */
  guests: { key: PersonKey; name: string }[];
  /** A person's name, or what was typed for someone who's neither a host nor a guest. */
  nameOf: (key: PersonKey) => string;
  /** The same, with "Me" for the viewer. */
  label: (key: PersonKey) => string;
  count: Headcount;
  /** YYYY-MM-DD. */
  today: string;
  /** The party's date, YYYY-MM-DD. */
  eventDate: string | null;
  /** When the party starts, HH:MM. */
  startTime: string | null;
  /** When the party ends, HH:MM, or null. */
  endTime: string | null;
  signupRows: PlanSignupRow[];
  /** The event's title, and when it is in words, for the day-of sheet. */
  eventName: string;
  eventWhen: string | null;
  /** False for the support team, who look but don't copy anything out. */
  canShare: boolean;
  /** Opens another part of the tab, and a row on it when given, like a supply's to-do. `from` is the row the link is on. */
  go: (section: PlanSection, rowId?: string, from?: PlanSpot) => void;
  /** The row `go` asked for. Its list opens it, then calls `clearOpened`. */
  opened: string | null;
  clearOpened: () => void;
  /** The row a link just opened, and the row it came from. The row marks itself, then calls `clearArrival`. */
  arrival: { id: string; from: PlanSpot | null } | null;
  clearArrival: () => void;
  /** Whose things the lists show. It's kept while moving between parts. */
  filter: ListFilter;
  setFilter: (filter: ListFilter) => void;
  /** Asks before removing something. */
  askRemove: (ask: { title: string; description: string; confirmLabel?: string; onConfirm: () => void }) => void;
  /** The ready-made plan, for the kinds of event that have one, or null. */
  ready: ReadyPlanContext | null;
  /** The place the invitation shows now. */
  eventPlace: { name: string | null; address: string | null };
  /** Puts a place on the invitation. The page then asks whether to tell guests. Null for a host who can plan but not edit the event. */
  putPlaceOnInvitation: ((venue: VenueOption) => void) | null;
  /** The scene the invitation has now. */
  sceneInUse: string | null;
  /** Puts a scene on the invitation. Null for a host who can plan but not edit the event. */
  applyScene: ((scene: string) => void) | null;
  /** Uploads a picture for the board and answers with its address. */
  uploadPicture: (file: File) => Promise<PhotoUploadResult>;
}

export interface ReadyPlanContext {
  /** What this kind of event's plan is made of (src/lib/ready-plans.ts). */
  kind: ReadyPlanKind;
  /** What the plan was made from, or null when it wasn't. */
  choices: ReadyChoices | null;
  /** What to start with: the choices it has, or the usual ones for this event. */
  start: ReadyChoices;
  /** How long the invitation says the party is, in minutes, or null. */
  minutes: number | null;
  /** The plan as it would be with these choices. Nothing is saved. */
  preview: (choices: ReadyChoices) => EventPlan;
  /** Puts the plan for these choices on the event. */
  use: (choices: ReadyChoices) => void;
  /** Opens the activity ideas. */
  openActivities: () => void;
  /** Whether the event has what a to-do asks for already, like a date. */
  isDone: (todo: Pick<Todo, "key">) => boolean;
}

export const PlanContext = createContext<PlanContextValue | null>(null);

export function usePlan(): PlanContextValue {
  const value = useContext(PlanContext);
  if (!value) throw new Error("usePlan needs the Planning tab around it");
  return value;
}

/** An id for a new row. The page makes it, so a new to-do can name a new supply before either is saved. */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // An older browser, or a page that isn't on https.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The sign-up sheet's row for something guests were asked for. */
export function signupFor(item: Pick<Supply | Todo, "askGuests" | "signupItemId">, rows: PlanSignupRow[]) {
  return item.askGuests && item.signupItemId ? rows.find((row) => row.id === item.signupItemId) : undefined;
}

/** What removing something says about its row on the sign-up sheet, or "". */
export function signupGoes(row: PlanSignupRow | undefined, asked: boolean): string {
  if (row && row.names.length > 0) {
    return `It comes off the sign-up sheet too. ${row.names.join(", ")} signed up for it. ${row.removal ?? "They'll get an email."}`;
  }
  return asked ? "It comes off the sign-up sheet too." : "";
}

export function chipClass(selected: boolean) {
  return cx(
    "min-h-9 cursor-pointer rounded-full border px-3 text-sm max-sm:min-h-11",
    selected ? "border-brand bg-brand-primary font-semibold text-brand-secondary" : "border-secondary text-secondary hover:border-primary",
  );
}

/** What guests took of a row on the sign-up sheet. */
export function GuestsBadge({ row }: { row: PlanSignupRow }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-sunshine-50 px-2.5 py-1 text-sm text-gray-900 dark:bg-sunshine-400/10 dark:text-sunshine-200">
      {row.names.length > 0 ? `${row.names.join(", ")} · ` : "Guests · "}
      {row.names.length} of {row.needed}
    </span>
  );
}

export function Card({
  icon,
  title,
  action,
  children,
  className,
}: {
  icon?: ReactNode;
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cx("flex flex-col gap-3 rounded-2xl border border-secondary bg-primary p-4", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold text-primary">
          {icon}
          {title}
        </h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** The heading at the top of a part of the tab, with what goes beside it. */
export function SectionTop({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold text-primary">{title}</h2>
        {sub && <p className="text-sm text-tertiary">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 max-sm:w-full">{children}</div>}
    </div>
  );
}

/** Offers to change the amounts once the guests coming are no longer the number planned for. */
export function HeadcountNotice() {
  const { ready, count } = usePlan();
  const next = ready?.choices ? ready.kind.resize(ready.choices, count) : null;
  if (!ready || !next) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-sunshine-50 px-4 py-3 text-sm text-gray-900 dark:bg-sunshine-400/10 dark:text-sunshine-200">
      <Users aria-hidden="true" className="size-4.5 shrink-0" />
      <p className="min-w-0 flex-1">
        {next.coming} are coming. The plan is for {next.planned}.
      </p>
      <Button variant="outline" onClick={() => ready.use(next.choices)}>
        Update the amounts
      </Button>
    </div>
  );
}

/** Whose things the lists show: everyone's, one person's, or what nobody has. */
export type ListFilter = "all" | "open" | `who:${string}`;

/** The person a filter is for, or null. */
export const filterPerson = (filter: ListFilter): PersonKey | null => (filter.startsWith("who:") ? filter.slice("who:".length) : null);

/** Whether the filter shows something, from who has it and whether it still needs someone. */
export function shownBy(filter: ListFilter, who: PersonKey[], needsSomeone: boolean): boolean {
  const person = filterPerson(filter);
  return person ? who.includes(person) : filter === "open" ? needsSomeone : true;
}

/** What a list says when the filter leaves nothing in it. `none` is for a list with nothing at all. */
export function useEmptyText(none: string): string {
  const { filter, me, label } = usePlan();
  const person = filterPerson(filter);
  if (person) return person === me ? "Nothing here is yours." : `Nothing here is for ${shortName(person, label(person))}.`;
  return filter === "open" ? "Everything has someone." : none;
}

/** A person's initials in a circle. */
export function Face({ who, size = "size-7" }: { who: PersonKey; size?: string }) {
  const { nameOf } = usePlan();
  return (
    <span
      aria-hidden="true"
      className={cx("flex shrink-0 items-center justify-center rounded-full bg-brand-secondary text-[11px] font-semibold text-brand-secondary", size)}
    >
      {initialsFor(nameOf(who))}
    </span>
  );
}

export const filterChip = (on: boolean) =>
  cx(
    "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-sm whitespace-nowrap outline-focus-ring transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 max-sm:min-h-11",
    on ? "border-brand bg-brand-primary font-semibold text-brand-secondary" : "border-secondary text-secondary hover:border-primary",
  );

/** Whose things a list shows, one tap each. With one person on the whole plan, there's nothing to pick from. */
export function WhoseFilter({ children }: { children?: ReactNode }) {
  const { plan, hosts, me, label, filter, setFilter } = usePlan();
  const chosen = filterPerson(filter);
  const people = [...new Set([me, ...hosts, ...planPeople(plan), ...(chosen ? [chosen] : [])])];
  const alone = people.length < 2 && filter === "all";
  if (alone && !children) return null;
  const pick = (value: ListFilter, text: string, who?: PersonKey) => (
    <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={cx(filterChip(filter === value), who && "pl-1.5")}>
      {who && <Face who={who} size="size-6 text-[10px]" />}
      {text}
    </button>
  );
  return (
    // On a phone, the row scrolls sideways.
    <div role="group" aria-label="Show" className="scrollbar-hide -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:flex-wrap sm:px-0">
      {!alone && (
        <>
          {pick("all", "Everyone")}
          {people.map((key) => pick(`who:${key}`, shortName(key, label(key)), key))}
          {pick("open", "No one yet")}
        </>
      )}
      {children}
    </div>
  );
}

/** A small text button in a list or a card, like "See all". */
export const TEXT_BUTTON =
  "cursor-pointer rounded-sm text-sm font-medium text-brand-tertiary outline-focus-ring hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 max-sm:min-h-11";
