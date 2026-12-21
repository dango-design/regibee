// The to-dos on the app's Planning tab: work someone does before the day,
// listed by when it's due. The website's are in
// src/components/event-planning/todos.tsx. A tap on a row opens it where it
// is. Finishing one offers to mark the supplies it covers as got.

import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { daysBetween, formatPlanDate, newTodo, timingLabel, todoNeedsSomeone, todosByWhen, type Todo } from "@shared/event-planning";
import type { EventTab } from "@shared/event-tabs";
import { dueChoices, dueLabel, notYet, readTodo, TODO_SUGGESTIONS } from "@shared/plan-quick-add";
import { TODO_TABS } from "@shared/ready-plan";

import { ChoiceSheet } from "@/components/choice-sheet";
import { Icon } from "@/components/icon";
import { showToast } from "@/components/toast";
import { haptic, Stepper, Text } from "@/components/ui";
import { spacing, useTheme } from "@/lib/theme";

import {
  EmptyList,
  GuestsBadge,
  ListHeading,
  OpenRow,
  PersonPicker,
  PlanChip,
  PlanDateField,
  QuickAdd,
  RowLine,
  RowList,
  SavedText,
  Suggestions,
  Tick,
  useFilterWho,
  WhoseFilter,
} from "./controls";
import { newId, shownBy, signupFor, signupGoes, useEmptyText, usePlan, useStopAsking } from "./plan-context";
import { IconTile, todoIcon } from "./plan-icons";
import { AskGuests, SupplyLinks } from "./supplies";

/** The to-dos the filter shows. */
export function useShownTodos(): Todo[] {
  const { plan, filter, signupRows } = usePlan();
  return plan.todos.filter((todo) => shownBy(filter, todo.who, todoNeedsSomeone(todo, signupFor(todo, signupRows))));
}

/** How long a ticked to-do stays where it was before it moves under Done. */
const HOLD_MS = 1200;

