"use client";

// The first thing on the Planning tab: what to do next and what's left to
// get, ready to tick, date and hand out right here. Beside them, the place,
// the theme, who's coming and the costs, then the hosts' notes.

import { useState, type ReactNode } from "react";
import { ChevronRight, DollarSign, MapPin, NotebookPen, Palette, SlidersHorizontal, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EventTabLink } from "@/components/event-tabs";
import { ReadOnly } from "@/components/read-only";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { cx } from "@/lib/utils/cx";
import {
  costLines,
  daysBetween,
  formatClock,
  formatDollars,
  likelyTotal,
  shortName,
  sortByDue,
  sortSchedule,
  splitCosts,
  venueFit,
  type PlanNote,
} from "@/lib/event-planning";
import { choicesLine } from "@/lib/shower-plan";
import { LineField, NoteField, QuickAdd } from "./controls";
import { roughly } from "./costs";
import { EmptyList, LIST } from "./rows";
import { Card, HeadcountNotice, TEXT_BUTTON, WhoseFilter, newId, usePlan, type PlanSection } from "./shared";
import { SupplyRow, useShownSupplies, useSupplies } from "./supplies";
import { ThemeColors } from "./theme";
import { TodoList, TodoSuggestions, useAddTodo, useShownTodos, useTodos } from "./todos";

/** How many to-dos and supplies show before "See all". */
const FEW = 5;

export function PlanSummary() {
  const { plan, canEdit, go, ready, eventDate, today, hosts } = usePlan();
  const done = plan.todos.filter((t) => t.status === "done").length;
  const days = eventDate ? daysBetween(today, eventDate) : null;
  const share = plan.todos.length > 0 ? done / plan.todos.length : 0;

  return (
    <div className="flex flex-col gap-6">
      {((days !== null && days >= 0) || plan.todos.length > 0 || hosts.length > 1 || (canEdit && ready)) && (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex-1">
            {days !== null && days >= 0 && (
              <p className="font-display text-xl font-semibold whitespace-nowrap text-primary sm:text-2xl">{days === 0 ? "It's today" : days === 1 ? "1 day to go" : `${days} days to go`}</p>
            )}
            {plan.todos.length > 0 && (
              <p className="flex flex-wrap items-center gap-x-2.5 text-sm text-tertiary max-sm:gap-y-1">
                <span aria-hidden="true" className="h-1.5 w-28 overflow-hidden rounded-full bg-tertiary">
                  <span className="block h-full rounded-full bg-mint-500 transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{ width: `${share * 100}%` }} />
                </span>
                {done === plan.todos.length ? "Every to-do is done" : `${done} of ${plan.todos.length} to-dos done`}
              </p>
            )}
            {ready?.choices && <p className="mt-1 text-sm text-tertiary">{choicesLine(ready.choices)}</p>}
          </div>
          {/* On a phone, the button stays beside the days left and the filter goes under both. */}
          <div className="contents sm:flex sm:flex-row-reverse sm:items-center sm:gap-2">
            {canEdit && ready && (
              <Button variant="outline" onClick={() => go("setup")}>
                <span className="inline-flex items-center gap-1.5">
                  <SlidersHorizontal className="size-4" />
                  {ready.choices ? "Change the plan" : "Ready-made plan"}
                </span>
              </Button>
            )}
            <WhoseFilter />
          </div>
        </div>
      )}
      {canEdit && <HeadcountNotice />}

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-8">
          <NextUp />
          <StillToGet />
          <TheDay />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <Glance />
          <ReadOnly on={!canEdit}>
            <Notes />
          </ReadOnly>
        </div>
      </div>
    </div>
  );
}

/** A heading with a link to the whole list. The link stays live for a host who can't edit. */
function Block({ title, all, to, aside, children }: { title: string; all?: string; to: PlanSection; /** Another link beside "See all". */ aside?: ReactNode; children: ReactNode }) {
  const { go, canEdit } = usePlan();
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <div className="flex min-h-6 items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-primary">{title}</h2>
        <span className="flex items-center gap-4">
          {aside}
          {all && (
            <button type="button" onClick={() => go(to)} className={TEXT_BUTTON}>
              {all}
            </button>
          )}
        </span>
      </div>
      <ReadOnly on={!canEdit}>{children}</ReadOnly>
    </section>
  );
}

function NextUp() {
  const { plan, filter } = usePlan();
  const actions = useTodos();
  const { add, parts } = useAddTodo();
  const [open, setOpen] = useState<string | null>(null);
  // One that was just ticked stays for a moment, then the next one takes its place.
  const left = sortByDue(useShownTodos().filter((todo) => todo.status !== "done" || actions.settling[todo.id]));
  const few = left.filter((todo, i) => i < FEW || todo.id === open);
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
          <EmptyList text={filter === "all" ? "Every to-do is done." : filter === "mine" ? "Nothing is yours right now." : "Everything has someone."} />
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
    <Block title="Still to get" to="supplies" all={left.length > FEW ? `See all ${left.length}` : "See all"}>
      <ul aria-label="Still to get" className={LIST}>
        {left.slice(0, FEW).map((supply) => (
          <SupplyRow key={supply.id} supply={supply} actions={actions} onOpen={() => go("supplies", supply.id)} />
        ))}
      </ul>
    </Block>
  );
}

