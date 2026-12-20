"use client";

// The games and activities on the Planning tab: how each works, how long it
// takes, who runs it, what it needs, and when it's on the schedule. An event
// with a ready-made plan also has ideas to pick from, which put what they take
// on the plan.

import { useState } from "react";
import { ArrowLeft, Check, Clock, Dices, Hourglass, ListTodo, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cx } from "@/lib/utils/cx";
import {
  ACTIVITY_GROUP,
  USUAL_START,
  formatClock,
  goesWithActivity,
  lengthLabel,
  newActivity,
  newTodo,
  sortSchedule,
  timeForActivity,
  timesFor,
  withActivity,
  withoutActivity,
  type Activity,
} from "@/lib/event-planning";
import { ACTIVITY_SUGGESTIONS, nextTime, notYet, readActivity } from "@/lib/plan-quick-add";
import { ideaOf, type ReadyActivity } from "@/lib/ready-plan";
import { ChipPopover, LineField, LinkPicker, LinkedChip, NoteField, Option, PersonChip, QuickAdd, Suggestions, chip, wholeFrom } from "./controls";
import { IconTile, Things, activityIcon, supplyIcon, timeIcon } from "./icons";
import { PlanPicture } from "./pictures";
import { HowItGoes, activityLength } from "./ready-parts";
import { EmptyList, LIST, OpenRow, ROW_OPEN, Row, useOpenFromLink } from "./rows";
import { SectionTop, TEXT_BUTTON, WhoseFilter, filterPerson, newId, shownBy, useEmptyText, usePlan } from "./shared";
import { SuppliesChip } from "./todos";

// ── The list ─────────────────────────────────────────────────

/** Changes to one activity. */
function useActivities() {
  const { plan, update, askRemove, ready, go } = usePlan();
  return {
    patch: (id: string, change: Partial<Activity>) => update((p) => withActivity(p, id, change)),
    addTodo: (activity: Activity) => {
      const todo = { ...newTodo(`Get ready for ${activity.label}`.slice(0, 140), newId()), supplyIds: activity.supplyIds };
      update((p) => ({ ...p, todos: [...p.todos, todo] }));
      go("todos", todo.id, { section: "activities", id: activity.id, label: activity.label });
    },
    remove: (activity: Activity) => {
      const { supplies } = goesWithActivity(plan, activity.id);
      const scheduled = timesFor(activity.id, plan.schedule).length > 0;
      const also = [scheduled && "its time on the schedule", supplies.length > 0 && (supplies.length === 1 ? "1 supply only it needs" : `${supplies.length} supplies only it needs`)].filter(Boolean);
      askRemove({
        title: `Remove "${activity.label}"?`,
        description: also.length > 0 ? `This also removes ${also.join(" and ")}.` : "It comes off the plan.",
        onConfirm: () => {
          // On a ready-made plan, shared things like pens and prizes are counted again without it.
          const idea = ideaOf(activity.key);
          const choices = ready?.choices;
          if (choices && idea && choices.activities.includes(idea)) ready.use({ ...choices, activities: choices.activities.filter((id) => id !== idea) });
          update((p) => withoutActivity(p, activity.id));
        },
      });
    },
  };
}

type ActivityActions = ReturnType<typeof useActivities>;

export function PlanActivities() {
  const { plan, update, filter, canEdit, ready } = usePlan();
  const actions = useActivities();
  const emptyText = useEmptyText("No games or activities yet.");
  const [open, setOpen] = useState<string | null>(null);
  const shown = plan.activities.filter((a) => shownBy(filter, a.who ? [a.who] : [], a.who === null));
  useOpenFromLink(plan.activities, shown, setOpen);

  const add = (label: string, minutes: number | null) =>
    update((p) => ({ ...p, activities: [...p.activities, { ...newActivity(label, newId()), minutes, who: filterPerson(filter) }] }));

  return (
    <section aria-label="Activities" className="flex max-w-3xl flex-col gap-5">
      <SectionTop title="Games and activities">
        {ready && (
          <Button variant="outline" onClick={ready.openActivities}>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="size-4" />
              Ideas
            </span>
          </Button>
        )}
      </SectionTop>
      {plan.activities.length > 0 && <WhoseFilter />}

      {shown.length === 0 && (
        <EmptyList text={emptyText}>
          {canEdit && plan.activities.length === 0 && !ready && (
            <Suggestions
              kind="activity"
              label="Activities to add"
              items={notYet(ACTIVITY_SUGGESTIONS, plan.activities).map((s) => s.label)}
              onAdd={(item) => add(item, ACTIVITY_SUGGESTIONS.find((s) => s.label === item)!.minutes)}
            />
          )}
        </EmptyList>
      )}

      <ul aria-label="Games and activities" className={LIST}>
        {shown.map((activity) =>
          open === activity.id ? (
            <OpenActivity key={activity.id} activity={activity} actions={actions} onClose={() => setOpen(null)} />
          ) : (
            <ActivityRow key={activity.id} activity={activity} actions={actions} onOpen={() => setOpen(activity.id)} />
          ),
        )}
        {filter !== "open" && (
          <li>
            <QuickAdd
              label="Add a game or activity"
              hint="Trivia 20 min"
              read={(text) => {
                const length = lengthLabel(readActivity(text).minutes);
                return length ? [{ key: "minutes", text: length }] : [];
              }}
              onAdd={(text, plain) => {
                const typed = plain ? { label: text, minutes: null } : readActivity(text);
                add(typed.label, typed.minutes);
              }}
            />
          </li>
        )}
      </ul>
    </section>
  );
}