/** Rows just ticked, which stay where they are for a moment. */
function useSettling() {
  const [rows, setRows] = useState<Record<string, true>>({});
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const unsettle = useCallback((id: string) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setRows((now) => Object.fromEntries(Object.entries(now).filter(([key]) => key !== id)));
  }, []);
  const settle = useCallback(
    (id: string) => {
      clearTimeout(timers.current.get(id));
      setRows((now) => ({ ...now, [id]: true }));
      timers.current.set(
        id,
        setTimeout(() => unsettle(id), HOLD_MS),
      );
    },
    [unsettle],
  );
  useEffect(() => {
    const running = timers.current;
    return () => running.forEach((timer) => clearTimeout(timer));
  }, []);
  return { settling: rows, settle, unsettle };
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
      showToast({
        message: waiting.length > 3 ? `Got all ${waiting.length} supplies for it too?` : `Got ${waiting.map((s) => s.label.toLowerCase()).join(", ")} too?`,
        icon: "checklist",
        action: {
          label: "Mark as got",
          onPress: () => update((p) => ({ ...p, supplies: p.supplies.map((s) => (ids.includes(s.id) ? { ...s, got: true } : s)) })),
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
  const { update, today, eventDate, hosts, guests, nameOf, label } = usePlan();
  const person = useFilterWho();
  const people = [...hosts.map((key) => ({ key, name: nameOf(key) })), ...guests];
  const read = (text: string) => readTodo(text, { today, eventDate, people });
  return {
    parts: (text: string) => {
      const typed = read(text);
      return [...(typed.due ? [{ key: "due", text: dueLabel(typed.due, today) }] : []), ...typed.who.map((key) => ({ key, text: label(key) }))];
    },
    add: (text: string, plain: boolean) => {
      const typed = plain ? { label: text, due: null, who: [] } : read(text);
      // One added to a person's list is theirs.
      const who = typed.who.length === 0 && person ? [person] : typed.who;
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
  const { plan } = usePlan();
  const { suggest } = useAddTodo();
  return <Suggestions kind="todo" items={notYet(TODO_SUGGESTIONS, plan.todos).map((s) => s.label)} onAdd={suggest} />;
}

/** "3 weeks before", how long before the party a date is. */
function useLead(due: string | null): string | null {
  const { eventDate } = usePlan();
  return due && eventDate ? timingLabel(daysBetween(due, eventDate)) : null;
}

export function PlanTodos({ onOpenTab }: { onOpenTab: (tab: EventTab) => void }) {
  const { plan, filter, today, eventDate, opened } = usePlan();
  const emptyText = useEmptyText("No to-dos yet.");
  const actions = useTodos();
  const { add, parts } = useAddTodo();
  const [open, setOpen] = useState<string | null>(opened);
  const [showDone, setShowDone] = useState(() => plan.todos.some((t) => t.id === opened && t.status === "done"));

  const rows = useShownTodos();
  // One that was just ticked stays where it is for a moment.
  const groups = todosByWhen(
    rows.map((todo) => ({ ...todo, todo, status: actions.settling[todo.id] ? ("todo" as const) : todo.status })),
    today,
    eventDate,
  ).map((group) => ({ ...group, todos: group.todos.map((row) => row.todo) }));
  const left = plan.todos.filter((t) => t.status !== "done").length;

  return (
    <View style={{ gap: spacing.lg }}>
      {plan.todos.length > 0 ? (
        <Text variant="subhead" tone="tertiary">
          {left} open · {plan.todos.length - left} done
        </Text>
      ) : null}
      {plan.todos.length > 0 ? <WhoseFilter /> : null}
      <QuickAdd label="Add a to-do" hint="Order the cake friday @name" read={parts} onAdd={(text, plain) => setOpen(add(text, plain))} />

      {groups.map((group) => {
        const done = group.id === "done";
        // With dates on none of them, one list needs no heading.
        const named = done || groups.some((other) => other.id !== "none" && other.id !== "done");
        return (
          <View key={group.id} style={{ gap: spacing.sm }}>
            {done ? (
              <DoneToggle count={group.todos.length} open={showDone} onToggle={() => setShowDone(!showDone)} />
            ) : named ? (
              <ListHeading title={group.label} tone={group.id === "late" ? "danger" : "secondary"} />
            ) : null}
            {!done || showDone ? <TodoList todos={group.todos} actions={actions} open={open} setOpen={setOpen} onOpenTab={onOpenTab} /> : null}
          </View>
        );
      })}

      {rows.length === 0 ? <EmptyList text={emptyText}>{filter === "all" ? <TodoSuggestions /> : null}</EmptyList> : null}
    </View>
  );
}

function DoneToggle({ count, open, onToggle }: { count: number; open: boolean; onToggle: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`Done, ${count}`}
      onPress={() => {
        haptic();
        onToggle();
      }}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36 }}
    >
      <Icon name={open ? "chevronDown" : "chevronRight"} size={14} color={theme.textTertiary} />
      <Text variant="subhead" tone="tertiary" style={{ fontWeight: "600" }}>
        Done <Text variant="subhead" tone="tertiary">{count}</Text>
      </Text>
    </Pressable>
  );
}

export function TodoList({
  todos,
  actions,
  open,
  setOpen,
  onOpenTab,
}: {
  todos: Todo[];
  actions: TodoActions;
  open: string | null;
  setOpen: (id: string | null) => void;
  onOpenTab: (tab: EventTab) => void;
}) {
  return (
    <RowList>
      {todos.map((todo, i) => (
        <View key={todo.id}>
          {i > 0 ? <RowLine /> : null}
          {open === todo.id ? (
            <OpenTodo todo={todo} actions={actions} onClose={() => setOpen(null)} onOpenTab={onOpenTab} />
          ) : (
            <TodoRow todo={todo} actions={actions} onOpen={() => setOpen(todo.id)} onOpenTab={onOpenTab} />
          )}
        </View>
      ))}
    </RowList>
  );
}

function TodoTick({ todo, actions }: { todo: Todo; actions: TodoActions }) {
  const { ready } = usePlan();
  // Regibee can see this one is done, so there's nothing to tick.
  return <Tick on={todo.status === "done"} label={`${todo.label} is done`} disabled={ready?.isDone(todo) ?? false} onChange={(done) => actions.tick(todo, done)} />;
}

function TodoRow({ todo, actions, onOpen, onOpenTab }: { todo: Todo; actions: TodoActions; onOpen: () => void; onOpenTab: (tab: EventTab) => void }) {
  const theme = useTheme();
  const { plan, today, hosts, signupRows, eventDate, canEdit } = usePlan();
  const [dating, setDating] = useState(false);
  // Where the event does it, like the Messages tab for sending the invitations.
  const opens = todo.status !== "done" && todo.key ? TODO_TABS[todo.key] : undefined;
  const done = todo.status === "done";
  const lead = useLead(todo.due);
  const late = Boolean(todo.due && todo.due < today && !done);
  const signup = signupFor(todo, signupRows);
  const supplies = plan.supplies.filter((s) => todo.supplyIds.includes(s.id)).length;
  const when = todo.due ? (late ? `Was due ${formatPlanDate(todo.due)}` : dueLabel(todo.due, today)) : todo.timing ? timingLabel(todo.timing.daysBefore) : null;
  // The date is set from the closed row too: a tap on it offers the usual days.
  const date = when && lead && todo.due ? `${when} · ${lead}` : when;
  const facts = [
    todo.status === "doing" ? "In progress" : null,
    supplies > 0 ? (supplies === 1 ? "1 supply" : `${supplies} supplies`) : null,
    todo.note ? "Note" : null,
  ].filter(Boolean);
  return (
    <View style={styles.row}>
      <TodoTick todo={todo} actions={actions} />
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens it"
        onPress={() => {
          haptic();
          onOpen();
        }}
        style={({ pressed }) => [styles.rowMain, { opacity: pressed ? 0.6 : 1 }]}
      >
        <IconTile icon={todoIcon(todo)} size={36} faded={done} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text variant="body" style={[{ fontWeight: "500", flexShrink: 1 }, done && { color: theme.textTertiary, textDecorationLine: "line-through" }]}>
              {todo.label}
            </Text>
            {!done && todo.priority === "high" ? (
              <View accessible accessibilityLabel="High priority">
                <Icon name="flag" size={13} color={theme.danger} weight="semibold" />
              </View>
            ) : null}
          </View>
          {!done && (date || facts.length > 0 || opens) ? (
            <Text variant="footnote" tone="tertiary">
              {date ? (
                <Text
                  variant="footnote"
                  tone={late ? "danger" : "tertiary"}
                  accessibilityRole={todo.due && canEdit ? "button" : undefined}
                  accessibilityLabel={todo.due && canEdit ? `${todo.label}: due ${dueLabel(todo.due, today)}. Change` : undefined}
                  onPress={
                    todo.due && canEdit
                      ? () => {
                          haptic();
                          setDating(true);
                        }
                      : undefined
                  }
                  style={late ? { fontWeight: "600" } : undefined}
                >
                  {date}
                </Text>
              ) : null}
              {facts.length > 0 ? `${date ? " · " : ""}${facts.join(" · ")}` : ""}
              {opens ? (
                <>
                  {date || facts.length > 0 ? "  " : ""}
                  <Text
                    variant="footnote"
                    tone="tint"
                    accessibilityRole="link"
                    onPress={() => {
                      haptic();
                      onOpenTab(opens.tab);
                    }}
                    style={{ fontWeight: "600" }}
                  >
                    {opens.label} →
                  </Text>
                </>
              ) : null}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {signup ? (
        <GuestsBadge names={signup.names} needed={signup.needed} />
      ) : todo.who.length > 0 || (!done && hosts.length > 1) ? (
        <PersonPicker action="Who does it" what={todo.label} value={todo.who} onChange={(who) => actions.patch(todo.id, { who })} many compact />
      ) : null}
      <ChoiceSheet
        visible={dating}
        onClose={() => setDating(false)}
        title="Due"
        choices={[
          ...dueChoices(today, eventDate).map((choice) => ({
            key: choice.date,
            label: choice.label,
            detail: formatPlanDate(choice.date),
            selected: choice.date === todo.due,
            onPress: () => actions.patch(todo.id, { due: choice.date, timing: null }),
          })),
          // Any other day is in the open row.
          { key: "other", label: "Another date", onPress: onOpen },
          { key: "none", label: "No date", onPress: () => actions.patch(todo.id, { due: null, timing: null }) },
        ]}
      />
    </View>
  );
}

function OpenTodo({ todo, actions, onClose, onOpenTab }: { todo: Todo; actions: TodoActions; onClose: () => void; onOpenTab: (tab: EventTab) => void }) {
  const { signupRows } = usePlan();
  const set = (change: Partial<Todo>) => actions.patch(todo.id, change);
  const opens = todo.status !== "done" && todo.key ? TODO_TABS[todo.key] : undefined;
  const high = todo.priority === "high";
  const signup = signupFor(todo, signupRows);
  return (
    <OpenRow
      id={todo.id}
      label={todo.label}
      onClose={onClose}
      actions={[
        ...(todo.status === "done"
          ? []
          : [
              todo.status === "doing"
                ? { label: "Not started", icon: "notYet" as const, onPress: () => set({ status: "todo" }) }
                : { label: "In progress", icon: "hourglass" as const, onPress: () => set({ status: "doing" }) },
            ]),
        { label: "Remove", icon: "trash", destructive: true, onPress: () => actions.remove(todo) },
      ]}
    >
      <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "flex-start" }}>
        <View style={{ paddingTop: 8 }}>
          <TodoTick todo={todo} actions={actions} />
        </View>
        <IconTile icon={todoIcon(todo)} size={36} />
        <View style={{ flex: 1 }}>
          <SavedText label="To-do" value={todo.label} onSave={(label) => set({ label })} onSubmit={onClose} required maxLength={140} size={18} bold />
          <SavedText label="Note" value={todo.note ?? ""} onSave={(note) => set({ note: note || null })} placeholder="Add a note" maxLength={500} size={15} multiline />
        </View>
      </View>
      <PlanDateField label="Due" value={todo.due} onChange={(due) => set({ due, timing: null })} placeholder={todo.timing ? timingLabel(todo.timing.daysBefore) : "No date"} />
      <View style={styles.chips}>
        {!todo.askGuests ? <PersonPicker action="Who does it" what={todo.label} value={todo.who} onChange={(who) => set({ who })} many /> : null}
        <PlanChip label="High priority" icon="flag" on={high} onPress={() => set({ priority: high ? "medium" : "high" })} />
        <AskGuests help="Ask guests to help" asking={todo.askGuests} signup={signup} onAsk={(ask) => actions.ask(todo, ask)} />
      </View>
      {todo.askGuests ? <Stepper label="How many people" value={todo.needed} min={1} max={50} onChange={(needed) => set({ needed })} /> : null}
      <SupplyLinks what={todo.label} value={todo.supplyIds} onChange={(supplyIds) => set({ supplyIds })} from={{ section: "todos", id: todo.id, label: todo.label }} />
      {opens ? (
        <Text
          variant="subhead"
          tone="tint"
          accessibilityRole="link"
          onPress={() => {
            haptic();
            onOpenTab(opens.tab);
          }}
          style={{ fontWeight: "600" }}
        >
          {opens.label} →
        </Text>
      ) : null}
    </OpenRow>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, minHeight: 60 },
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
});
