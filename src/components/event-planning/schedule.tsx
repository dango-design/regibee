"use client";

// The day's schedule on the Planning tab: each time, what happens, who runs
// it, and the activities and supplies it uses, down a line. An activity brings
// its own supplies and person, so a time doesn't say them again. Something
// that stays out, like a photo corner, is one row like any other, at the time
// it's put out. Then a green line runs down the side until it's put away.
// Only hosts see it. The same day on a map is in map.tsx.

import { useState } from "react";
import { Clock, Map as MapIcon, MapPin, Timer, Trash2 } from "lucide-react";
import { ReadOnly } from "@/components/read-only";
import { cx } from "@/lib/utils/cx";
import {
  USUAL_START,
  activitiesAt,
  awayAt,
  dayRows,
  formatClock,
  lengthLabel,
  newTime,
  runsTime,
  suppliesAt,
  timeForActivity,
  timesFor,
  untilLabel,
  type DayRow,
  type ScheduleRow,
} from "@/lib/event-planning";
import { TIME_SUGGESTIONS, nextTime, notYet, readTime } from "@/lib/plan-quick-add";
import { ActivitiesChip } from "./activities";
import { ChipPopover, LineField, LinkedChip, Option, PersonChip, QuickAdd, Suggestions, chip } from "./controls";
import { IconTile, Things, activityIcon, supplyIcon, timeIcon } from "./icons";
import { EmptyList, LIST, OpenRow, ROW_OPEN, Row, useOpenFromLink } from "./rows";
import { AreaChip, ScheduleTop } from "./schedule-top";
import { WhoseFilter, filterPerson, newId, shownBy, useEmptyText, usePlan } from "./shared";
import { SuppliesChip } from "./todos";

const PARTS: { id: DayRow<ScheduleRow>["part"]; label: string }[] = [
  { id: "before", label: "Before the party" },
  { id: "party", label: "The party" },
  { id: "after", label: "After" },
];

