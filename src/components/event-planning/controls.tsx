"use client";

// What the rows of the Planning tab are edited with. Nothing here has a Save
// button: a choice is kept as it's made, and words when the host leaves the
// field. The tab then saves what changed (src/components/event-planning-panel.tsx).

import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from "react";
import { ArrowRight, CalendarDays, Check, CircleDollarSign, Hash, Minus, Plus, Search, UserPlus, Users, X } from "lucide-react";
import { Button as AriaButton, Dialog as AriaDialog, DialogTrigger } from "react-aria-components";
import { Button } from "@/components/ui/button";
import { Popover } from "@/components/base/select/popover";
import { Input } from "@/components/base/input/input";
import { cx } from "@/lib/utils/cx";
import { daysBetween, formatDollars, shortName, timingLabel, type PersonKey, type PlanRowKind, type PlanSignupRow } from "@/lib/event-planning";
import { planIcon, type PlanIcon } from "@/lib/plan-icons";
import { dueChoices, dueLabel, listLines } from "@/lib/plan-quick-add";
import { IconTile } from "./icons";
import { Face, signupGoes, usePlan, type PlanSpot } from "./shared";

// ── Words that save themselves ───────────────────────────────

/**
 * Keeps what's typed until the host leaves the field, then gives it to
 * `onSave`. So a guest never sees half a name on the sign-up sheet. What was
 * typed is kept too when the field or the page goes away.
 */
function useDraft(value: string, onSave: (text: string) => void, required: boolean) {
  const [draft, setDraft] = useState<string | null>(null);
  const state = useRef({ draft, value, onSave, required });
  useEffect(() => {
    state.current = { draft, value, onSave, required };
  });
  const keep = useCallback(() => {
    const now = state.current;
    if (now.draft === null) return;
    const text = now.draft.trim();
    state.current = { ...now, draft: null };
    if (text !== now.value && (text || !now.required)) now.onSave(text);
  }, []);
  const commit = useCallback(() => {
    keep();
    setDraft(null);
  }, [keep]);
  useEffect(() => {
    // Heard before the tab's own listener, which sends what's unsaved.
    window.addEventListener("pagehide", keep, { capture: true });
    return () => {
      window.removeEventListener("pagehide", keep, { capture: true });
      keep();
    };
  }, [keep]);
  return { text: draft ?? value, setDraft, commit };
}

const BARE = "w-full bg-transparent text-primary outline-hidden placeholder:text-placeholder";

/** One line of text with no box around it, like a row's name. */
export function LineField({
  label,
  value,
  onSave,
  onEnter,
  placeholder,
  required = false,
  autoFocus = false,
  maxLength,
  className,
}: {
  /** Read by screen readers. */
  label: string;
  value: string;
  onSave: (text: string) => void;
  onEnter?: () => void;
  placeholder?: string;
  /** Left empty, it goes back to what it was. */
  required?: boolean;
  autoFocus?: boolean;
  maxLength?: number;
  className?: string;
}) {
  const { text, setDraft, commit } = useDraft(value, onSave, required);
  return (
    <input
      aria-label={label}
      value={text}
      placeholder={placeholder}
      maxLength={maxLength}
      // Only a row the host just opened asks for this.
      autoFocus={autoFocus}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        commit();
        onEnter?.();
      }}
      className={cx(BARE, className)}
    />
  );
}

/** Text of any length with no box around it, as tall as what's in it. */
export function NoteField({
  label,
  value,
  onSave,
  placeholder,
  maxLength,
  className,
}: {
  label: string;
  value: string;
  onSave: (text: string) => void;
  placeholder: string;
  maxLength?: number;
  className?: string;
}) {
  const { text, setDraft, commit } = useDraft(value, onSave, false);
  return (
    <textarea
      aria-label={label}
      value={text}
      placeholder={placeholder}
      maxLength={maxLength}
      rows={1}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      className={cx(BARE, "block field-sizing-content resize-none text-md sm:text-sm", className)}
    />
  );
}

/** A labelled field in a box that saves itself, for a place's details. */
export function BoxField({
  label,
  value,
  onSave,
  ...props
}: {
  label: string;
  value: string;
  onSave: (text: string) => void;
  placeholder?: string;
  type?: string;
  inputMode?: "numeric" | "decimal";
  hint?: ReactNode;
}) {
  const { text, setDraft, commit } = useDraft(value, onSave, false);
  return <Input label={label} value={text} onChange={setDraft} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} {...props} />;
}