function ActivityRow({ activity, actions, onOpen }: { activity: Activity; actions: ActivityActions; onOpen: () => void }) {
  const { plan, hosts } = usePlan();
  const times = timesFor(activity.id, plan.schedule);
  const supplies = plan.supplies.filter((s) => activity.supplyIds.includes(s.id));
  const got = supplies.filter((s) => s.got).length;
  return (
    <Row className="items-center">
      <IconTile icon={activityIcon(activity)} />
      <div className="flex min-h-10 min-w-0 flex-1 flex-col justify-center gap-0.5 max-sm:min-h-11">
        <button type="button" data-row={activity.id} onClick={onOpen} className={cx(ROW_OPEN, "font-medium text-primary")}>
          {activity.label}
        </button>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-tertiary">
          {times.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <Clock aria-hidden="true" className="size-3.5" />
              {times.map((row) => formatClock(row.time)).join(", ")}
            </span>
          )}
          {activity.minutes !== null && (
            <span className="inline-flex items-center gap-1">
              <Hourglass aria-hidden="true" className="size-3.5" />
              {lengthLabel(activity.minutes)}
            </span>
          )}
          {supplies.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <Things label="Needs" things={supplies.map((s) => ({ id: s.id, label: s.label, icon: supplyIcon(s) }))} />
              {got === supplies.length && (
                <>
                  <Check aria-hidden="true" className="size-4 text-mint-800 dark:text-mint-300" />
                  <span className="sr-only">Got everything</span>
                </>
              )}
            </span>
          )}
        </div>
      </div>
      {(activity.who || hosts.length > 1) && (
        <PersonChip action="Who runs it" what={activity.label} value={activity.who ? [activity.who] : []} onChange={(who) => actions.patch(activity.id, { who: who[0] ?? null })} compact />
      )}
    </Row>
  );
}

function OpenActivity({ activity, actions, onClose }: { activity: Activity; actions: ActivityActions; onClose: () => void }) {
  const { plan } = usePlan();
  const set = (change: Partial<Activity>) => actions.patch(activity.id, change);
  const here = { section: "activities" as const, id: activity.id, label: activity.label };
  const times = timesFor(activity.id, plan.schedule);
  const supplies = plan.supplies.filter((s) => activity.supplyIds.includes(s.id));
  return (
    <OpenRow
      id={activity.id}
      label={activity.label}
      onClose={onClose}
      menuLabel={`More actions for ${activity.label}`}
      actions={[
        { id: "todo", label: "Add a to-do for this", icon: ListTodo },
        { id: "remove", label: "Remove", icon: Trash2, destructive: true },
      ]}
      onAction={(id) => (id === "todo" ? actions.addTodo(activity) : actions.remove(activity))}
    >
      <div className="flex items-start gap-3">
        <IconTile icon={activityIcon(activity)} />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <LineField label="Activity" value={activity.label} onSave={(label) => set({ label })} onEnter={onClose} required maxLength={100} className="text-lg font-semibold sm:text-md" />
        <NoteField label="How it works" value={activity.about ?? ""} onSave={(about) => set({ about: about || null })} placeholder="How it works" maxLength={1000} className="text-secondary" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <TimeChip activity={activity} />
        <LengthChip activity={activity} onChange={(minutes) => set({ minutes })} />
        <PersonChip action="Who runs it" what={activity.label} value={activity.who ? [activity.who] : []} onChange={(who) => set({ who: who[0] ?? null })} />
        <SuppliesChip what={activity.label} value={activity.supplyIds} onChange={(supplyIds) => set({ supplyIds })} empty="What it needs" group={ACTIVITY_GROUP} />
      </div>
      {times.length + supplies.length > 0 && (
        <ul aria-label="When it is and what it needs" className="flex flex-wrap gap-2">
          {times.map((row) => (
            <li key={row.id} className="max-w-full">
              <LinkedChip
                to={{ section: "schedule", id: row.id, label: row.label === activity.label ? formatClock(row.time) : `${formatClock(row.time)} ${row.label}` }}
                from={here}
                icon={timeIcon(row, plan)}
              />
            </li>
          ))}
          {supplies.map((supply) => (
            <li key={supply.id} className="max-w-full">
              <LinkedChip to={{ section: "supplies", id: supply.id, label: supply.label }} from={here} icon={supplyIcon(supply)} done={supply.got} />
            </li>
          ))}
        </ul>
      )}
    </OpenRow>
  );
}

