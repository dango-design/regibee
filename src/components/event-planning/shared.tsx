"use client";

// What every part of the Planning tab shares: the plan and how to change it,
// the people it can name, and a few small pieces. See
// src/components/event-planning-panel.tsx.

import { createContext, useContext, useState, type ReactNode } from "react";
import { Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { cx } from "@/lib/utils/cx";
import type { EventPlan, Headcount, PersonKey, PlanSignupRow, Supply, Todo, VenueOption } from "@/lib/event-planning";
import type { ReadyChoices, ReadyPlanKind } from "@/lib/ready-plan";
import type { PhotoUploadResult } from "@/lib/upload-registry-photo";

export type PlanSection = "setup" | "summary" | "theme" | "place" | "todos" | "supplies" | "schedule" | "costs";

export interface PlanContextValue {
  /** The plan with its dates and times worked out from the party's (planOnDay). */
  plan: EventPlan;
  /** Changes the plan. The tab saves what changed a moment later. Does nothing for a host who can't edit. */
  update: (change: (plan: EventPlan) => EventPlan) => void;
  /** The hosts, by key (src/lib/event-planning.ts). */
  hosts: PersonKey[];
  /** The viewer, one of `hosts`. */
  me: PersonKey;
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
  signupRows: PlanSignupRow[];
  /** Opens another part of the tab, and a row on it when given, like a supply's to-do. */
  go: (section: PlanSection, rowId?: string) => void;
  /** The row `go` asked for. Its list opens it, then calls `clearOpened`. */
  opened: string | null;
  clearOpened: () => void;
  /** Asks before removing something. */
  askRemove: (ask: { title: string; description: string; confirmLabel?: string; onConfirm: () => void }) => void;
  /** The ready-made plan, for the kinds of event that have one, or null. */
  ready: ReadyPlanContext | null;
  /** The place the invitation shows now. */
  eventPlace: { name: string | null; address: string | null };
  /** Puts a place on the invitation. The page then asks whether to tell guests. */
  putPlaceOnInvitation: (venue: VenueOption) => void;
  /** The scene the invitation has now. */
  sceneInUse: string | null;
  /** Puts a scene on the invitation. */
  applyScene: (scene: string) => void;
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

/** A small round letter and a name, for whoever has something. */
export function Person({ who }: { who: PersonKey }) {
  const { nameOf, label } = usePlan();
  return (
    <span className="inline-flex max-w-40 items-center gap-1.5 rounded-full bg-secondary py-0.5 pr-2.5 pl-0.5 text-sm text-secondary">
      <span
        aria-hidden="true"
        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-secondary text-xs font-semibold text-brand-secondary"
      >
        {nameOf(who).trim().charAt(0).toUpperCase()}
      </span>
      <span className="truncate">{label(who)}</span>
    </span>
  );
}

/** Hosts to pick one of, for who paid. A second click clears it. */
export function HostPicker({ title, value, onChange }: { title: string; value: PersonKey | null; onChange: (key: PersonKey | null) => void }) {
  const { hosts, label } = usePlan();
  // Someone who paid and no longer hosts stays a choice.
  const choices = value && !hosts.includes(value) ? [...hosts, value] : hosts;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-secondary">{title}</span>
      <div role="group" aria-label={title} className="flex flex-wrap gap-2">
        {choices.map((key) => (
          <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(value === key ? null : key)} className={chipClass(value === key)}>
            {label(key)}
          </button>
        ))}
      </div>
    </div>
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

/**
 * A row of names to pick from, and a field for anyone else. With `many`, it
 * picks any number of people. Otherwise one, and a second click clears it.
 * Typing shows the guests whose name matches. A name that matches none is
 * kept as typed.
 */
export function PeoplePicker({
  label: title,
  value,
  onChange,
  many = false,
}: {
  label: string;
  value: PersonKey[];
  onChange: (keys: PersonKey[]) => void;
  many?: boolean;
}) {
  const { hosts, guests, label } = usePlan();
  const [typed, setTyped] = useState("");
  const others = value.filter((key) => !hosts.includes(key));
  const matches =
    typed.trim().length > 0
      ? guests.filter((guest) => !value.includes(guest.key) && guest.name.toLowerCase().includes(typed.trim().toLowerCase())).slice(0, 4)
      : [];
  const toggle = (key: PersonKey) => {
    if (value.includes(key)) onChange(value.filter((k) => k !== key));
    else onChange(many ? [...value, key] : [key]);
  };
  const add = (key: PersonKey) => {
    const clean = key.trim();
    if (!clean) return;
    if (!value.includes(clean)) onChange(many ? [...value, clean] : [clean]);
    setTyped("");
  };
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-secondary">{title}</span>
      <div role="group" aria-label={title} className="flex flex-wrap items-center gap-2">
        {[...hosts, ...others].map((key) => (
          <button key={key} type="button" aria-pressed={value.includes(key)} onClick={() => toggle(key)} className={chipClass(value.includes(key))}>
            {label(key)}
          </button>
        ))}
        <span className="flex items-center gap-1">
          <Input
            aria-label={`${title}: someone else`}
            placeholder="A guest or anyone else"
            value={typed}
            onChange={setTyped}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              // A typed name can't look like a host's or a guest's key.
              add(typed.replace(/^(host|guest):/i, ""));
            }}
            className="w-52"
          />
          {typed.trim() && (
            <Button type="button" variant="ghost" onClick={() => add(typed.replace(/^(host|guest):/i, ""))}>
              Add
            </Button>
          )}
        </span>
      </div>
      {matches.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {matches.map((guest) => (
            <button key={guest.key} type="button" onClick={() => add(guest.key)} className={chipClass(false)}>
              {guest.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Supplies to tick, for linking them to a to-do, a place or a time. */
export function SupplyPicker({ label, value, onChange }: { label: string; value: string[]; onChange: (ids: string[]) => void }) {
  const { plan } = usePlan();
  if (plan.supplies.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-secondary">{label}</span>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {plan.supplies.map((supply) => {
          const on = value.includes(supply.id);
          return (
            <button
              key={supply.id}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((id) => id !== supply.id) : [...value, supply.id])}
              className={chipClass(on)}
            >
              {supply.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** One field and a button, for adding to a list by name. */
export function AddLine({ placeholder, button = "Add", onAdd }: { placeholder: string; button?: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onAdd(text.trim());
        setText("");
      }}
      className="flex items-center gap-2"
    >
      <Input aria-label={placeholder} placeholder={placeholder} value={text} onChange={setText} className="flex-1" />
      <Button type="submit" variant="ghost" disabled={!text.trim()}>
        <span className="inline-flex items-center gap-1">
          <Plus className="size-4" />
          {button}
        </span>
      </Button>
    </form>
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

export type ListFilter = "all" | "mine" | "open";

export const LIST_FILTERS: { value: ListFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "mine", label: "Mine" },
  { value: "open", label: "No one yet" },
];