/** A whole number above zero from what was typed, or null. */
export function wholeFrom(text: string): number | null {
  const number = Math.round(Number(text.replace(/,/g, "")));
  return text.trim() && Number.isFinite(number) && number > 0 ? number : null;
}

/** Dollars above zero from what was typed, or null. */
export function dollarsFrom(text: string): number | null {
  const amount = Number(text.replace(/[$,\s]/g, ""));
  return text.trim() && Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : null;
}

// ── Chips ────────────────────────────────────────────────────

export const chip = (on: boolean) =>
  cx(
    "inline-flex min-h-8 max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-2.5 text-sm outline-focus-ring transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 max-sm:min-h-11 max-sm:px-3",
    on ? "border-secondary bg-secondary font-medium text-primary hover:border-primary" : "border-secondary text-tertiary hover:border-primary hover:text-secondary",
  );

/** A button that opens a small box of choices under it. */
export function ChipPopover({
  label,
  className,
  face,
  width = "w-64",
  children,
}: {
  /** What the button does, for screen readers and as the box's name. */
  label: string;
  className?: string;
  /** What the button shows. */
  face: ReactNode;
  width?: string;
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  return (
    <DialogTrigger>
      <AriaButton aria-label={label} className={className}>
        {face}
      </AriaButton>
      <Popover size="md" placement="bottom start" containerPadding={12} className={cx("transition-none", width)}>
        <AriaDialog aria-label={label} className="outline-hidden">
          {({ close }) => <>{typeof children === "function" ? children(close) : children}</>}
        </AriaDialog>
      </Popover>
    </DialogTrigger>
  );
}

const OPTION =
  "mx-1 flex min-h-9 w-[calc(100%-0.5rem)] cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-left text-sm text-secondary outline-focus-ring hover:bg-primary_hover focus-visible:outline-2 focus-visible:-outline-offset-2 max-sm:min-h-11";

/** One choice in a chip's box. */
export function Option({ on = false, onPick, aside, children }: { on?: boolean; onPick: () => void; aside?: ReactNode; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPick} className={cx(OPTION, on && "font-semibold text-primary")}>
      <span className="flex min-w-0 flex-1 items-center gap-2.5">{children}</span>
      {aside && <span className="shrink-0 text-tertiary">{aside}</span>}
      {on && <Check aria-hidden="true" className="size-4 shrink-0 text-fg-brand-primary" />}
    </button>
  );
}

// ── Dates ────────────────────────────────────────────────────

/** How long before the party a date is, like "9 days before", or null with no date for the party. */
export function useLead(due: string | null): string | null {
  const { eventDate } = usePlan();
  return due && eventDate ? timingLabel(daysBetween(due, eventDate)) : null;
}

/** A date to pick with one tap, or any other. */
export function DateChip({
  what,
  value,
  onChange,
  className,
  face,
}: {
  /** What it's for, like the to-do's name. */
  what: string;
  value: string | null;
  onChange: (date: string | null) => void;
  className?: string;
  face?: ReactNode;
}) {
  const { today, eventDate } = usePlan();
  const lead = useLead(value);
  return (
    <ChipPopover
      label={value ? `${what}: due ${dueLabel(value, today)}. Change` : `${what}: add a date`}
      className={className ?? chip(value !== null)}
      face={
        face ?? (
          <>
            <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
            {value ? dueLabel(value, today) : "Date"}
            {lead && <span className="font-normal text-tertiary">· {lead}</span>}
          </>
        )
      }
    >
      {(close) => {
        const pick = (date: string | null) => {
          onChange(date);
          close();
        };
        return (
          <div className="flex flex-col py-0.5">
            {dueChoices(today, eventDate).map((choice) => (
              <Option key={choice.date} on={choice.date === value} onPick={() => pick(choice.date)} aside={choice.date === value ? undefined : shortDay(choice.date)}>
                {choice.label}
              </Option>
            ))}
            <div className="mx-3 mt-1 flex items-center gap-2 border-t border-secondary pt-2.5 pb-1.5">
              <input
                type="date"
                aria-label="Another date"
                defaultValue={value ?? ""}
                // Arrow keys and typing pass through dates on the way, so the box stays open.
                onChange={(e) => /^[12]\d{3}-/.test(e.target.value) && onChange(e.target.value)}
                className="min-h-9 min-w-0 flex-1 rounded-md border border-primary bg-primary px-2 text-md text-primary outline-hidden focus:border-brand sm:text-sm dark:scheme-dark"
              />
              {value && (
                <Button variant="ghost" onClick={() => pick(null)}>
                  Clear
                </Button>
              )}
            </div>
          </div>
        );
      }}
    </ChipPopover>
  );
}