/** Puts an activity on the schedule: at a time of its own, or in one that's there, like "Games". */
function TimeChip({ activity }: { activity: Activity }) {
  const { plan, update, startTime } = usePlan();
  const times = timesFor(activity.id, plan.schedule);
  return (
    <ChipPopover
      label={times.length > 0 ? `${activity.label}: at ${times.map((row) => formatClock(row.time)).join(", ")}. Change` : `${activity.label}: put it on the schedule`}
      className={chip(times.length > 0)}
      width="w-72"
      face={
        <>
          <Clock aria-hidden="true" className="size-4 shrink-0" />
          {times.length > 0 ? times.map((row) => formatClock(row.time)).join(", ") : "When"}
        </>
      }
    >
      {(close) => (
        <div className="flex flex-col py-0.5">
          <form
            className="mx-2 mb-1 flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const time = String(new FormData(e.currentTarget).get("time") ?? "");
              if (!/^\d{2}:\d{2}$/.test(time)) return;
              update((p) => ({ ...p, schedule: [...p.schedule, timeForActivity(activity, time, newId())] }));
              close();
            }}
          >
            <input
              type="time"
              name="time"
              aria-label="A time of its own"
              // One that runs all party is put out as guests arrive.
              defaultValue={activity.minutes === 0 ? (startTime ?? USUAL_START) : nextTime(plan.schedule.map((row) => row.time), startTime)}
              className="min-h-9 min-w-0 flex-1 rounded-md border border-primary bg-primary px-2 text-md text-primary tabular-nums outline-hidden focus:border-brand max-sm:min-h-11 sm:text-sm dark:scheme-dark"
            />
            <Button type="submit" variant="outline">
              Add
            </Button>
          </form>
          {sortSchedule(plan.schedule).map((row) => {
            const on = row.activityIds.includes(activity.id);
            return (
              <Option
                key={row.id}
                on={on}
                aside={on ? undefined : formatClock(row.time)}
                onPick={() =>
                  update((p) => ({
                    ...p,
                    schedule: p.schedule.map((r) => (r.id === row.id ? { ...r, activityIds: on ? r.activityIds.filter((id) => id !== activity.id) : [...r.activityIds, activity.id] } : r)),
                  }))
                }
              >
                <span className="truncate">{row.label}</span>
              </Option>
            );
          })}
        </div>
      )}
    </ChipPopover>
  );
}

const LENGTHS = [0, 10, 15, 20, 30, 45, 60];

function LengthChip({ activity, onChange }: { activity: Activity; onChange: (minutes: number | null) => void }) {
  const { minutes } = activity;
  const length = lengthLabel(minutes);
  return (
    <ChipPopover
      label={length ? `${activity.label}: ${length}. Change how long` : `${activity.label}: how long`}
      className={chip(length !== null)}
      width="w-52"
      face={
        <>
          <Hourglass aria-hidden="true" className="size-4 shrink-0" />
          {length ?? "How long"}
        </>
      }
    >
      {(close) => (
        <div className="flex flex-col py-0.5">
          {LENGTHS.map((choice) => (
            <Option
              key={choice}
              on={choice === minutes}
              onPick={() => {
                onChange(choice === minutes ? null : choice);
                close();
              }}
            >
              {lengthLabel(choice)}
            </Option>
          ))}
          <label className="mx-3 mt-1 flex items-center gap-2 border-t border-secondary pt-2.5 pb-1.5 text-sm text-secondary">
            <input
              inputMode="numeric"
              aria-label="Minutes"
              defaultValue={minutes !== null && !LENGTHS.includes(minutes) ? minutes : ""}
              onChange={(e) => {
                const typed = wholeFrom(e.target.value);
                if (typed !== null && typed <= 24 * 60) onChange(typed);
              }}
              className="min-h-9 w-16 rounded-md border border-primary bg-primary px-2 text-md text-primary outline-hidden focus:border-brand max-sm:min-h-11 sm:text-sm"
            />
            min
          </label>
        </div>
      )}
    </ChipPopover>
  );
}

