"use client";

// The first thing on the Planning tab: the theme's picture with the countdown,
// the place, the guests, the theme and the costs, then what to do next, the
// day, what's left to get, ready to tick, date and hand out right here, and
// who's helping, to send each person their part.
// The hosts' notes are folded away until someone opens one.

import { useMemo, useState, type ReactNode } from "react";
import { ChevronDown, SlidersHorizontal, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EventTabLink } from "@/components/event-tabs";
import { ReadOnly } from "@/components/read-only";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { cx } from "@/lib/utils/cx";
import {
  costLines,
  dayRows,
  daysBetween,
  formatClock,
  formatDollars,
  formatPlanDate,
  likelyTotal,
  runsTime,
  shortName,
  sortByDue,
  splitCosts,
  untilLabel,
  venueFit,
  type PlanNote,
} from "@/lib/event-planning";
import { handOut, helperLine, helperText, planHelpers, type Helper } from "@/lib/event-planning-helper";
import { sceneForTheme } from "@/lib/event-plan-scene";
import { eventScene, scenePicture } from "@/lib/event-scenes";
import { iconFor, type PlanIcon } from "@/lib/plan-icons";
import { LineField, NoteField, QuickAdd } from "./controls";
import { roughly } from "./costs";
import { IconTile, timeIcon } from "./icons";
import { EmptyList } from "./rows";
import { ShareText } from "./share-text";
import { Card, Face, HeadcountNotice, TEXT_BUTTON, WhoseFilter, filterPerson, newId, shownBy, useEmptyText, usePlan, type PlanSection } from "./shared";
import { SUPPLY_GRID, SupplyTile, useShownSupplies, useSupplies } from "./supplies";
import { ThemeColors } from "./theme";
import { TodoList, TodoSuggestions, useAddTodo, useShownTodos, useTodos } from "./todos";

/** How many to-dos and supplies show before "See all". */
const FEW_TODOS = 5;
const FEW_SUPPLIES = 6;

export function PlanSummary() {
  const { canEdit } = usePlan();
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Hero />
        <Glance />
      </div>
      <WhoseFilter />
      {canEdit && <HeadcountNotice />}

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-8">
          <NextUp />
          <TheDay />
        </div>
        <div className="flex min-w-0 flex-col gap-8">
          <StillToGet />
          <Helpers />
          <ReadOnly on={!canEdit}>
            <Notes />
          </ReadOnly>
        </div>
      </div>
    </div>
  );
}

/** How much is done, as a ring with the count inside. */
function DoneRing({ done, total }: { done: number; total: number }) {
  return (
    <span className="relative flex size-17 shrink-0 items-center justify-center">
      <svg aria-hidden="true" viewBox="0 0 68 68" className="absolute inset-0 -rotate-90">
        <circle cx="34" cy="34" r="30" fill="none" strokeWidth="7" className="stroke-(--color-bg-tertiary)" />
        {done > 0 && (
          <circle
            cx="34"
            cy="34"
            r="30"
            fill="none"
            strokeWidth="7"
            strokeLinecap="round"
            pathLength={1}
            strokeDasharray={`${done / total} 1`}
            className="stroke-mint-500 transition-[stroke-dasharray] duration-500 ease-out motion-reduce:transition-none"
          />
        )}
      </svg>
      <span aria-hidden="true" className="text-sm font-semibold text-primary tabular-nums">
        {done}/{total}
      </span>
      <span className="sr-only">{done === total ? "Every to-do is done" : `${done} of ${total} to-dos done`}</span>
    </span>
  );
}