export function PlanSchedule() {
  const { plan, update, askRemove, startTime, endTime, canEdit, filter } = usePlan();
  const emptyText = useEmptyText("Nothing on the schedule yet.");
  const [open, setOpen] = useState<string | null>(null);
  const runs = (row: ScheduleRow) => runsTime(row, plan);
  const shown = plan.schedule.filter((row) => shownBy(filter, [runs(row)].filter((key) => key !== null), runs(row) === null));
  const day = dayRows(shown, startTime, endTime);
  const waiting = plan.activities.filter((a) => timesFor(a.id, plan.schedule).length === 0);
  const patch = (id: string, change: Partial<ScheduleRow>) => update((p) => ({ ...p, schedule: p.schedule.map((r) => (r.id === id ? { ...r, ...change } : r)) }));
  const read = (text: string) => {
    const typed = readTime(text, startTime);
    return { label: typed.label, time: typed.time ?? nextTime(plan.schedule.map((r) => r.time), startTime) };
  };

  useOpenFromLink(plan.schedule, shown, setOpen);

  return (
    <section aria-label="Schedule" className="flex max-w-3xl flex-col gap-5">
      <ScheduleTop view="schedule" />
      <ReadOnly on={!canEdit} className="flex flex-col gap-5">
        {plan.schedule.length > 0 && <WhoseFilter />}

        {shown.length === 0 && (
          <EmptyList text={emptyText}>
            {canEdit && plan.schedule.length === 0 && (
              <Suggestions
                kind="time"
                label="Times to add"
                items={notYet(TIME_SUGGESTIONS, plan.schedule).map((s) => s.label)}
                onAdd={(item) => {
                  const { fromStart } = TIME_SUGGESTIONS.find((s) => s.label === item)!;
                  // Its time follows the party's start until a host sets one.
                  update((p) => ({ ...p, schedule: [...p.schedule, { ...newTime(startTime ?? USUAL_START, item, newId()), fromStart }] }));
                }}
              />
            )}
          </EmptyList>
        )}

        {PARTS.map(({ id: part, label }) => {
          const rows = day.filter((item) => item.part === part);
          if (rows.length === 0) return null;
          return (
            <div key={part} className="flex flex-col gap-2">
              {/* With no start time, the day has no parts. */}
              {startTime && <h3 className="text-sm font-semibold text-secondary">{label}</h3>}
              <ul aria-label={startTime ? label : "The day"} className={cx(LIST, "divide-y-0")}>
                {rows.map((item, i) =>
                  open === item.row.id ? (
                    <OpenTime
                      key={item.row.id}
                      row={item.row}
                      onPatch={(change) => patch(item.row.id, change)}
                      onClose={() => setOpen(null)}
                      onRemove={() =>
                        askRemove({
                          title: `Remove "${item.row.label}"?`,
                          description: "It comes off the schedule.",
                          onConfirm: () => update((p) => ({ ...p, schedule: p.schedule.filter((r) => r.id !== item.row.id) })),
                        })
                      }
                    />
                  ) : (
                    <TimeRow
                      key={item.row.id}
                      item={item}
                      first={i === 0}
                      last={i === rows.length - 1}
                      // Things put out together say the time once.
                      again={i > 0 && rows[i - 1].row.time === item.row.time && open !== rows[i - 1].row.id}
                      onPatch={(change) => patch(item.row.id, change)}
                      onOpen={() => setOpen(item.row.id)}
                    />
                  ),
                )}
              </ul>
            </div>
          );
        })}

        <div className="rounded-xl border border-secondary bg-primary transition-shadow focus-within:border-brand focus-within:shadow-sm">
          <QuickAdd
            label="Add a time"
            hint="3:30 Cake"
            read={(text) => [{ key: "time", text: formatClock(read(text).time) }]}
            onAdd={(text, plain) => {
              const typed = read(text);
              const label = plain ? text : typed.label;
              // Typing an activity's name puts that activity on the schedule.
              const activity = plan.activities.find((a) => a.label.toLowerCase() === label.toLowerCase());
              const row = activity ? timeForActivity(activity, typed.time, newId()) : newTime(typed.time, label, newId());
              update((p) => ({ ...p, schedule: [...p.schedule, { ...row, who: filterPerson(filter) }] }));
            }}
          />
        </div>

        {canEdit && waiting.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-secondary">Not on the schedule</h3>
            <Suggestions
              kind="activity"
              label="Activities to add"
              items={waiting.map((a) => a.label)}
              onAdd={(item) => {
                const activity = waiting.find((a) => a.label === item)!;
                const id = newId();
                // One that runs all party is put out as guests arrive.
                const time = activity.minutes === 0 ? (startTime ?? USUAL_START) : nextTime(plan.schedule.map((r) => r.time), startTime);
                update((p) => ({ ...p, schedule: [...p.schedule, timeForActivity(activity, time, id)] }));
                // Its time is a guess, so it opens to be set.
                setOpen(id);
              }}
            />
          </div>
        )}
      </ReadOnly>
    </section>
  );
}

/** How many lines show for things that are out. More than this is a blur. */
const MOST_LINES = 4;

/** The line down the day, above or below a time's icon: one gray line, or a green one for each thing that's out. */
function Rail({ out, half, edge }: { out: number; half: "top" | "bottom"; /** The list starts or ends here. */ edge: boolean }) {
  if (edge && out === 0) return null;
  return (
    <span aria-hidden="true" className={cx("absolute inset-x-0 flex justify-center gap-1", half === "top" ? "top-0 bottom-1/2" : "top-1/2 bottom-0")}>
      {out === 0 ? <span className="w-0.5 bg-border-primary" /> : Array.from({ length: Math.min(out, MOST_LINES) }, (_, i) => <span key={i} className="w-0.75 bg-mint-400 dark:bg-mint-500" />)}
    </span>
  );
}