function TheDay() {
  const { plan, me, filter, label, go } = usePlan();
  const rows = sortSchedule(plan.schedule).filter((row) => (filter === "mine" ? row.who === me : filter === "open" ? !row.who : true));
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
      <ul aria-label="The day" className="flex flex-col gap-1.5 rounded-xl border border-secondary bg-primary px-4 py-3 text-sm">
        {rows.map((row) => (
          <li key={row.id} className="flex items-baseline gap-3">
            <span className="w-18 shrink-0 text-right text-tertiary tabular-nums">{formatClock(row.time)}</span>
            <span className="min-w-0 flex-1 text-primary">{row.label}</span>
            {row.who && <span className="max-w-2/5 shrink-0 truncate text-tertiary">{shortName(row.who, label(row.who))}</span>}
          </li>
        ))}
      </ul>
    </Block>
  );
}

// ── At a glance ──────────────────────────────────────────────

const GLANCE = "group flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-3 text-left outline-focus-ring transition-colors hover:bg-primary_hover focus-visible:outline-2 focus-visible:-outline-offset-2";

function GlanceFace({ icon, title, children, set = true }: { icon: ReactNode; title: string; children?: ReactNode; /** False when it's still to decide. */ set?: boolean }) {
  return (
    <>
      <span aria-hidden="true" className={cx("flex size-9 shrink-0 items-center justify-center rounded-full", set ? "bg-brand-primary text-brand-secondary" : "border border-dashed border-primary text-fg-quaternary")}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cx("block truncate font-medium", set ? "text-primary" : "text-secondary")}>{title}</span>
        {children && <span className="block text-sm text-tertiary">{children}</span>}
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-fg-quaternary transition-transform group-hover:translate-x-0.5" />
    </>
  );
}

/** The place, the theme, the guests and the costs, each a step from its own page. */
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
    <div className="flex flex-col divide-y divide-secondary overflow-hidden rounded-2xl border border-secondary bg-primary">
      <button type="button" onClick={() => go("place")} className={GLANCE}>
        <GlanceFace icon={<MapPin className="size-4.5" />} title={placeName ?? "Pick a place"} set={placeName !== null}>
          {place
            ? [place.fits && `Fits about ${place.fits}`, fit === "tight" && "tight if everyone comes", fit === "small" && "too small"].filter(Boolean).join(" · ")
            : plan.venues.length > 0 && `${plan.venues.length} to choose from`}
        </GlanceFace>
      </button>
      <button type="button" onClick={() => go("theme")} className={GLANCE}>
        <GlanceFace icon={<Palette className="size-4.5" />} title={theme.name || "Choose a theme"} set={theme.name !== ""}>
          {theme.colors.length > 0 && (
            <span className="mt-1 block">
              <ThemeColors colors={theme.colors} size="size-4" />
            </span>
          )}
        </GlanceFace>
      </button>
      <EventTabLink tab="guests" className={GLANCE}>
        <GlanceFace icon={<Users className="size-4.5" />} title={`${count.coming} coming`}>
          {[count.kids > 0 && `${count.coming - count.kids} adults, ${count.kids} ${count.kids === 1 ? "kid" : "kids"}`, count.waiting > 0 && `${count.waiting} haven't answered`]
            .filter(Boolean)
            .join(" · ")}
        </GlanceFace>
      </EventTabLink>
      <button type="button" onClick={() => go("costs")} className={GLANCE}>
        <GlanceFace icon={<DollarSign className="size-4.5" />} title={total > 0 ? `${formatDollars(total)} so far` : likely > 0 ? `About ${formatDollars(roughly(likely))}` : "No costs yet"} set={total > 0 || likely > 0}>
          {[total > 0 && likely > total && `About ${formatDollars(roughly(likely))} in all`, total > 0 && splitters.length > 1 && `${formatDollars(each)} each`].filter(Boolean).join(" · ")}
        </GlanceFace>
      </button>
    </div>
  );
}

// ── Notes ────────────────────────────────────────────────────

function Notes() {
  const { plan, update, askRemove } = usePlan();
  const set = (id: string, change: Partial<PlanNote>) => update((p) => ({ ...p, notes: p.notes.map((n) => (n.id === id ? { ...n, ...change } : n)) }));
  return (
    <Card icon={<NotebookPen aria-hidden="true" className="size-4.5 text-tertiary" />} title="Notes">
      <ul className="flex flex-col gap-3 empty:hidden">
        {plan.notes.map((note) => (
          <li key={note.id} className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <LineField label="Title" value={note.title} onSave={(title) => set(note.id, { title })} required maxLength={100} className="text-md font-semibold sm:text-sm" />
              <NoteField label={`${note.title}: note`} value={note.body} onSave={(body) => set(note.id, { body })} placeholder="Write more" maxLength={4000} className="text-secondary" />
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
          </li>
        ))}
      </ul>
      <QuickAdd
        label="Add a note"
        className="-mx-4 -mb-4 border-t border-secondary"
        onAdd={(text) =>
          update((p) => ({
            ...p,
            // A long one keeps all its words: the title only holds 100.
            notes: [...p.notes, { id: newId(), title: text.slice(0, 100), body: text.length > 100 ? text : "", onSheet: false, key: null }],
          }))
        }
      />
    </Card>
  );
}
