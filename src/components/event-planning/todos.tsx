"use client";

// The to-dos on the Planning tab: work someone does before the day, listed by
// when it's due. A date and a person are set on the row itself. Opening a row
// shows the rest. Finishing one offers to mark the supplies it covers as got.

import { useEffect, useState } from "react";
import { ArrowRight, CalendarPlus, Check, ChevronRight, CircleDashed, CircleDot, Flag, Package, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EventTabLink } from "@/components/event-tabs";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { cx } from "@/lib/utils/cx";
import { formatPlanDate, newTodo, timingLabel, todoNeedsSomeone, todosByWhen, type Todo } from "@/lib/event-planning";
import { TODO_SUGGESTIONS, dueLabel, notYet, readTodo } from "@/lib/plan-quick-add";
import { TODO_TABS } from "@/lib/shower-plan";
import { AskGuestsChip, ChipPopover, DateChip, LineField, NoteField, Option, PersonChip, QuickAdd, Suggestions, chip, useStopAsking } from "./controls";
import { EmptyList, LIST, OpenRow, ROW_BUTTON, ROW_OPEN, Row, useSettling } from "./rows";
import { GuestsBadge, SectionTop, WhoseFilter, newId, signupFor, signupGoes, usePlan, type ListFilter } from "./shared";

// What the list says when the chosen filter shows no to-dos.
const EMPTY_TEXT: Record<ListFilter, string> = {
  all: "No to-dos yet.",
  mine: "Nothing is yours yet.",
  open: "Everything has someone.",
};

/** The to-dos the filter shows. */
export function useShownTodos(): Todo[] {
  const { plan, me, filter, signupRows } = usePlan();
  return plan.todos.filter((todo) => (filter === "mine" ? todo.who.includes(me) : filter === "open" ? todoNeedsSomeone(todo, signupFor(todo, signupRows)) : true));
}

/** Changes to one to-do, and what ticking one does. */
export function useTodos() {
  const { plan, update, askRemove, signupRows } = usePlan();
  const stopAsking = useStopAsking();
  const { settling, settle, unsettle } = useSettling();
  const patch = (id: string, change: Partial<Todo>) => update((p) => ({ ...p, todos: p.todos.map((t) => (t.id === id ? { ...t, ...change } : t)) }));
  return {
    settling,
    patch,
    tick: (todo: Todo, done: boolean) => {
      patch(todo.id, { status: done ? "done" : "todo" });
      if (!done) return unsettle(todo.id);
      settle(todo.id);
      const waiting = plan.supplies.filter((s) => todo.supplyIds.includes(s.id) && !s.got);
      if (waiting.length === 0) return;
      const ids = waiting.map((s) => s.id);
      toast(waiting.length > 3 ? `Got all ${waiting.length} supplies for it too?` : `Got ${waiting.map((s) => s.label.toLowerCase()).join(", ")} too?`, {
        duration: 10_000,
        action: {
          label: "Mark as got",
          onClick: () => update((p) => ({ ...p, supplies: p.supplies.map((s) => (ids.includes(s.id) ? { ...s, got: true } : s)) })),
        },
      });
    },
    ask: (todo: Todo, asking: boolean) =>
      asking
        ? patch(todo.id, { askGuests: true, who: [] })
        : stopAsking(todo.label, signupFor(todo, signupRows), () => patch(todo.id, { askGuests: false })),
    remove: (todo: Todo) =>
      askRemove({
        title: `Remove "${todo.label}"?`,
        description: signupGoes(signupFor(todo, signupRows), todo.askGuests) || "It comes off the to-dos.",
        onConfirm: () => update((p) => ({ ...p, todos: p.todos.filter((t) => t.id !== todo.id) })),
      }),
  };
}

export type TodoActions = ReturnType<typeof useTodos>;

/** Reads a typed line for a to-do, and adds it. */
export function useAddTodo() {
  const { update, today, eventDate, hosts, guests, nameOf, label, filter, me } = usePlan();
  const people = [...hosts.map((key) => ({ key, name: nameOf(key) })), ...guests];
  const read = (text: string) => readTodo(text, { today, eventDate, people });
  return {
    parts: (text: string) => {
      const typed = read(text);
      return [...(typed.due ? [{ key: "due", text: dueLabel(typed.due, today) }] : []), ...typed.who.map((key) => ({ key, text: label(key) }))];
    },
    add: (text: string, plain: boolean) => {
      const typed = plain ? { label: text, due: null, who: [] } : read(text);
      // One added to your own list is yours.
      const who = typed.who.length === 0 && filter === "mine" ? [me] : typed.who;
      const todo = { ...newTodo(typed.label, newId()), due: typed.due, who };
      update((p) => ({ ...p, todos: [...p.todos, todo] }));
      return todo.id;
    },
    suggest: (item: string) => {
      const daysBefore = TODO_SUGGESTIONS.find((s) => s.label === item)?.daysBefore ?? 7;
      update((p) => ({ ...p, todos: [...p.todos, { ...newTodo(item, newId()), timing: { daysBefore, since: today } }] }));
    },
  };
}