/** The activities that happen at a time. A new one can be added here. */
export function ActivitiesChip({ what, value, onChange }: { what: string; value: string[]; onChange: (ids: string[]) => void }) {
  const { plan, update } = usePlan();
  return (
    <LinkPicker
      label={`${what}: choose its activities`}
      find="Find or add an activity"
      items={plan.activities}
      value={value}
      onChange={onChange}
      onCreate={(label) => {
        const id = newId();
        update((p) => ({ ...p, activities: [...p.activities, newActivity(label, id)] }));
        return id;
      }}
      face={
        <>
          <Dices aria-hidden="true" className="size-4 shrink-0" />
          {value.length === 0 ? "Activities" : `${value.length} ${value.length === 1 ? "activity" : "activities"}`}
        </>
      }
    />
  );
}

// ── Ideas, for an event with a ready-made plan ──────────────────────────────────

const ACTIVITY_KINDS: { kind: ReadyActivity["kind"]; label: string }[] = [
  { kind: "easy", label: "Easygoing" },
  { kind: "game", label: "Games" },
];

export function ActivitiesDialog({
  open,
  onOpenChange,
  activities,
  people,
  added,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activities: ReadyActivity[];
  people: number;
  added: string[];
  onAdd: (id: string) => void;
}) {
  const [how, setHow] = useState<ReadyActivity | null>(null);
  const addButton = (activity: ReadyActivity) => {
    const isAdded = added.includes(activity.id);
    return (
      <Button
        variant={isAdded ? "ghost" : "outline"}
        // Not `disabled`, which would drop the keyboard's place, and Escape with it.
        aria-disabled={isAdded}
        className={cx(isAdded && "cursor-default opacity-60")}
        aria-label={isAdded ? `${activity.name} is added` : `Add ${activity.name}`}
        onClick={() => !isAdded && onAdd(activity.id)}
      >
        {isAdded ? "Added" : "Add"}
      </Button>
    );
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setHow(null);
        onOpenChange(next);
      }}
    >
      <DialogContent size="wide" className="sm:max-h-[calc(100dvh-4rem)] sm:overflow-y-auto">
        {how ? (
          <div className="flex flex-col gap-4">
            <button type="button" onClick={() => setHow(null)} className={`${TEXT_BUTTON} inline-flex items-center gap-1.5 self-start`}>
              <ArrowLeft aria-hidden="true" className="size-4" />
              All ideas
            </button>
            <div className="grid gap-5 sm:grid-cols-2">
              <PlanPicture name={how.picture} className="rounded-xl" />
              <div className="flex flex-col gap-3">
                <DialogTitle>{how.name}</DialogTitle>
                <p className="text-secondary">{how.about}</p>
                <HowItGoes activity={how} people={people} />
                <div>{addButton(how)}</div>
              </div>
            </div>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Activity ideas</DialogTitle>
              <DialogDescription>
                Adding one puts what it takes on your supplies, counted for {people} {people === 1 ? "person" : "people"}.
              </DialogDescription>
            </DialogHeader>
            {ACTIVITY_KINDS.map(({ kind, label }) => (
              <section key={kind} aria-label={label} className="flex flex-col gap-3">
                <h3 className="font-semibold text-primary">{label}</h3>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {activities
                    .filter((activity) => activity.kind === kind)
                    .map((activity) => (
                      <li key={activity.id} className="flex gap-3 rounded-xl border border-secondary p-2.5">
                        <PlanPicture name={activity.picture} className="h-17 w-24! shrink-0 rounded-lg" />
                        <div className="min-w-0 flex-1">
                          <p className="leading-snug font-medium text-primary">
                            {activity.name}
                            <span className="font-normal text-tertiary"> · {activityLength(activity)}</span>
                          </p>
                          <p className="text-sm text-secondary">{activity.about}</p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-3">
                            {addButton(activity)}
                            <button type="button" aria-label={`How ${activity.name} works`} onClick={() => setHow(activity)} className={TEXT_BUTTON}>
                              How it works
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
