"use client";

// The to-dos on the Planning tab: work someone does before the day. Each
// can name the supplies it covers, and finishing one offers to mark them got.

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, Check, Package, Pencil, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EventTabLink } from "@/components/event-tabs";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { SegmentedControl } from "@/components/segmented-control";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { cx } from "@/lib/utils/cx";
import { TODO_PRIORITIES, TODO_STATUSES, formatPlanDate, newTodo, timingLabel, todosByWhen, type Todo } from "@/lib/event-planning";
import { TODO_TABS } from "@/lib/shower-plan";
import {
  AddLine,
  GuestsBadge,
  LIST_FILTERS,
  PeoplePicker,
  Person,
  SectionTop,
  SupplyPicker,
  newId,
  signupFor,
  signupGoes,
  usePlan,
  type ListFilter,
} from "./shared";

// What the list says when the chosen filter shows no to-dos.
const EMPTY_TEXT: Record<ListFilter, string> = {
  all: "No to-dos yet.",
  mine: "Nothing is yours yet.",
  open: "Everything has someone.",
};

export function PlanTodos() {
  const { plan, update, me, signupRows, askRemove, opened, clearOpened, today, eventDate } = usePlan();
  const [filter, setFilter] = useState<ListFilter>("all");
  const [editing, setEditing] = useState<string | null>(null);
  // The to-do just ticked, while it offers to mark its supplies as got.
  const [justDone, setJustDone] = useState<string | null>(null);

  // A link from a supply opens its to-do.
  useEffect(() => {
    if (!opened || !plan.todos.some((t) => t.id === opened)) return;
    setEditing(opened);
    clearOpened();
  }, [opened, plan.todos, clearOpened]);

  const needsSomeone = (todo: Todo) => {
    if (todo.status === "done") return false;
    const row = signupFor(todo, signupRows);
    return row ? row.names.length < row.needed : todo.who.length === 0;
  };
  const shown = (todo: Todo) => (filter === "mine" ? todo.who.includes(me) : filter === "open" ? needsSomeone(todo) : true);
  const rows = plan.todos.filter(shown);
  // One that was just ticked stays where it is while it asks about its supplies.
  const groups = todosByWhen(
    rows.map((t) => ({ ...t, status: t.id === justDone ? ("todo" as const) : t.status })),
    today,
    eventDate,
  ).map((group) => ({ ...group, todos: group.todos.map((t) => rows.find((row) => row.id === t.id)!) }));
  const open = plan.todos.filter((t) => t.status !== "done").length;

  // The server keeps the sign-up sheet's row in step with the to-do.
  const save = (next: Todo) => {
    const apply = () => {
      update((p) => ({ ...p, todos: p.todos.map((t) => (t.id === next.id ? next : t)) }));
      setEditing(null);
    };
    const before = plan.todos.find((t) => t.id === next.id);
    const signup = before && signupFor(before, signupRows);
    // Taking it off the sheet emails the guests who signed up, so ask first.
    if (signup && signup.names.length > 0 && !next.askGuests) {
      askRemove({
        title: `Stop asking guests for "${next.label}"?`,
        description: signupGoes(signup, true),
        confirmLabel: "Stop asking",
        onConfirm: apply,
      });
    } else apply();
  };

  const tick = (todo: Todo, done: boolean) => {
    update((p) => ({ ...p, todos: p.todos.map((t) => (t.id === todo.id ? { ...t, status: done ? "done" : "todo" } : t)) }));
    const waiting = plan.supplies.some((s) => todo.supplyIds.includes(s.id) && !s.got);
    setJustDone(done && waiting ? todo.id : null);
  };

  return (
    <section aria-label="To-dos" className="flex max-w-3xl flex-col gap-5">
      <SectionTop title="To-dos" sub={`${open} open · ${plan.todos.length - open} done`}>
        <SegmentedControl label="Show" hideLabel className="w-full sm:w-80" options={LIST_FILTERS} value={filter} onChange={setFilter} />
      </SectionTop>

      {groups.map((group) => (
        <div key={group.id} className="flex flex-col gap-2">
          {/* With dates on none of them, one list needs no heading. */}
          {(groups.length > 1 || group.id !== "none") && (
            <h3 className={cx("text-sm font-semibold", group.id === "late" ? "text-error-primary" : "text-secondary")}>{group.label}</h3>
          )}
          <ul aria-label={group.label} className="flex flex-col divide-y divide-secondary rounded-xl border border-secondary bg-primary">
            {group.todos.map((todo) =>
              editing === todo.id ? (
                <li key={todo.id} className="p-3 sm:p-4">
                  <TodoEditor todo={todo} onSave={save} onCancel={() => setEditing(null)} />
                </li>
              ) : (
                <TodoRow
                  key={todo.id}
                  todo={todo}
                  onTick={(done) => tick(todo, done)}
                  onEdit={() => setEditing(todo.id)}
                  onAskGuests={() => save({ ...todo, askGuests: !todo.askGuests })}
                  onRemove={() =>
                    askRemove({
                      title: `Remove "${todo.label}"?`,
                      description: signupGoes(signupFor(todo, signupRows), todo.askGuests) || "It comes off the to-dos.",
                      onConfirm: () => update((p) => ({ ...p, todos: p.todos.filter((t) => t.id !== todo.id) })),
                    })
                  }
                  offer={
                    justDone === todo.id && (
                      <GotOffer
                        todo={todo}
                        onDone={(mark) => {
                          if (mark) update((p) => ({ ...p, supplies: p.supplies.map((s) => (todo.supplyIds.includes(s.id) ? { ...s, got: true } : s)) }));
                          setJustDone(null);
                        }}
                      />
                    )
                  }
                />
              ),
            )}
          </ul>
        </div>
      ))}

      {rows.length === 0 && (
        <p className="rounded-xl border border-secondary bg-primary p-6 text-center text-sm text-tertiary">{EMPTY_TEXT[filter]}</p>
      )}
      {filter === "all" && (
        <div className="rounded-xl border border-secondary bg-primary p-2">
          <AddLine
            placeholder="Add a to-do"
            onAdd={(label) => {
              const id = newId();
              update((p) => ({ ...p, todos: [...p.todos, newTodo(label, id)] }));
              setEditing(id);
            }}
          />
        </div>
      )}
    </section>
  );
}