export function TodoSuggestions() {
  const { plan, canEdit } = usePlan();
  const { suggest } = useAddTodo();
  if (!canEdit) return null;
  return <Suggestions label="To-dos to add" items={notYet(TODO_SUGGESTIONS, plan.todos).map((s) => s.label)} onAdd={suggest} />;
}

export function PlanTodos() {
  const { plan, filter, opened, clearOpened, today, eventDate } = usePlan();
  const actions = useTodos();
  const { add, parts } = useAddTodo();
  const [open, setOpen] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);

  // A link from a supply or the Summary opens its to-do.
  useEffect(() => {
    if (!opened || !plan.todos.some((t) => t.id === opened)) return;
    setOpen(opened);
    if (plan.todos.some((t) => t.id === opened && t.status === "done")) setShowDone(true);
    clearOpened();
  }, [opened, plan.todos, clearOpened]);

  const rows = useShownTodos();
  // One that was just ticked stays where it is for a moment.
  const groups = todosByWhen(
    rows.map((todo) => ({ ...todo, todo, status: actions.settling[todo.id] ? ("todo" as const) : todo.status })),
    today,
    eventDate,
  ).map((group) => ({ ...group, todos: group.todos.map((row) => row.todo) }));
  const left = plan.todos.filter((t) => t.status !== "done").length;
  // The one just added, so its date and person can be picked right there.
  const last = plan.todos.find((t) => t.id === added && t.status !== "done" && (!t.due || t.who.length === 0));

  return (
    <section aria-label="To-dos" className="flex max-w-3xl flex-col gap-5">
      <SectionTop title="To-dos" sub={plan.todos.length > 0 ? `${left} open · ${plan.todos.length - left} done` : undefined}>
        {plan.todos.length > 0 && <WhoseFilter />}
      </SectionTop>

      <div className="rounded-xl border border-secondary bg-primary transition-shadow focus-within:border-brand focus-within:shadow-sm">
        <QuickAdd label="Add a to-do" hint="Order the cake friday @name" read={parts} onAdd={(text, plain) => setAdded(add(text, plain))} />
        {last && (
          <div className="flex flex-wrap items-center gap-2 border-t border-secondary px-3 py-2 pl-11 text-sm duration-200 animate-in fade-in motion-reduce:animate-none">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-tertiary">
              <Check aria-hidden="true" className="size-4 shrink-0 text-mint-800 dark:text-mint-300" />
              <span className="truncate">Added {last.label}</span>
            </span>
            <DateChip what={last.label} value={last.due} onChange={(due) => actions.patch(last.id, { due, timing: null })} />
            <PersonChip action="Who does it" what={last.label} value={last.who} onChange={(who) => actions.patch(last.id, { who })} many />
          </div>
        )}
      </div>

      {groups.map((group) => {
        const done = group.id === "done";
        // With dates on none of them, one list needs no heading.
        const named = done || groups.some((other) => other.id !== "none" && other.id !== "done");
        return (
          <div key={group.id} className="flex flex-col gap-2">
            {done ? (
              <button
                type="button"
                aria-expanded={showDone}
                onClick={() => setShowDone(!showDone)}
                className="inline-flex cursor-pointer items-center gap-1.5 self-start rounded-md text-sm font-semibold text-tertiary outline-focus-ring hover:text-secondary focus-visible:outline-2 focus-visible:outline-offset-2 max-sm:min-h-11"
              >
                <ChevronRight aria-hidden="true" className={cx("size-4 transition-transform duration-150", showDone && "rotate-90")} />
                Done
                <span className="font-normal">{group.todos.length}</span>
              </button>
            ) : (
              named && <h3 className={cx("text-sm font-semibold", group.id === "late" ? "text-error-primary" : "text-secondary")}>{group.label}</h3>
            )}
            {(!done || showDone) && <TodoList label={group.label} todos={group.todos} actions={actions} open={open} setOpen={setOpen} />}
          </div>
        );
      })}

      {rows.length === 0 && (
        <EmptyList text={EMPTY_TEXT[filter]}>{filter === "all" && <TodoSuggestions />}</EmptyList>
      )}
    </section>
  );
}

export function TodoList({
  label,
  todos,
  actions,
  open,
  setOpen,
}: {
  label: string;
  todos: Todo[];
  actions: TodoActions;
  open: string | null;
  setOpen: (id: string | null) => void;
}) {
  return (
    <ul aria-label={label} className={LIST}>
      {todos.map((todo) =>
        open === todo.id ? (
          <OpenTodo key={todo.id} todo={todo} actions={actions} onClose={() => setOpen(null)} />
        ) : (
          <TodoRow key={todo.id} todo={todo} actions={actions} onOpen={() => setOpen(todo.id)} />
        ),
      )}
    </ul>
  );
}