/** The countdown over the theme's picture: the scene named like it, or the invitation's. */
function Hero() {
  const { plan, canEdit, go, ready, eventDate, today, sceneInUse } = usePlan();
  const done = plan.todos.filter((t) => t.status === "done").length;
  const left = eventDate ? daysBetween(today, eventDate) : null;
  const days = left !== null && left >= 0 ? left : null;
  const change = canEdit && ready !== null;
  if (days === null && plan.todos.length === 0 && !change) return null;
  const scene = sceneForTheme(plan.theme.name) ?? eventScene(sceneInUse);
  return (
    <div className={cx("relative flex flex-col items-center justify-center gap-3 overflow-hidden rounded-3xl bg-brand-primary p-3 sm:p-5", scene && "min-h-60 sm:min-h-72")}>
      {scene && (
        // eslint-disable-next-line @next/next/no-img-element -- a scene's own file, already the right size
        <img src={scenePicture(scene.id, "wide")} alt="" className="absolute inset-0 size-full object-cover object-bottom" />
      )}
      {(days !== null || plan.todos.length > 0) && (
        <div className="relative flex items-center gap-3.5 rounded-2xl bg-primary py-3 pr-5 pl-3">
          {plan.todos.length > 0 && <DoneRing done={done} total={plan.todos.length} />}
          <div className="min-w-0">
            <p className="font-display text-2xl leading-tight font-semibold text-primary sm:text-3xl">
              {days === null ? "To-dos done" : days === 0 ? "It's today" : days === 1 ? "1 day to go" : `${days} days to go`}
            </p>
            {/* What the ready-made plan was made for. */}
            {ready?.choices && <p className="text-sm text-tertiary">{ready.kind.line(ready.choices)}</p>}
          </div>
        </div>
      )}
      {change && (
        <span className="relative sm:absolute sm:top-4 sm:right-4">
          <Button variant="outline" onClick={() => go("setup")}>
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="size-4" />
              {ready.choices ? "Change the plan" : "Ready-made plan"}
            </span>
          </Button>
        </span>
      )}
    </div>
  );
}

/** A heading with a link to the whole list. The link stays live for a host who can't edit. */
function Block({
  title,
  all,
  to,
  aside,
  readable = false,
  children,
}: {
  title: string;
  all?: string;
  to?: PlanSection;
  /** Another link beside "See all". */
  aside?: ReactNode;
  /** Its rows open for a host who can't plan too, so it leaves out what changes the plan itself. */
  readable?: boolean;
  children: ReactNode;
}) {
  const { go, canEdit } = usePlan();
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-primary">{title}</h2>
        <span className="flex items-center gap-4">
          {aside}
          {all && to && (
            <button type="button" onClick={() => go(to)} className={TEXT_BUTTON}>
              {all}
            </button>
          )}
        </span>
      </div>
      <ReadOnly on={!canEdit && !readable}>{children}</ReadOnly>
    </section>
  );
}

function NextUp() {
  const { plan } = usePlan();
  const emptyText = useEmptyText("Every to-do is done.");
  const actions = useTodos();
  const { add, parts } = useAddTodo();
  const [open, setOpen] = useState<string | null>(null);
  // One that was just ticked stays for a moment, then the next one takes its place.
  const left = sortByDue(useShownTodos().filter((todo) => todo.status !== "done" || actions.settling[todo.id]));
  const few = left.filter((todo, i) => i < FEW_TODOS || todo.id === open);
  return (
    <Block title="Next up" to="todos" all={plan.todos.length > 0 ? (left.length > few.length ? `See all ${left.length}` : "See all") : undefined}>
      <div className="flex flex-col gap-2">
        {few.length > 0 ? (
          <TodoList label="Next up" todos={few} actions={actions} open={open} setOpen={setOpen} />
        ) : plan.todos.length === 0 ? (
          <EmptyList text="What has to happen before the party?">
            <TodoSuggestions />
          </EmptyList>
        ) : (
          <EmptyList text={emptyText} />
        )}
        <div className="rounded-xl border border-secondary bg-primary transition-shadow focus-within:border-brand focus-within:shadow-sm">
          <QuickAdd label="Add a to-do" hint="Order the cake friday @name" read={parts} onAdd={add} />
        </div>
      </div>
    </Block>
  );
}