const shortDay = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

// ── People ───────────────────────────────────────────────────

/** Up to three faces, overlapping. */
export function Faces({ who }: { who: PersonKey[] }) {
  return (
    <span className="flex -space-x-1">
      {who.slice(0, 3).map((key) => (
        <span key={key} className="rounded-full ring-2 ring-bg-primary">
          <Face who={key} />
        </span>
      ))}
      {who.length > 3 && (
        <span className="flex size-7 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary ring-2 ring-bg-primary">
          +{who.length - 3}
        </span>
      )}
    </span>
  );
}

/**
 * Who has something, picked from the hosts. Typing finds a guest, or keeps a
 * name of someone who's neither. With `many`, the box stays open.
 */
export function PersonChip({
  action,
  what,
  value,
  onChange,
  many = false,
  hostsOnly = false,
  empty,
  compact = false,
}: {
  /** "Who does it", "Who brings it", "Who paid". */
  action: string;
  what: string;
  value: PersonKey[];
  onChange: (who: PersonKey[]) => void;
  many?: boolean;
  /** For money, which only hosts split. */
  hostsOnly?: boolean;
  /** What the chip says with nobody picked. */
  empty?: string;
  /** Only the faces, at the end of a closed row. */
  compact?: boolean;
}) {
  const { label } = usePlan();
  const names = value.map(label).join(", ");
  return (
    <ChipPopover
      label={value.length > 0 ? `${what}: ${names}. Change` : `${what}: ${action.toLowerCase()}`}
      className={
        compact
          ? "relative z-1 flex min-h-9 min-w-9 shrink-0 cursor-pointer items-center justify-end rounded-full outline-focus-ring focus-visible:outline-2 focus-visible:outline-offset-2 max-sm:min-h-11 max-sm:min-w-11"
          : chip(value.length > 0)
      }
      face={
        compact ? (
          value.length > 0 ? (
            <span title={names}>
              <Faces who={value} />
            </span>
          ) : (
            <span className="flex size-7 items-center justify-center rounded-full border border-dashed border-primary text-fg-quaternary transition-colors hover:border-brand hover:text-brand-secondary">
              <UserPlus aria-hidden="true" className="size-3.5" />
            </span>
          )
        ) : (
          <>
            {value.length > 0 ? <Face who={value[0]} size="-ml-1 size-5.5 text-[9px]" /> : <UserPlus aria-hidden="true" className="size-4 shrink-0" />}
            <span className="truncate">{value.length === 0 ? (empty ?? action) : value.length === 1 ? names : `${label(value[0])} +${value.length - 1}`}</span>
          </>
        )
      }
    >
      {(close) => <PeopleBox value={value} many={many} hostsOnly={hostsOnly} onChange={onChange} close={close} />}
    </ChipPopover>
  );
}