const isLate = (todo: Todo, today: string) => Boolean(todo.due && todo.due < today && todo.status !== "done");

function TodoTick({ todo, actions, className }: { todo: Todo; actions: TodoActions; className?: string }) {
  const { ready } = usePlan();
  return (
    <Checkbox
      aria-label={`${todo.label} is done`}
      size="md"
      isSelected={todo.status === "done"}
      // Regibee can see this one is done, so there's nothing to tick.
      isDisabled={ready?.isDone(todo) ?? false}
      onChange={(done) => actions.tick(todo, done)}
      // A finger needs more room than the box.
      className={cx("relative z-1 shrink-0 transition-transform duration-150 after:absolute after:-inset-2.5 active:scale-90", className)}
    />
  );
}

function TodoRow({ todo, actions, onOpen }: { todo: Todo; actions: TodoActions; onOpen: () => void }) {
  const { plan, today, hosts, signupRows } = usePlan();
  const done = todo.status === "done";
  const late = isLate(todo, today);
  const signup = signupFor(todo, signupRows);
  const supplies = plan.supplies.filter((s) => todo.supplyIds.includes(s.id)).length;
  // The tab where it's done, like Guests for the guest list.
  const opens = !done && todo.key ? TODO_TABS[todo.key] : undefined;
  const setDue = (due: string | null) => actions.patch(todo.id, { due, timing: null });
  return (
    <Row leaving={actions.settling[todo.id] === "leaving"}>
      <TodoTick todo={todo} actions={actions} className="mt-2 max-sm:mt-3" />
      <div className="flex min-h-9 min-w-0 flex-1 flex-col justify-center gap-0.5 max-sm:min-h-11">
        <button type="button" data-row={todo.id} onClick={onOpen} className={ROW_OPEN}>
          <span className={cx("font-medium transition-colors duration-200", done ? "text-tertiary line-through" : "text-primary")}>{todo.label}</span>
          {!done && todo.priority === "high" && (
            <span title="High priority">
              <Flag aria-hidden="true" className="ml-1.5 inline size-3.5 fill-current text-fg-error-secondary" />
              <span className="sr-only">, high priority</span>
            </span>
          )}
        </button>
        {!done && (todo.due || todo.timing || todo.status === "doing" || supplies > 0 || todo.note || opens) && (
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-tertiary">
            {todo.due ? (
              <DateChip
                what={todo.label}
                value={todo.due}
                onChange={setDue}
                className={cx(
                  ROW_BUTTON,
                  "cursor-pointer rounded-sm outline-focus-ring after:absolute after:-inset-1.5 hover:underline focus-visible:outline-2",
                  late ? "font-medium text-error-primary" : "text-tertiary",
                )}
                face={late ? `Was due ${formatPlanDate(todo.due)}` : dueLabel(todo.due, today)}
              />
            ) : (
              todo.timing && <span>{timingLabel(todo.timing.daysBefore)}</span>
            )}
            {todo.status === "doing" && (
              <span className="inline-flex items-center gap-1">
                <CircleDot aria-hidden="true" className="size-3.5" />
                In progress
              </span>
            )}
            {supplies > 0 && (
              <span className="inline-flex items-center gap-1">
                <Package aria-hidden="true" className="size-3.5" />
                {supplies} {supplies === 1 ? "supply" : "supplies"}
              </span>
            )}
            {opens && (
              <EventTabLink tab={opens.tab} className={cx(ROW_BUTTON, "inline-flex items-center gap-1 font-medium text-brand-tertiary after:absolute after:-inset-1.5 hover:underline")}>
                {opens.label}
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </EventTabLink>
            )}
            {todo.note && <span className="max-w-full truncate">{todo.note}</span>}
          </div>
        )}
      </div>
      {!done && !todo.due && !todo.timing && (
        // On a phone, the date is in the open row.
        <DateChip
          what={todo.label}
          value={null}
          onChange={setDue}
          className={cx(
            ROW_BUTTON,
            "flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg-quaternary opacity-0 outline-focus-ring transition-opacity group-hover:opacity-100 hover:text-secondary focus-visible:opacity-100 focus-visible:outline-2 aria-expanded:opacity-100 max-sm:hidden",
          )}
          face={<CalendarPlus aria-hidden="true" className="size-4.5" />}
        />
      )}
      {signup ? (
        <span className="shrink-0 self-center">
          <GuestsBadge row={signup} />
        </span>
      ) : (
        (todo.who.length > 0 || (!done && hosts.length > 1)) && (
          <PersonChip action="Who does it" what={todo.label} value={todo.who} onChange={(who) => actions.patch(todo.id, { who })} many compact />
        )
      )}
    </Row>
  );
}

