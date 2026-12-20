"use client";

// The first thing on the Planning tab: the theme, the place, who's
// coming, and how far the to-dos, supplies and costs are. Then what's next,
// what's yours, and the hosts' notes.

import { useState, type ReactNode } from "react";
import { NotebookPen, Pencil, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EventTabLink } from "@/components/event-tabs";
import { ReadOnly } from "@/components/read-only";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { cx } from "@/lib/utils/cx";
import {
  costLines,
  formatClock,
  formatDollars,
  formatPlanDate,
  likelyTotal,
  sortByDue,
  sortSchedule,
  sortTodos,
  splitCosts,
  venueFit,
  type PlanNote,
} from "@/lib/event-planning";
import { choicesLine } from "@/lib/shower-plan";
import { roughly } from "./costs";
import { Card, HeadcountNotice, newId, signupFor, usePlan, type PlanSection } from "./shared";
import { ThemeColors, ThemeTile } from "./theme";

const TILE = "flex h-full w-full cursor-pointer flex-col gap-1 rounded-2xl border border-secondary bg-primary p-4 text-left hover:border-primary";

function Tile({ label, to, children }: { label: string; to: PlanSection; children: ReactNode }) {
  const { go } = usePlan();
  return (
    <button type="button" onClick={() => go(to)} className={TILE}>
      <span className="text-sm font-medium text-tertiary">{label}</span>
      {children}
    </button>
  );
}

const BIG = "font-display text-xl font-semibold text-primary";
const SMALL = "text-sm text-secondary";