function TimeRow({ item, first, last, again, onPatch, onOpen }: { item: DayRow<ScheduleRow>; first: boolean; last: boolean; again: boolean; onPatch: (change: Partial<ScheduleRow>) => void; onOpen: () => void }) {
  const { plan, hosts, endTime } = usePlan();
  const { row, above, below, away } = item;
  const activities = activitiesAt(row, plan);
  // What the time is named after isn't shown twice. Its link is in the open row.
  const unsaid = (thing: { label: string }) => !row.label.toLowerCase().includes(thing.label.toLowerCase());
  const others = activities.filter(unsaid);
  const minutes = activities.reduce((sum, a) => sum + (a.minutes ?? 0), 0);
  const length = untilLabel(row, endTime) ?? (minutes > 0 ? lengthLabel(minutes) : null);
  const uses = [...others.map((a) => ({ id: a.id, label: a.label, icon: activityIcon(a) })), ...suppliesAt(row, plan).filter(unsaid).map((s) => ({ id: s.id, label: s.label, icon: supplyIcon(s) }))];
  const where = plan.areas.find((a) => a.id === row.areaId);
  const putAway = away.map((out) => ({ id: out.id, label: out.label, icon: timeIcon(out, plan) }));
  // A picked person, or whoever runs its one activity.
  const runner = runsTime(row, plan);
  const [clock, half] = formatClock(row.time).split(" ");
  return (
    <Row className="min-h-17 items-stretch gap-2.5 py-0 sm:gap-4">
      <span aria-hidden="true" className={cx("flex w-11 shrink-0 flex-col items-end justify-center leading-tight tabular-nums sm:w-13", again && "invisible")}>
        <span className="font-semibold text-primary">{clock}</span>
        <span className="text-xs text-tertiary">{half}</span>
      </span>
      <span className="relative flex shrink-0 items-center">
        <Rail out={above} half="top" edge={first} />
        <Rail out={below} half="bottom" edge={last} />
        {/* A ring in the list's own color, so the line stops short of the icon. */}
        <span className="relative rounded-full bg-primary p-1">
          <IconTile icon={timeIcon(row, plan)} className="rounded-full" />
        </span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 py-3">
        <button type="button" data-row={row.id} onClick={onOpen} className={cx(ROW_OPEN, "block w-full font-medium text-primary")}>
          <span className="sr-only">{formatClock(row.time)} </span>
          {row.label}
        </button>
        {(length || where || uses.length > 0 || putAway.length > 0) && (
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            {length && (
              <span className="inline-flex items-center gap-1 text-sm text-tertiary">
                <Clock aria-hidden="true" className="size-3.5" />
                {length}
              </span>
            )}
            {where && (
              <span className="inline-flex min-w-0 items-center gap-1 text-sm text-tertiary">
                <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
                <span className="truncate">{where.name}</span>
              </span>
            )}
            <Things label="Uses" things={uses} />
            {putAway.length > 0 && (
              <span aria-hidden="true" className="text-sm text-tertiary">
                Put away
              </span>
            )}
            <Things label="Put away" things={putAway} />
          </span>
        )}
      </span>
      {(runner || hosts.length > 1) && (
        <span className="self-center">
          <PersonChip action="Who runs it" what={row.label} value={runner ? [runner] : []} onChange={(who) => onPatch({ who: who[0] ?? null })} compact />
        </span>
      )}
    </Row>
  );
}

/** For something that stays out, like a photo corner: until the party ends, or a time of its own. */
function UntilChip({ row, onChange }: { row: ScheduleRow; onChange: (until: string | null) => void }) {
  const { endTime } = usePlan();
  const until = untilLabel(row, endTime);
  return (
    <ChipPopover
      label={until ? `${row.label}: stays out. ${until}. Change` : `${row.label}: it stays out`}
      className={chip(until !== null)}
      width="w-72"
      face={
        <>
          <Timer aria-hidden="true" className="size-4 shrink-0" />
          {until ?? "Stays out"}
        </>
      }
    >
      {(close) => (
        <div className="flex flex-col py-0.5">
          <Option
            on={row.until === "end"}
            aside={endTime ? formatClock(endTime) : undefined}
            onPick={() => {
              onChange(row.until === "end" ? null : "end");
              close();
            }}
          >
            Until the party ends
          </Option>
          <label className="mx-3 mt-1 flex items-center justify-between gap-2 border-t border-secondary pt-2.5 pb-1.5 text-sm text-secondary">
            Until
            <input
              type="time"
              defaultValue={awayAt(row, endTime) ?? ""}
              onBlur={(e) => {
                // Past the time it's put out, or it would never be out.
                if (/^\d{2}:\d{2}$/.test(e.target.value) && e.target.value > row.time && e.target.value !== awayAt(row, endTime)) onChange(e.target.value);
              }}
              className="min-h-9 rounded-md border border-primary bg-primary px-2 text-md text-primary tabular-nums outline-hidden focus:border-brand max-sm:min-h-11 sm:text-sm dark:scheme-dark"
            />
          </label>
          {row.until !== null && (
            <Option
              onPick={() => {
                onChange(null);
                close();
              }}
            >
              It doesn&apos;t stay out
            </Option>
          )}
        </div>
      )}
    </ChipPopover>
  );
}