function StillToGet() {
  const { plan, go } = usePlan();
  const actions = useSupplies();
  // Ones ticked here stay until the host leaves, so the list doesn't move under the pointer.
  const [gotBefore] = useState(() => new Set(plan.supplies.filter((s) => s.got).map((s) => s.id)));
  const left = useShownSupplies().filter((supply) => !gotBefore.has(supply.id) && (!supply.got || supply.source !== "place"));
  if (left.length === 0) return null;
  return (
    <Block title="Still to get" to="supplies" all={left.length > FEW_SUPPLIES ? `See all ${left.length}` : "See all"}>
      <ul aria-label="Still to get" className={cx(SUPPLY_GRID, "lg:grid-cols-2!")}>
        {left.slice(0, FEW_SUPPLIES).map((supply) => (
          <SupplyTile key={supply.id} supply={supply} actions={actions} onOpen={() => go("supplies", supply.id)} />
        ))}
      </ul>
    </Block>
  );
}

/** Everyone else who has something on the plan, and a button to send each of them their part (src/lib/event-planning-helper.ts). */
function Helpers() {
  const { plan, me, hosts, filter, eventDate, startTime, endTime, eventPlace } = usePlan();
  const input = useMemo(() => ({ plan, eventDate, startTime, endTime, eventPlace }), [plan, eventDate, startTime, endTime, eventPlace]);
  const person = filterPerson(filter);
  const helpers = useMemo(() => planHelpers(input, { me, hosts }), [input, me, hosts]).filter((helper) => person === null || helper.key === person);
  if (helpers.length === 0) return null;
  return (
    <Block title="Helpers" readable>
      <ul aria-label="Helpers" className="divide-y divide-secondary rounded-2xl border border-secondary bg-primary">
        {helpers.map((helper) => (
          <HelperRow key={helper.key} helper={helper} input={input} />
        ))}
      </ul>
    </Block>
  );
}

function HelperRow({ helper, input }: { helper: Helper; input: Parameters<typeof helperText>[1] }) {
  const { update, nameOf, today, eventName, eventWhen, canEdit } = usePlan();
  const [open, setOpen] = useState(false);
  const { key, sent } = helper;
  const name = nameOf(key);
  const text = helperText(helper, input, { title: eventName, when: eventWhen });
  // Once it's sent there's nothing to do until it changes.
  const waiting = !sent || sent.changed;
  const again = sent ? " again" : "";
  // The date stays on one line where the words wrap.
  const on = sent && formatPlanDate(sent.on).replace(" ", "\u00a0");
  return (
    <li className="flex flex-col">
      <div className="flex items-center gap-2 py-2 pr-3 pl-1.5">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl px-1.5 py-1 text-left outline-focus-ring transition-colors hover:bg-primary_hover focus-visible:outline-2 focus-visible:-outline-offset-2"
        >
          <Face who={key} />
          <span className="min-w-0">
            <span className="block truncate font-medium text-primary">{name}</span>
            <span className="block text-sm text-tertiary">{helperLine(helper)}</span>
            {sent && <span className={cx("block text-sm", sent.changed ? "font-medium text-warning-primary" : "text-tertiary")}>{sent.changed ? `Changed since ${on}` : `Sent ${on}`}</span>}
          </span>
        </button>
        {canEdit && (
          <ShareText
            title={eventName}
            text={() => text}
            copyLabel={`Copy${again}`}
            shareLabel={`Send${again}`}
            whose={`${shortName(key, name)}'s part`}
            failed="Couldn't copy it."
            variant={waiting ? "outline" : "ghost"}
            onSent={() => {
              const part = handOut(input, key, today);
              update((p) => ({ ...p, handedOut: { ...p.handedOut, [key]: part } }));
            }}
          />
        )}
      </div>
      {open && <p className="mx-3 mb-3 rounded-xl bg-secondary px-3 py-2.5 text-sm whitespace-pre-line text-secondary">{text}</p>}
    </li>
  );
}