export function PlanSummary({ canEdit }: { canEdit: boolean }) {
  const { plan, count, me, hosts, today, signupRows, go, ready, eventPlace } = usePlan();
  const place = plan.venues.find((v) => v.id === plan.pickedVenue);
  const fit = place ? venueFit(place.fits, count) : null;

  const open = sortTodos(plan.todos.filter((t) => t.status !== "done"));
  const late = open.filter((t) => t.due && t.due < today).length;
  const next = sortByDue(open.filter((t) => t.due && t.due >= today))[0];
  const soon = sortByDue(open.filter((t) => t.due)).slice(0, 4);

  const got = plan.supplies.filter((s) => s.got).length;
  const noOne = plan.supplies.filter((s) => {
    if (s.got || s.source === "place") return false;
    const row = signupFor(s, signupRows);
    return row ? row.names.length < row.needed : !s.who;
  }).length;

  const splitters = plan.splitBetween ?? hosts;
  const { total, each } = splitCosts(costLines(plan), splitters);
  const likely = likelyTotal(plan);

  const myTodos = open.filter((t) => t.who.includes(me));
  const mySupplies = plan.supplies.filter((s) => s.who === me && !s.got);
  const myTimes = sortSchedule(plan.schedule).filter((r) => r.who === me);

  return (
    <div className="flex flex-col gap-6">
      {canEdit && ready && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="text-sm text-secondary">{ready.choices ? choicesLine(ready.choices) : "Want to-dos, a schedule and a menu filled in for you?"}</p>
          <Button variant="outline" onClick={() => go("setup")}>
            <span className="inline-flex items-center gap-1.5">
              <SlidersHorizontal className="size-4" />
              {ready.choices ? "Change the plan" : "See the ready-made plan"}
            </span>
          </Button>
        </div>
      )}
      {canEdit && <HeadcountNotice />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Tile label="Theme" to="theme">
          <span className={BIG}>{plan.theme.name || "No theme yet"}</span>
          <ThemeColors colors={plan.theme.colors} size="size-5" />
          {plan.theme.pictures.length > 0 && (
            <span className="mt-1 flex gap-1.5">
              {plan.theme.pictures.slice(0, 4).map((picture, i) => (
                <ThemeTile
                  key={picture.id}
                  picture={picture}
                  color={plan.theme.colors[i % Math.max(plan.theme.colors.length, 1)] ?? "#e6dccf"}
                  className="h-12 w-16 rounded-lg border border-secondary"
                />
              ))}
            </span>
          )}
        </Tile>

        <Tile label="Place" to="place">
          <span className={BIG}>{place?.name ?? ((plan.venues.length === 0 && eventPlace.name) || "Not decided")}</span>
          <span className={SMALL}>
            {place ? place.fits && `Fits about ${place.fits}` : plan.venues.length > 0 && `${plan.venues.length} to choose from`}
            {fit === "tight" && " · tight if everyone comes"}
            {fit === "small" && " · too small"}
          </span>
          {place && plan.venues.length > 1 && <span className="text-sm text-tertiary">{plan.venues.length - 1} more considered</span>}
        </Tile>

        <EventTabLink tab="guests" className={TILE}>
          <span className="text-sm font-medium text-tertiary">Guests</span>
          <span className={BIG}>{count.coming} coming</span>
          <span className={SMALL}>
            {count.coming - count.kids} adults · {count.kids} kids
          </span>
          {count.waiting > 0 && <span className="text-sm text-tertiary">{count.waiting} haven't said yes or no</span>}
        </EventTabLink>

        <Tile label="To-dos" to="todos">
          <span className={BIG}>{open.length} open</span>
          {late > 0 && <span className="text-sm font-medium text-error-primary">{late} past due</span>}
          {next && (
            <span className={SMALL}>
              Next: {next.label}, by {formatPlanDate(next.due!)}
            </span>
          )}
        </Tile>

        <Tile label="Supplies" to="supplies">
          <span className={BIG}>
            {got} of {plan.supplies.length} got
          </span>
          <span aria-hidden="true" className="my-1 h-1.5 w-full overflow-hidden rounded-full bg-tertiary">
            <span className="block h-full rounded-full bg-brand-solid" style={{ width: `${plan.supplies.length ? (got / plan.supplies.length) * 100 : 0}%` }} />
          </span>
          {noOne > 0 && hosts.length > 1 && <span className={SMALL}>{noOne} with no one yet</span>}
        </Tile>

        <Tile label="Costs" to="costs">
          <span className={BIG}>{total === 0 && likely > 0 ? `About ${formatDollars(roughly(likely))}` : formatDollars(total)}</span>
          {total > 0 && likely > total && <span className={SMALL}>About {formatDollars(roughly(likely))} in all</span>}
          {total > 0 && splitters.length > 1 && <span className={SMALL}>{formatDollars(each)} each</span>}
        </Tile>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          {soon.length > 0 && (
            <Card
              title="Up next"
              action={
                <button type="button" onClick={() => go("todos")} className="cursor-pointer text-sm font-medium text-brand-tertiary hover:underline max-sm:min-h-11">
                  See all
                </button>
              }
            >
              <ul className="flex flex-col divide-y divide-secondary">
                {soon.map((todo) => (
                  <Mine key={todo.id} kind={formatPlanDate(todo.due!)} late={todo.due! < today} onOpen={() => go("todos", todo.id)}>
                    {todo.label}
                  </Mine>
                ))}
              </ul>
            </Card>
          )}
          {/* With one host, everything is theirs. It's only worth a card once something has their name on it. */}
          {(hosts.length > 1 || myTodos.length + mySupplies.length + myTimes.length > 0 || soon.length === 0) && (
            <Card title="Yours">
              {myTodos.length + mySupplies.length + myTimes.length === 0 ? (
                <p className="text-sm text-tertiary">Nothing is yours yet.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-secondary">
                  {myTodos.map((todo) => (
                    <Mine key={todo.id} kind="To do" onOpen={() => go("todos", todo.id)}>
                      {todo.label}
                      {todo.due && <span className={cx("text-tertiary", todo.due < today && "text-error-primary")}> · by {formatPlanDate(todo.due)}</span>}
                    </Mine>
                  ))}
                  {mySupplies.map((supply) => (
                    <Mine key={supply.id} kind="Bring" onOpen={() => go("supplies", supply.id)}>
                      {supply.label}
                      {supply.quantity !== null && <span className="text-tertiary"> × {supply.quantity}</span>}
                    </Mine>
                  ))}
                  {myTimes.map((row) => (
                    <Mine key={row.id} kind={formatClock(row.time)} onOpen={() => go("schedule")}>
                      {row.label}
                    </Mine>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>

        <ReadOnly on={!canEdit}>
          <Notes />
        </ReadOnly>
      </div>
    </div>
  );
}

function Mine({ kind, late = false, onOpen, children }: { kind: string; late?: boolean; onOpen: () => void; children: ReactNode }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full cursor-pointer items-baseline gap-3 py-2 text-left text-sm hover:bg-secondary">
        <span className={cx("w-16 shrink-0 tabular-nums", late ? "font-medium text-error-primary" : "text-tertiary")}>
          {kind}
          {late && <span className="sr-only">, past due</span>}
        </span>
        <span className="min-w-0 text-primary">{children}</span>
      </button>
    </li>
  );
}

function Notes() {
  const { plan, update, askRemove } = usePlan();
  const [editing, setEditing] = useState<PlanNote | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const edit = (note: PlanNote) => {
    setTitle(note.title);
    setBody(note.body);
    setEditing(note);
  };
  const form = editing && (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        const saved = { ...editing, title: title.trim(), body: body.trim() };
        update((p) => ({
          ...p,
          notes: p.notes.some((n) => n.id === saved.id) ? p.notes.map((n) => (n.id === saved.id ? saved : n)) : [...p.notes, saved],
        }));
        setEditing(null);
      }}
      className="flex flex-col gap-3 rounded-xl bg-secondary p-3"
    >
      <Input label="Title" value={title} onChange={setTitle} isRequired />
      <TextArea label="Note" value={body} onChange={setBody} rows={4} />
      <div className="flex items-center gap-2">
        <Button type="submit">Save</Button>
        <Button type="button" variant="outline" onClick={() => setEditing(null)}>
          Cancel
        </Button>
      </div>
    </form>
  );
  return (
    <Card icon={<NotebookPen aria-hidden="true" className="size-4.5 text-tertiary" />} title="Notes">
      <ul className="flex flex-col gap-3">
        {plan.notes.map((note) =>
          editing?.id === note.id ? (
            <li key={note.id}>{form}</li>
          ) : (
            <li key={note.id} className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <h4 className="text-sm font-semibold text-primary">{note.title}</h4>
                <p className="text-sm break-words whitespace-pre-line text-secondary">{note.body}</p>
              </div>
              <RowActionsMenu
                label={`More actions for ${note.title}`}
                actions={[
                  { id: "edit", label: "Edit", icon: Pencil },
                  { id: "remove", label: "Remove", icon: Trash2, destructive: true },
                ]}
                onAction={(id) =>
                  id === "edit"
                    ? edit(note)
                    : askRemove({
                        title: `Remove "${note.title}"?`,
                        description: "The note is deleted.",
                        onConfirm: () => update((p) => ({ ...p, notes: p.notes.filter((n) => n.id !== note.id) })),
                      })
                }
              />
            </li>
          ),
        )}
        {editing && !plan.notes.some((n) => n.id === editing.id) && <li>{form}</li>}
      </ul>
      {!editing && (
        <Button variant="outline" className="self-start" onClick={() => edit({ id: newId(), title: "", body: "", key: null })}>
          <span className="inline-flex items-center gap-1.5">
            <Plus className="size-4" />
            Add a note
          </span>
        </Button>
      )}
    </Card>
  );
}