function OpenTime({ row, onPatch, onClose, onRemove }: { row: ScheduleRow; onPatch: (change: Partial<ScheduleRow>) => void; onClose: () => void; onRemove: () => void }) {
  // What's in the field while it's typed. The list sorts by time, so it's kept once the host leaves the field.
  const [time, setTime] = useState(row.time);
  const { plan, go } = usePlan();
  const here = { section: "schedule" as const, id: row.id, label: row.label };
  const activities = activitiesAt(row, plan);
  const supplies = suppliesAt(row, plan);
  const keep = () => {
    // A time a host sets stays put. Otherwise it follows the party's start.
    if (/^\d{2}:\d{2}$/.test(time) && time !== row.time) onPatch({ time, fromStart: null });
    else if (!time) setTime(row.time);
  };
  return (
    <OpenRow
      id={row.id}
      label={row.label}
      onClose={() => {
        keep();
        onClose();
      }}
      menuLabel={`More actions for ${row.label}`}
      actions={[
        { id: "map", label: "Show on the map", icon: MapIcon },
        { id: "remove", label: "Remove", icon: Trash2, destructive: true },
      ]}
      onAction={(id) => (id === "map" ? go("map", row.id) : onRemove())}
    >
      <div className="flex flex-wrap items-center gap-3">
        <IconTile icon={timeIcon(row, plan)} className="rounded-full" />
        <span className="relative flex items-center">
          <Clock aria-hidden="true" className="pointer-events-none absolute left-2.5 size-4 text-fg-quaternary" />
          <input
            type="time"
            aria-label="Time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            onBlur={keep}
            className="min-h-9 rounded-md border border-primary bg-primary pr-2 pl-8.5 text-md text-primary tabular-nums outline-hidden focus:border-brand max-sm:min-h-11 sm:text-sm dark:scheme-dark [&::-webkit-calendar-picker-indicator]:hidden"
          />
        </span>
        <LineField
          label="What happens"
          value={row.label}
          onSave={(label) => onPatch({ label })}
          onEnter={onClose}
          required
          maxLength={100}
          className="min-w-40 flex-1 text-lg font-semibold sm:text-md"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <PersonChip action="Who runs it" what={row.label} value={row.who ? [row.who] : []} onChange={(who) => onPatch({ who: who[0] ?? null })} />
        <UntilChip row={row} onChange={(until) => onPatch({ until })} />
        <ActivitiesChip what={row.label} value={row.activityIds} onChange={(activityIds) => onPatch({ activityIds })} />
        <SuppliesChip what={row.label} value={row.supplyIds} onChange={(supplyIds) => onPatch({ supplyIds })} />
        {plan.areas.length > 0 && <AreaChip what={row.label} value={row.areaId} onChange={(areaId) => onPatch({ areaId })} />}
      </div>
      {activities.length + supplies.length > 0 && (
        <ul aria-label="What it uses" className="flex flex-wrap gap-2">
          {activities.map((a) => (
            <li key={a.id} className="max-w-full">
              <LinkedChip to={{ section: "activities", id: a.id, label: a.label }} from={here} icon={activityIcon(a)} />
            </li>
          ))}
          {supplies.map((s) => (
            <li key={s.id} className="max-w-full">
              <LinkedChip to={{ section: "supplies", id: s.id, label: s.label }} from={here} icon={supplyIcon(s)} done={s.got} />
            </li>
          ))}
        </ul>
      )}
    </OpenRow>
  );
}
