"use client";

// The to-dos on the Planning tab: work someone does before the day. Each
// can name the supplies it covers, and finishing one offers to mark them got.

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Check, Package, Pencil, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { SegmentedControl } from "@/components/segmented-control";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { cx } from "@/lib/utils/cx";
import { TODO_PRIORITIES, TODO_STATUSES, formatPlanDate, newTodo, sortTodos, type Todo } from "@/lib/event-planning";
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
  const { plan, update, me, signupRows, askRemove, opened, clearOpened } = usePlan();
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
  const rows = sortTodos(plan.todos).filter(shown);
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

      <ul className="flex flex-col divide-y divide-secondary rounded-xl border border-secondary bg-primary">
        {rows.map((todo) =>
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
        {rows.length === 0 && (
          <li className="p-6 text-center text-sm text-tertiary">{EMPTY_TEXT[filter]}</li>
        )}
        {filter === "all" && (
          <li className="p-2">
            <AddLine
              placeholder="Add a to-do"
              onAdd={(label) => {
                const id = newId();
                update((p) => ({ ...p, todos: [...p.todos, newTodo(label, id)] }));
                setEditing(id);
              }}
            />
          </li>
        )}
      </ul>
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
  const { plan, today, signupRows, go } = usePlan();
  const done = todo.status === "done";
  const late = Boolean(todo.due && todo.due < today && !done);
  const signup = signupFor(todo, signupRows);
  const supplies = plan.supplies.filter((s) => todo.supplyIds.includes(s.id));
  return (
    // On a phone, whoever has it goes under the name, so the name keeps the row's width.
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1.5 p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]">
      <Checkbox aria-label={`${todo.label} is done`} size="md" isSelected={done} onChange={onTick} className="mt-0.5" />
      <div className="flex min-w-0 flex-col gap-1">
        <button type="button" onClick={onEdit} className="cursor-pointer text-left">
          <span className={cx("font-medium", done ? "text-tertiary line-through" : "text-primary")}>{todo.label}</span>
          {!done && todo.priority === "high" && (
            <span className="ml-2 rounded-full bg-error-primary px-2 py-0.5 text-xs font-semibold text-error-primary">High</span>
          )}
          {todo.status === "doing" && (
            <span className="ml-2 rounded-full bg-brand-primary px-2 py-0.5 text-xs font-semibold text-brand-secondary">In progress</span>
          )}
          {(todo.due || todo.note) && (
            <span className="block text-sm text-tertiary">
              {todo.due && (
                <span className={cx(late && "font-medium text-error-primary")}>
                  {late ? "Was due" : "By"} {formatPlanDate(todo.due)}
                </span>
              )}
              {todo.due && todo.note && " · "}
              {todo.note}
            </span>
          )}
        </button>
        {supplies.length > 0 && (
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