/** After a to-do is ticked: whether the supplies it covers are got now. */
function GotOffer({ todo, onDone }: { todo: Todo; onDone: (mark: boolean) => void }) {
  const { plan } = usePlan();
  const waiting = plan.supplies.filter((s) => todo.supplyIds.includes(s.id) && !s.got);
  if (waiting.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-secondary px-3 py-2 text-sm text-secondary">
      <span className="min-w-0 flex-1">Mark {waiting.map((s) => s.label).join(", ")} as got?</span>
      <Button onClick={() => onDone(true)}>Mark as got</Button>
      <Button variant="outline" onClick={() => onDone(false)}>
        Not yet
      </Button>
    </div>
  );
}

const late = (todo: Todo, today: string) => Boolean(todo.due && todo.due < today && todo.status !== "done");

function TodoRow({
  todo,
  onTick,
  onEdit,
  onAskGuests,
  onRemove,
  offer,
}: {
  todo: Todo;
  onTick: (done: boolean) => void;
  onEdit: () => void;
  onAskGuests: () => void;
  onRemove: () => void;
  offer: ReactNode;
}) {
  const { plan, today, signupRows, go, ready } = usePlan();
  const done = todo.status === "done";
  // Regibee can see this one is done, so there's nothing to tick.
  const doneAlready = ready?.isDone(todo) ?? false;
  const opens = !done && todo.key ? TODO_TABS[todo.key] : undefined;
  const when = todo.due ? `${late(todo, today) ? "Was due" : "By"} ${formatPlanDate(todo.due)}` : todo.timing ? timingLabel(todo.timing.daysBefore) : null;
  const signup = signupFor(todo, signupRows);
  const supplies = plan.supplies.filter((s) => todo.supplyIds.includes(s.id));
  return (
    // On a phone, whoever has it goes under the name, so the name keeps the row's width.
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1.5 p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]">
      <Checkbox aria-label={`${todo.label} is done`} size="md" isSelected={done} isDisabled={doneAlready} onChange={onTick} className="mt-0.5" />
      <div className="flex min-w-0 flex-col gap-1">
        <button type="button" onClick={onEdit} className="cursor-pointer text-left">
          <span className={cx("font-medium", done ? "text-tertiary line-through" : "text-primary")}>{todo.label}</span>
          {!done && todo.priority === "high" && (
            <span className="ml-2 rounded-full bg-error-primary px-2 py-0.5 text-xs font-semibold text-error-primary">High</span>
          )}
          {todo.status === "doing" && (
            <span className="ml-2 rounded-full bg-brand-primary px-2 py-0.5 text-xs font-semibold text-brand-secondary">In progress</span>
          )}
          {!done && (when || todo.note) && (
            <span className="block text-sm text-tertiary">
              {when && <span className={cx(late(todo, today) && "font-medium text-error-primary")}>{when}</span>}
              {when && todo.note && " · "}
              {todo.note}
            </span>
          )}
        </button>
        {opens && (
          <EventTabLink tab={opens.tab} className="inline-flex items-center gap-1 self-start text-sm font-medium text-brand-secondary hover:underline max-sm:min-h-11">
            {opens.label}
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </EventTabLink>
        )}
        {!done && supplies.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {supplies.map((supply) => (
              <button
                key={supply.id}
                type="button"
                onClick={() => go("supplies", supply.id)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-secondary px-1.5 py-0.5 text-xs text-secondary hover:border-primary"
              >
                {supply.got ? <Check aria-hidden="true" className="size-3 text-mint-800 dark:text-mint-300" /> : <Package aria-hidden="true" className="size-3" />}
                {supply.label}
                {supply.got && <span className="sr-only">, got</span>}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="col-start-2 row-start-2 flex flex-wrap items-center gap-1 justify-self-start sm:col-start-3 sm:row-start-1 sm:justify-self-end">
        {signup ? (
          <GuestsBadge row={signup} />
        ) : todo.who.length > 0 ? (
          <button type="button" onClick={onEdit} aria-label={`${todo.label}: change who does it`} className="flex cursor-pointer flex-wrap gap-1">
            {todo.who.map((key) => (
              <Person key={key} who={key} />
            ))}
          </button>
        ) : (
          <button
            type="button"
            onClick={onEdit}
            className="cursor-pointer rounded-full border border-dashed border-primary px-2.5 py-0.5 text-sm text-tertiary hover:text-primary"
          >
            No one yet
          </button>
        )}
      </div>
      <div className="col-start-3 row-start-1 sm:col-start-4">
        <RowActionsMenu
          label={`More actions for ${todo.label}`}
          actions={[
            { id: "edit", label: "Edit", icon: Pencil },
            { id: "guests", label: todo.askGuests ? "Stop asking guests" : "Ask guests to help", icon: Users },
            { id: "remove", label: "Remove", icon: Trash2, destructive: true },
          ]}
          onAction={(id) => (id === "edit" ? onEdit() : id === "guests" ? onAskGuests() : onRemove())}
        />
      </div>
      {offer && <div className="col-span-full">{offer}</div>}
    </li>
  );
}

function TodoEditor({ todo, onSave, onCancel }: { todo: Todo; onSave: (todo: Todo) => void; onCancel: () => void }) {
  const [label, setLabel] = useState(todo.label);
  const [priority, setPriority] = useState(todo.priority);
  const [status, setStatus] = useState(todo.status);
  const [due, setDue] = useState(todo.due ?? "");
  const [who, setWho] = useState(todo.who);
  const [askGuests, setAskGuests] = useState(todo.askGuests);
  const [needed, setNeeded] = useState(String(todo.needed));
  const [supplyIds, setSupplyIds] = useState(todo.supplyIds);
  const [note, setNote] = useState(todo.note ?? "");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    const count = Math.round(Number(needed));
    onSave({
      ...todo,
      label: label.trim(),
      priority,
      status,
      due: due || null,
      // A date a host sets stays put. Otherwise it follows the party's date.
      timing: (due || null) === todo.due ? todo.timing : null,
      who: askGuests ? [] : who,
      askGuests,
      needed: Number.isFinite(count) && count > 0 ? count : 1,
      supplyIds,
      note: note.trim() || null,
    });
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Input label="What" value={label} onChange={setLabel} isRequired autoFocus />
      <div className="grid gap-4 sm:grid-cols-2">
        <SegmentedControl label="Priority" options={TODO_PRIORITIES} value={priority} onChange={setPriority} />
        <SegmentedControl label="Status" options={TODO_STATUSES} value={status} onChange={setStatus} />
      </div>
      <Input label="Needed by" type="date" value={due} onChange={setDue} className="sm:max-w-52" />
      <Checkbox label="Ask guests to help" hint="It goes on the invitation's sign-up sheet." isSelected={askGuests} onChange={setAskGuests} />
      {askGuests ? (
        <Input label="How many people" type="number" inputMode="numeric" value={needed} onChange={setNeeded} className="sm:max-w-52" />
      ) : (
        <PeoplePicker label="Who does it" value={who} onChange={setWho} many />
      )}
      <SupplyPicker label="Supplies it covers" value={supplyIds} onChange={setSupplyIds} />
      <TextArea label="Note" value={note} onChange={setNote} rows={2} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit">Save</Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