function PeopleBox({
  value,
  many,
  hostsOnly,
  onChange,
  close,
}: {
  value: PersonKey[];
  many: boolean;
  hostsOnly: boolean;
  onChange: (who: PersonKey[]) => void;
  close: () => void;
}) {
  const { hosts, guests, label, nameOf } = usePlan();
  const [typed, setTyped] = useState("");
  // Whoever was picked when the box opened stays listed, so a tap can put them back.
  const [others] = useState(() => value.filter((key) => !hosts.includes(key)));
  const wanted = typed.trim().toLowerCase();
  const fits = (name: string) => name.toLowerCase().includes(wanted);
  const listed = [...new Set([...hosts, ...others, ...value])];
  const shown = [
    ...listed.filter((key) => !wanted || fits(nameOf(key)) || fits(label(key))),
    ...(wanted ? guests.filter((guest) => !listed.includes(guest.key) && fits(guest.name)).map((guest) => guest.key) : []),
  ].slice(0, 8);
  const pick = (key: PersonKey) => {
    const next = value.includes(key) ? value.filter((k) => k !== key) : many ? [...value, key] : [key];
    onChange(next);
    setTyped("");
    if (!many) close();
  };
  // A typed name can't look like a host's or a guest's key.
  const name = typed.trim().replace(/^(host|guest):/i, "");
  const known = shown.some((key) => nameOf(key).toLowerCase() === name.toLowerCase());
  return (
    <div className="flex flex-col py-0.5">
      {!hostsOnly && (
        <div className="relative mx-2 mb-1">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-fg-quaternary" />
          <input
            aria-label="Find a guest or type a name"
            placeholder="A guest or anyone else"
            value={typed}
            maxLength={80}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || !name) return;
              e.preventDefault();
              pick(shown[0] ?? name);
            }}
            className="min-h-9 w-full rounded-md border border-primary bg-primary pr-2 pl-8.5 text-md text-primary outline-hidden placeholder:text-placeholder focus:border-brand max-sm:min-h-11 sm:text-sm"
          />
        </div>
      )}
      {shown.map((key) => (
        <Option key={key} on={value.includes(key)} onPick={() => pick(key)}>
          <Face who={key} size="size-6" />
          <span className="truncate">{label(key)}</span>
        </Option>
      ))}
      {name && !known && (
        <Option onPick={() => pick(name)}>
          <Plus aria-hidden="true" className="size-4 shrink-0" />
          <span className="truncate">Add "{name}"</span>
        </Option>
      )}
    </div>
  );
}

// ── Numbers ──────────────────────────────────────────────────

/** A number with a minus and a plus. */
export function Stepper({ label, value, onChange, min = 1, max = 9999 }: { label: string; value: number; onChange: (value: number) => void; min?: number; max?: number }) {
  const [typed, setTyped] = useState<string | null>(null);
  const set = (next: number) => onChange(Math.min(Math.max(next, min), max));
  return (
    <span className="flex items-center gap-1">
      <Button variant="outline" size="icon" aria-label={`${label}: one fewer`} disabled={value <= min} onClick={() => set(value - 1)}>
        <Minus className="size-4" />
      </Button>
      <input
        aria-label={label}
        inputMode="numeric"
        value={typed ?? String(value)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setTyped(e.target.value);
          const number = wholeFrom(e.target.value);
          if (number !== null) set(number);
        }}
        onBlur={() => setTyped(null)}
        className="h-9 w-14 rounded-md border border-primary bg-primary text-center text-md text-primary tabular-nums outline-hidden focus:border-brand max-sm:h-11"
      />
      <Button variant="outline" size="icon" aria-label={`${label}: one more`} disabled={value >= max} onClick={() => set(value + 1)}>
        <Plus className="size-4" />
      </Button>
    </span>
  );
}

/** How many of a supply, and whether it's one for each person. */
export function CountChip({
  what,
  quantity,
  perGuest,
  onChange,
}: {
  what: string;
  quantity: number | null;
  perGuest: boolean;
  onChange: (change: { quantity: number | null; perGuest: boolean }) => void;
}) {
  const { count } = usePlan();
  return (
    <ChipPopover
      label={quantity === null ? `${what}: add how many` : `${what}: ${quantity}. Change how many`}
      className={chip(quantity !== null)}
      face={
        <>
          <Hash aria-hidden="true" className="size-4 shrink-0" />
          {quantity === null ? "How many" : quantity}
        </>
      }
    >
      {(close) => (
        <div className="flex flex-col gap-2 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <Stepper label="How many" value={quantity ?? 1} onChange={(next) => onChange({ quantity: next, perGuest })} />
            {quantity !== null && (
              <Button
                variant="ghost"
                onClick={() => {
                  onChange({ quantity: null, perGuest: false });
                  close();
                }}
              >
                Clear
              </Button>
            )}
          </div>
          <div className="-mx-2">
            <Option
              on={perGuest}
              onPick={() => onChange(perGuest ? { quantity, perGuest: false } : { quantity: Math.max(count.coming, quantity ?? 1, 1), perGuest: true })}
              aside={perGuest ? undefined : `${count.coming} coming`}
            >
              One for each person
            </Option>
          </div>
        </div>
      )}
    </ChipPopover>
  );
}