function OpenTodo({ todo, actions, onClose }: { todo: Todo; actions: TodoActions; onClose: () => void }) {
  const { plan, signupRows, go } = usePlan();
  const set = (change: Partial<Todo>) => actions.patch(todo.id, change);
  const supplies = plan.supplies.filter((s) => todo.supplyIds.includes(s.id));
  const opens = todo.status !== "done" && todo.key ? TODO_TABS[todo.key] : undefined;
  const high = todo.priority === "high";
  return (
    <OpenRow
      id={todo.id}
      label={todo.label}
      onClose={onClose}
      menuLabel={`More actions for ${todo.label}`}
      actions={[
        ...(todo.status === "done"
          ? []
          : [todo.status === "doing" ? { id: "todo", label: "Not started", icon: CircleDashed } : { id: "doing", label: "In progress", icon: CircleDot }]),
        { id: "remove", label: "Remove", icon: Trash2, destructive: true },
      ]}
      onAction={(id) => (id === "remove" ? actions.remove(todo) : set({ status: id === "doing" ? "doing" : "todo" }))}
    >
      <div className="flex items-start gap-3">
        <TodoTick todo={todo} actions={actions} className="mt-1" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <LineField label="To-do" value={todo.label} onSave={(label) => set({ label })} onEnter={onClose} required maxLength={140} className="text-lg font-semibold sm:text-md" />
          <NoteField label="Note" value={todo.note ?? ""} onSave={(note) => set({ note: note || null })} placeholder="Add a note" maxLength={500} className="text-secondary" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2 sm:pl-8">
        <DateChip what={todo.label} value={todo.due} onChange={(due) => set({ due, timing: null })} />
        {!todo.askGuests && <PersonChip action="Who does it" what={todo.label} value={todo.who} onChange={(who) => set({ who })} many />}
        <button type="button" aria-pressed={high} onClick={() => set({ priority: high ? "medium" : "high" })} className={chip(high)}>
          <Flag aria-hidden="true" className={cx("size-4 shrink-0", high && "fill-current text-fg-error-secondary")} />
          High priority
        </button>
        <SuppliesChip what={todo.label} value={todo.supplyIds} onChange={(supplyIds) => set({ supplyIds })} />
        <AskGuestsChip
          what={todo.label}
          help="Ask guests to help"
          asking={todo.askGuests}
          signup={signupFor(todo, signupRows)}
          needed={todo.needed}
          onNeeded={(needed) => set({ needed })}
          onAsk={(ask) => actions.ask(todo, ask)}
        />
      </div>
      {supplies.length > 0 && (
        <ul aria-label="Supplies it covers" className="flex flex-wrap gap-x-4 gap-y-1 sm:pl-8">
          {supplies.map((supply) => (
            <li key={supply.id}>
              <button
                type="button"
                onClick={() => go("supplies", supply.id)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm text-sm text-secondary outline-focus-ring hover:underline focus-visible:outline-2 max-sm:min-h-11"
              >
                {supply.got ? (
                  <Check aria-hidden="true" className="size-3.5 text-mint-800 dark:text-mint-300" />
                ) : (
                  <Package aria-hidden="true" className="size-3.5 text-fg-quaternary" />
                )}
                {supply.label}
                {supply.got && <span className="sr-only">, got</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {opens && (
        <EventTabLink tab={opens.tab} className="inline-flex items-center gap-1 self-start text-sm font-medium text-brand-secondary hover:underline max-sm:min-h-11 sm:pl-8">
          {opens.label}
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </EventTabLink>
      )}
    </OpenRow>
  );
}

/** The supplies a to-do covers, or a time uses. */
export function SuppliesChip({ what, value, onChange, empty = "Supplies", some }: { what: string; value: string[]; onChange: (ids: string[]) => void; empty?: string; /** What it says with some picked, in place of "2 supplies". */ some?: (count: number) => string }) {
  const { plan } = usePlan();
  if (plan.supplies.length === 0) return null;
  return (
    <ChipPopover
      label={`${what}: choose its supplies`}
      className={chip(value.length > 0)}
      face={
        <>
          <Package aria-hidden="true" className="size-4 shrink-0" />
          {value.length === 0 ? empty : some ? some(value.length) : `${value.length} ${value.length === 1 ? "supply" : "supplies"}`}
        </>
      }
    >
      <div className="flex flex-col py-0.5">
        {plan.supplies.map((supply) => {
          const on = value.includes(supply.id);
          return (
            <Option key={supply.id} on={on} onPick={() => onChange(on ? value.filter((id) => id !== supply.id) : [...value, supply.id])}>
              <span className="truncate">{supply.label}</span>
            </Option>
          );
        })}
      </div>
    </ChipPopover>
  );
}