/** The day at a glance: an icon for each time. On a phone it scrolls sideways. */
function TheDay() {
  const { plan, filter, startTime, endTime, go } = usePlan();
  const rows = dayRows(plan.schedule, startTime, endTime)
    .map(({ row }) => row)
    .filter((row) => {
      const who = runsTime(row, plan);
      return shownBy(filter, who ? [who] : [], who === null);
    });
  if (rows.length === 0) return null;
  return (
    <Block
      title="The day"
      to="schedule"
      all="See all"
      aside={
        <button type="button" onClick={() => go("sheet")} className={TEXT_BUTTON}>
          Day-of sheet
        </button>
      }
    >
      <ul
        aria-label="The day"
        className="scrollbar-hide flex gap-1 overflow-x-auto rounded-2xl border border-secondary bg-primary p-2 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] sm:gap-y-2"
      >
        {rows.map((row) => {
          const until = untilLabel(row, endTime);
          return (
            <li key={row.id} className="w-24 shrink-0 sm:w-auto">
              <button
                type="button"
                title={until ? `${row.label}, ${until.toLowerCase()}` : row.label}
                onClick={() => go("schedule", row.id)}
                className="flex size-full cursor-pointer flex-col items-center gap-1.5 rounded-xl px-1 py-2 text-center outline-focus-ring transition-colors hover:bg-primary_hover focus-visible:outline-2 focus-visible:-outline-offset-2"
              >
                <span className="text-xs text-tertiary tabular-nums">{formatClock(row.time)}</span>
                <IconTile icon={timeIcon(row, plan)} size="lg" className="rounded-full" />
                <span className="line-clamp-2 text-sm leading-tight font-medium text-primary">{row.label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Block>
  );
}

// ── At a glance ──────────────────────────────────────────────

const GLANCE =
  "flex min-w-0 cursor-pointer flex-col gap-2.5 rounded-2xl border border-secondary bg-primary p-3 text-left outline-focus-ring transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 sm:flex-row sm:items-center";

function GlanceFace({ icon, title, children, set = true }: { icon: PlanIcon; title: string; children?: ReactNode; /** False when it's still to decide. */ set?: boolean }) {
  return (
    <>
      <IconTile icon={icon} className={cx(!set && "opacity-60")} />
      <span className="w-full min-w-0">
        <span className={cx("block truncate font-semibold", set ? "text-primary" : "text-secondary")}>{title}</span>
        {children && <span className="block truncate text-sm text-tertiary">{children}</span>}
      </span>
    </>
  );
}

/** The place, the guests, the theme and the costs, each a step from its own page. */
function Glance() {
  const { plan, count, hosts, go, eventPlace } = usePlan();
  const place = plan.venues.find((v) => v.id === plan.pickedVenue);
  const fit = place ? venueFit(place.fits, count) : null;
  // With nothing picked here, the place on the invitation is the one.
  const placeName = place?.name ?? (plan.venues.length === 0 ? eventPlace.name : null);
  const splitters = plan.splitBetween ?? hosts;
  const { total, each } = splitCosts(costLines(plan), splitters);
  const likely = likelyTotal(plan);
  const { theme } = plan;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <button type="button" onClick={() => go("place")} className={GLANCE}>
        <GlanceFace icon={{ name: "pin", tone: "place" }} title={placeName ?? "Pick a place"} set={placeName !== null}>
          {place ? (fit === "small" ? "Too small" : fit === "tight" ? "Tight if all come" : place.fits && `Fits about ${place.fits}`) : plan.venues.length > 0 && `${plan.venues.length} to choose from`}
        </GlanceFace>
      </button>
      <EventTabLink tab="guests" className={GLANCE}>
        <GlanceFace icon={{ name: "guests", tone: "people" }} title={`${count.coming} going`}>
          {count.waiting > 0 ? `${count.waiting} to answer` : count.kids > 0 && `${count.kids} ${count.kids === 1 ? "kid" : "kids"}`}
        </GlanceFace>
      </EventTabLink>
      <button type="button" onClick={() => go("theme")} className={GLANCE}>
        <GlanceFace icon={{ name: "paint", tone: "decor" }} title={theme.name || "Choose a theme"} set={theme.name !== ""}>
          {theme.colors.length > 0 && <ThemeColors colors={theme.colors} size="size-4" />}
        </GlanceFace>
      </button>
      <button type="button" onClick={() => go("costs")} className={GLANCE}>
        <GlanceFace icon={{ name: "wallet", tone: "food" }} title={total > 0 ? `${formatDollars(total)} spent` : likely > 0 ? `About ${formatDollars(roughly(likely))}` : "No costs yet"} set={total > 0 || likely > 0}>
          {total > 0 && (likely > total ? `of about ${formatDollars(roughly(likely))}` : splitters.length > 1 && `${formatDollars(each)} each`)}
        </GlanceFace>
      </button>
    </div>
  );
}

// ── Notes ────────────────────────────────────────────────────

function Notes() {
  const { plan, update } = usePlan();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Card title="Good to know">
      <ul className="-mx-1.5 flex flex-col empty:hidden">
        {plan.notes.map((note) => (
          <NoteRow key={note.id} note={note} open={open === note.id} onToggle={() => setOpen(open === note.id ? null : note.id)} />
        ))}
      </ul>
      <QuickAdd
        label="Add a note"
        className="-mx-4 -mb-4 border-t border-secondary"
        onAdd={(text) => {
          const id = newId();
          update((p) => ({
            ...p,
            // A long one keeps all its words: the title only holds 100.
            notes: [...p.notes, { id, title: text.slice(0, 100), body: text.length > 100 ? text : "", onSheet: false, key: null }],
          }));
          // Open, to write more.
          setOpen(id);
        }}
      />
    </Card>
  );
}

function NoteRow({ note, open, onToggle }: { note: PlanNote; open: boolean; onToggle: () => void }) {
  const { update, askRemove } = usePlan();
  const set = (change: Partial<PlanNote>) => update((p) => ({ ...p, notes: p.notes.map((n) => (n.id === note.id ? { ...n, ...change } : n)) }));
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl px-1.5 py-1 text-left outline-focus-ring transition-colors hover:bg-primary_hover focus-visible:outline-2 focus-visible:-outline-offset-2"
      >
        <IconTile icon={iconFor(note.title) ?? { name: "notebook", tone: "day" }} size="sm" />
        <span className="min-w-0 flex-1 font-medium text-primary">{note.title}</span>
        <ChevronDown aria-hidden="true" className={cx("size-4 shrink-0 text-fg-quaternary transition-transform duration-150 motion-reduce:transition-none", open && "rotate-180")} />
      </button>
      {open && (
        <div className="flex items-start gap-2 pt-1 pr-1.5 pb-3 pl-11.5">
          <div className="min-w-0 flex-1">
            <LineField label="Title" value={note.title} onSave={(title) => set({ title })} required maxLength={100} className="text-md font-semibold sm:text-sm" />
            <NoteField label={`${note.title}: note`} value={note.body} onSave={(body) => set({ body })} placeholder="Write more" maxLength={4000} className="text-secondary" />
          </div>
          <RowActionsMenu
            label={`More actions for ${note.title}`}
            actions={[{ id: "remove", label: "Remove", icon: Trash2, destructive: true }]}
            onAction={() =>
              askRemove({
                title: `Remove "${note.title}"?`,
                description: "The note is deleted.",
                onConfirm: () => update((p) => ({ ...p, notes: p.notes.filter((n) => n.id !== note.id) })),
              })
            }
          />
        </div>
      )}
    </li>
  );
}