/** What something costs, and which host paid. */
export function CostChip({
  what,
  cost,
  estimate,
  paidBy,
  onChange,
}: {
  what: string;
  cost: number | null;
  estimate?: number | null;
  paidBy: PersonKey | null;
  onChange: (change: { cost: number | null; paidBy: PersonKey | null }) => void;
}) {
  const { hosts, label } = usePlan();
  // Someone who paid and no longer hosts stays a choice.
  const payers = [...new Set([...hosts, ...(paidBy ? [paidBy] : [])])];
  return (
    <ChipPopover
      label={cost === null ? `${what}: add what it cost` : `${what}: ${formatDollars(cost)}. Change the cost`}
      className={chip(cost !== null)}
      face={
        <>
          <CircleDollarSign aria-hidden="true" className="size-4 shrink-0" />
          {cost === null ? (estimate ? `About ${formatDollars(estimate)}` : "Cost") : formatDollars(cost)}
          {cost !== null && paidBy && <span className="truncate font-normal text-tertiary">· {shortName(paidBy, label(paidBy))}</span>}
        </>
      }
    >
      {(close) => <CostBox cost={cost} paidBy={paidBy} payers={payers} placeholder={estimate ? `About ${formatDollars(estimate)}` : "$0"} onChange={onChange} close={close} />}
    </ChipPopover>
  );
}

