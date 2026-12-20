"use client";

// The day's schedule on the Planning tab: each time, what happens, who runs
// it, where on the map and the supplies it uses, down a line. Only hosts see
// it. The same day on a map is in map.tsx.

import { useEffect, useState } from "react";
import { Clock, Map as MapIcon, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReadOnly } from "@/components/read-only";
import { cx } from "@/lib/utils/cx";
import { USUAL_START, formatClock, newTime, sortSchedule, type ScheduleRow } from "@/lib/event-planning";
import { TIME_SUGGESTIONS, nextTime, notYet, readTime } from "@/lib/plan-quick-add";
import { LineField, PersonChip, QuickAdd, Suggestions } from "./controls";
import { EmptyList, LIST, OpenRow, ROW_OPEN, Row } from "./rows";
import { AreaChip, ScheduleTop } from "./schedule-top";
import { newId, usePlan } from "./shared";
import { SuppliesChip } from "./todos";

export function PlanSchedule() {
  const { plan, update, askRemove, ready, startTime, opened, clearOpened, canEdit } = usePlan();
  const [open, setOpen] = useState<string | null>(null);
  const shown = sortSchedule(plan.schedule);
  const patch = (id: string, change: Partial<ScheduleRow>) => update((p) => ({ ...p, schedule: p.schedule.map((r) => (r.id === id ? { ...r, ...change } : r)) }));
  const read = (text: string) => {
    const typed = readTime(text, startTime);
    return { label: typed.label, time: typed.time ?? nextTime(plan.schedule.map((r) => r.time), startTime) };
  };

  useEffect(() => {
    if (!opened || !plan.schedule.some((r) => r.id === opened)) return;
    setOpen(opened);
    clearOpened();
  }, [opened, plan.schedule, clearOpened]);

  return (
    <section aria-label="Schedule" className="flex max-w-3xl flex-col gap-5">
      <ScheduleTop view="schedule">
        {ready && canEdit && (
          <Button variant="outline" onClick={ready.openActivities}>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="size-4" />
              Activity ideas
            </span>
          </Button>
        )}
      </ScheduleTop>

      <ReadOnly on={!canEdit} className="flex flex-col gap-5">
        {shown.length === 0 && (
          <EmptyList text="Nothing on the schedule yet.">
            {canEdit && (
              <Suggestions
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

        <ul aria-label="The day" className={cx(LIST, "divide-y-0 py-1")}>
          {shown.map((row, i) =>
            open === row.id ? (
              <OpenTime
                key={row.id}
                row={row}
                onPatch={(change) => patch(row.id, change)}
                onClose={() => setOpen(null)}
                onRemove={() =>
                  askRemove({
                    title: `Remove "${row.label}"?`,
                    description: "It comes off the schedule.",
                    onConfirm: () => update((p) => ({ ...p, schedule: p.schedule.filter((r) => r.id !== row.id) })),
                  })
                }
              />
            ) : (
              <TimeRow key={row.id} row={row} first={i === 0} last={i === shown.length - 1} onPatch={(change) => patch(row.id, change)} onOpen={() => setOpen(row.id)} />
            ),
          )}
          <li className={cx(shown.length > 0 && "mt-1 border-t border-secondary")}>
            <QuickAdd
              label="Add a time"
              hint="3:30 Cake"
              read={(text) => [{ key: "time", text: formatClock(read(text).time) }]}
              onAdd={(text, plain) => {
                const typed = read(text);
                update((p) => ({ ...p, schedule: [...p.schedule, newTime(typed.time, plain ? text : typed.label, newId())] }));
              }}
            />
          </li>
        </ul>
      </ReadOnly>
    </section>
  );
}

function TimeRow({ row, first, last, onPatch, onOpen }: { row: ScheduleRow; first: boolean; last: boolean; onPatch: (change: Partial<ScheduleRow>) => void; onOpen: () => void }) {
  const { plan, hosts } = usePlan();
  const under = [plan.areas.find((a) => a.id === row.areaId)?.name, plan.supplies.filter((s) => row.supplyIds.includes(s.id)).map((s) => s.label).join(", ")];
  return (
    <Row className="py-0">
      <button type="button" data-row={row.id} onClick={onOpen} className={cx(ROW_OPEN, "flex flex-1 items-stretch gap-3")}>
        <span className="w-18 shrink-0 py-2.5 text-right text-sm leading-6 text-tertiary tabular-nums">{formatClock(row.time)}</span>
        {/* The line down the day, and this time's dot on it. */}
        <span aria-hidden="true" className="relative w-3 shrink-0">
          <span className={cx("absolute left-1/2 w-px -translate-x-1/2 bg-border-primary", first ? "top-5.5" : "top-0", last ? "h-5.5" : "bottom-0", first && last && "hidden")} />
          <span className="absolute top-4 left-1/2 size-3 -translate-x-1/2 rounded-full border-2 border-brand bg-primary" />
        </span>
        <span className="min-w-0 flex-1 py-2.5">
          <span className="block leading-6 font-medium text-primary">{row.label}</span>
          {under.some(Boolean) && <span className="block truncate text-sm text-tertiary">{under.filter(Boolean).join(" · ")}</span>}
        </span>
      </button>
      {(row.who || hosts.length > 1) && (
        <span className="self-center">
          <PersonChip action="Who runs it" what={row.label} value={row.who ? [row.who] : []} onChange={(who) => onPatch({ who: who[0] ?? null })} compact />
        </span>
      )}
    </Row>
  );
}

function OpenTime({ row, onPatch, onClose, onRemove }: { row: ScheduleRow; onPatch: (change: Partial<ScheduleRow>) => void; onClose: () => void; onRemove: () => void }) {
  const { plan, go } = usePlan();
  // What's in the field while it's typed. The list sorts by time, so it's kept once the host leaves the field.
  const [time, setTime] = useState(row.time);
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
        <SuppliesChip what={row.label} value={row.supplyIds} onChange={(supplyIds) => onPatch({ supplyIds })} empty="Supplies it uses" />
        {plan.areas.length > 0 && <AreaChip what={row.label} value={row.areaId} onChange={(areaId) => onPatch({ areaId })} />}
      </div>
    </OpenRow>
  );
}