function CostBox({
  cost,
  paidBy,
  payers,
  placeholder,
  onChange,
  close,
}: {
  cost: number | null;
  paidBy: PersonKey | null;
  payers: PersonKey[];
  placeholder: string;
  onChange: (change: { cost: number | null; paidBy: PersonKey | null }) => void;
  close: () => void;
}) {
  const { label } = usePlan();
  const [typed, setTyped] = useState(cost === null ? "" : String(cost));
  const amount = dollarsFrom(typed);
  return (
    <div className="flex flex-col py-0.5">
      <div className="mx-2">
        <input
          autoFocus
          aria-label="Cost"
          inputMode="decimal"
          placeholder={placeholder}
          value={typed}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            setTyped(e.target.value);
            const next = dollarsFrom(e.target.value);
            onChange({ cost: next, paidBy: next === null ? null : paidBy });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") close();
          }}
          className="min-h-9 w-full rounded-md border border-primary bg-primary px-3 text-md text-primary outline-hidden placeholder:text-placeholder focus:border-brand max-sm:min-h-11"
        />
      </div>
      {amount !== null && (
        <div role="group" aria-label="Who paid" className="mt-1.5">
          <p aria-hidden="true" className="px-3.5 pb-1 text-xs font-medium text-tertiary">
            Who paid
          </p>
          {payers.map((key) => (
            <Option key={key} on={paidBy === key} onPick={() => onChange({ cost: amount, paidBy: paidBy === key ? null : key })}>
              <Face who={key} size="size-6" />
              <span className="truncate">{label(key)}</span>
            </Option>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Links between rows ───────────────────────────────────────

/**
 * A thing on another part of the tab, like a to-do's supply. A click goes to
 * its row there, which opens, marks itself and offers the way back to `from`.
 */
export function LinkedChip({ to, icon, from, done = false, aside }: { to: PlanSpot; icon: PlanIcon; from: PlanSpot; /** It's got, or done. */ done?: boolean; aside?: ReactNode }) {
  const { go } = usePlan();
  return (
    <button
      type="button"
      onClick={() => go(to.section, to.id, from)}
      className="group/link relative z-1 inline-flex min-h-8 max-w-full cursor-pointer items-center gap-2 rounded-xl border border-secondary bg-primary py-1 pr-2.5 pl-1 text-left text-sm font-medium text-primary outline-focus-ring transition-colors hover:border-primary hover:bg-primary_hover focus-visible:outline-2 focus-visible:outline-offset-2 max-sm:min-h-11"
    >
      <IconTile icon={icon} size="sm" />
      <span className="truncate">{to.label}</span>
      {done && <Check aria-hidden="true" className="size-4 shrink-0 text-mint-800 dark:text-mint-300" />}
      {done && <span className="sr-only">, done</span>}
      {aside && <span className="shrink-0 font-normal text-tertiary">{aside}</span>}
      <ArrowRight aria-hidden="true" className="size-3.5 shrink-0 text-fg-quaternary transition-transform group-hover/link:translate-x-0.5" />
    </button>
  );
}

/**
 * Picks rows of another list to link, like the supplies a game needs. Typing
 * finds one, or adds one that isn't on the plan yet.
 */
export function LinkPicker({
  label,
  face,
  items,
  value,
  onChange,
  onCreate,
  find,
}: {
  label: string;
  face: ReactNode;
  items: { id: string; label: string }[];
  value: string[];
  onChange: (ids: string[]) => void;
  /** Adds it to the plan and answers with its id. */
  onCreate: (label: string) => string;
  /** The field's name and placeholder, like "Find or add a supply". */
  find: string;
}) {
  return (
    <ChipPopover label={label} className={chip(value.length > 0)} face={face} width="w-72">
      <LinkBox items={items} value={value} onChange={onChange} onCreate={onCreate} find={find} />
    </ChipPopover>
  );
}

function LinkBox({ items, value, onChange, onCreate, find }: Pick<Parameters<typeof LinkPicker>[0], "items" | "value" | "onChange" | "onCreate" | "find">) {
  const [typed, setTyped] = useState("");
  // Linked ones first, in the order they had when the box opened, so nothing moves under a finger.
  const [first] = useState(value);
  const name = typed.trim();
  const ordered = [...items.filter((item) => first.includes(item.id)), ...items.filter((item) => !first.includes(item.id))];
  const shown = ordered.filter((item) => item.label.toLowerCase().includes(name.toLowerCase()));
  const known = items.some((item) => item.label.toLowerCase() === name.toLowerCase());
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  const create = () => {
    onChange([...value, onCreate(name)]);
    setTyped("");
  };
  return (
    <div className="flex flex-col py-0.5">
      <div className="relative mx-2 mb-1">
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-fg-quaternary" />
        <input
          aria-label={find}
          placeholder={find}
          value={typed}
          maxLength={100}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !name) return;
            e.preventDefault();
            if (!known && shown.length === 0) return create();
            const match = items.find((item) => item.label.toLowerCase() === name.toLowerCase()) ?? shown[0];
            if (!value.includes(match.id)) toggle(match.id);
            setTyped("");
          }}
          className="min-h-9 w-full rounded-md border border-primary bg-primary pr-2 pl-8.5 text-md text-primary outline-hidden placeholder:text-placeholder focus:border-brand max-sm:min-h-11 sm:text-sm"
        />
      </div>
      {shown.map((item) => (
        <Option key={item.id} on={value.includes(item.id)} onPick={() => toggle(item.id)}>
          <span className="truncate">{item.label}</span>
        </Option>
      ))}
      {name && !known && (
        <Option onPick={create}>
          <Plus aria-hidden="true" className="size-4 shrink-0" />
          <span className="truncate">Add "{name}"</span>
        </Option>
      )}
    </div>
  );
}

// ── Asking guests ────────────────────────────────────────────

/** Puts something on the invitation's sign-up sheet, or takes it off. Guests see it, so it says so first. */
export function AskGuestsChip({
  what,
  asking,
  signup,
  help,
  needed,
  onNeeded,
  onAsk,
}: {
  what: string;
  asking: boolean;
  signup: PlanSignupRow | undefined;
  /** "Ask guests to help" or "Ask guests to bring it". */
  help: string;
  /** How many guests a to-do asks for. */
  needed?: number;
  onNeeded?: (needed: number) => void;
  onAsk: (ask: boolean) => void;
}) {
  return (
    <ChipPopover
      label={asking ? `${what}: guests are asked. Change` : `${what}: ${help.toLowerCase()}`}
      className={chip(asking)}
      width="w-72"
      face={
        <>
          <Users aria-hidden="true" className="size-4 shrink-0" />
          {asking ? (signup ? `Guests · ${signup.names.length} of ${signup.needed}` : "Asking guests") : "Ask guests"}
        </>
      }
    >
      {(close) => (
        <div className="flex flex-col items-start gap-3 p-3">
          <p className="text-sm text-secondary">
            {signup && signup.names.length > 0 ? `${signup.names.join(", ")} signed up.` : asking ? "It's on the sign-up sheet." : "It goes on the invitation's sign-up sheet."}
          </p>
          {onNeeded && needed !== undefined && (
            <div className="flex w-full items-center justify-between gap-2 text-sm text-secondary">
              How many people
              <Stepper label="How many people" value={needed} onChange={onNeeded} max={50} />
            </div>
          )}
          <Button
            variant={asking ? "outline" : "default"}
            onClick={() => {
              onAsk(!asking);
              close();
            }}
          >
            {asking ? "Stop asking guests" : help}
          </Button>
        </div>
      )}
    </ChipPopover>
  );
}

/** Runs `apply`, after asking first when it takes something off the sheet that guests signed up for. */
export function useStopAsking() {
  const { askRemove } = usePlan();
  return (label: string, signup: PlanSignupRow | undefined, apply: () => void) => {
    if (!signup || signup.names.length === 0) return apply();
    askRemove({
      title: `Stop asking guests for "${label}"?`,
      description: signupGoes(signup, true),
      confirmLabel: "Stop asking",
      onConfirm: apply,
    });
  };
}

// ── Adding ───────────────────────────────────────────────────

/** Part of what was typed, shown under the add line before it's added. */
export interface TypedPart {
  key: string;
  text: string;
}

/**
 * The line at the top or the bottom of a list that adds to it. Enter adds and
 * leaves the cursor for the next one. A pasted list adds each of its lines.
 * `read` says what it found in the words, such as a date, which shows under
 * the line. The X there keeps the words as they were typed.
 */
export function QuickAdd({
  label,
  hint,
  read,
  onAdd,
  autoFocus = false,
  className,
}: {
  /** Its name and placeholder, like "Add a to-do". */
  label: string;
  /** An example, shown while the empty line has the cursor. */
  hint?: string;
  read?: (text: string) => TypedPart[];
  /** `plain` is true when the host asked for the words as typed. */
  onAdd: (text: string, plain: boolean) => void;
  autoFocus?: boolean;
  className?: string;
}) {
  const [text, setText] = useState("");
  const [plain, setPlain] = useState(false);
  const [focused, setFocused] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const parts = !plain && text.trim() && read ? read(text.trim()) : [];
  const add = () => {
    if (!text.trim()) return;
    onAdd(text.trim(), plain);
    setText("");
    setPlain(false);
    input.current?.focus();
  };
  const paste = (e: ClipboardEvent) => {
    const lines = listLines(e.clipboardData.getData("text/plain"));
    if (lines.length < 2 || text.trim()) return;
    e.preventDefault();
    for (const line of lines.slice(0, 50)) onAdd(line, false);
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape" && text) {
      e.stopPropagation();
      setText("");
      setPlain(false);
    }
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
      className={cx("flex flex-col", className)}
    >
      <div className="flex min-h-11 items-center gap-3 px-3">
        <Plus aria-hidden="true" className={cx("size-5 shrink-0 transition-colors", focused ? "text-fg-brand-primary" : "text-fg-quaternary")} />
        <input
          ref={input}
          aria-label={label}
          placeholder={focused && hint ? hint : label}
          value={text}
          autoFocus={autoFocus}
          maxLength={200}
          enterKeyHint="done"
          autoComplete="off"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            setText(e.target.value);
            if (!e.target.value) setPlain(false);
          }}
          onPaste={paste}
          onKeyDown={keys}
          className="min-h-11 min-w-0 flex-1 bg-transparent text-md text-primary outline-hidden placeholder:text-placeholder"
        />
        {text.trim() && (
          <Button type="submit" className="animate-in fade-in duration-150 motion-reduce:animate-none">
            Add
          </Button>
        )}
      </div>
      {parts.length > 0 && (
        <div aria-live="polite" className="flex flex-wrap items-center gap-1.5 px-3 pb-2.5 pl-11">
          {parts.map((part) => (
            <span key={part.key} className="inline-flex items-center rounded-full bg-brand-primary px-2.5 py-0.5 text-sm font-medium text-brand-secondary">
              {part.text}
            </span>
          ))}
          <button
            type="button"
            aria-label="Keep the words as typed"
            title="Keep the words as typed"
            onClick={() => {
              setPlain(true);
              input.current?.focus();
            }}
            className="relative flex size-6 cursor-pointer items-center justify-center rounded-full text-fg-quaternary outline-focus-ring after:absolute after:-inset-2.5 hover:bg-secondary hover:text-secondary focus-visible:outline-2"
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
        </div>
      )}
    </form>
  );
}

/** The first few things most parties have, each added with one tap. */
export function Suggestions({ label, items, kind, onAdd }: { label: string; items: string[]; /** What they become, for their icons. */ kind: PlanRowKind; onAdd: (item: string) => void }) {
  if (items.length === 0) return null;
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {items.map((item) => (
        <button key={item} type="button" onClick={() => onAdd(item)} className={cx(chip(false), "border-dashed pl-1.5 max-sm:pl-2")}>
          <IconTile icon={planIcon(kind, item)} size="xs" />
          {item}
          <Plus aria-hidden="true" className="size-3.5 shrink-0" />
        </button>
      ))}
    </div>
  );
}
