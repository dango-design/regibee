"use client";

// The day's schedule on the Planning tab: each time, what happens, who runs
// it and the supplies it uses. Only hosts see it.

import { useState } from "react";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { Input } from "@/components/base/input/input";
import { USUAL_START, formatClock, newTime, sortSchedule, type ScheduleRow } from "@/lib/event-planning";
import { PeoplePicker, SectionTop, SupplyPicker, newId, usePlan } from "./shared";

export function PlanSchedule() {
  const { plan, update, label, askRemove, ready, startTime } = usePlan();
  const [editing, setEditing] = useState<ScheduleRow | null>(null);
  const shown = sortSchedule(plan.schedule);
  const save = (row: ScheduleRow) => {
    update((p) => ({
      ...p,
      schedule: p.schedule.some((r) => r.id === row.id) ? p.schedule.map((r) => (r.id === row.id ? row : r)) : [...p.schedule, row],
    }));
    setEditing(null);
  };

  return (
    <section aria-label="Schedule" className="flex max-w-2xl flex-col gap-5">
      <SectionTop
        title="Schedule"
        sub={!startTime && plan.schedule.some((r) => r.fromStart !== null) ? `The event has no start time yet, so this starts at ${formatClock(USUAL_START)}.` : undefined}
      >
        {ready && (
          <Button variant="outline" onClick={ready.openActivities}>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="size-4" />
              Activity ideas
            </span>
          </Button>
        )}
      </SectionTop>

      <ul className="flex flex-col divide-y divide-secondary rounded-xl border border-secondary bg-primary">
        {shown.map((row) =>
          editing?.id === row.id ? (
            <li key={row.id} className="p-3">
              <TimeEditor
                row={row}
                onSave={save}
                onCancel={() => setEditing(null)}
                onRemove={() => {
                  setEditing(null);
                  askRemove({
                    title: `Remove "${row.label}"?`,
                    description: "It comes off the schedule.",
                    onConfirm: () => update((p) => ({ ...p, schedule: p.schedule.filter((r) => r.id !== row.id) })),
                  });
                }}
              />
            </li>
          ) : (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => setEditing(row)}
                className="flex w-full cursor-pointer items-start gap-3 p-3 text-left hover:bg-secondary"
              >
                <span className="w-20 shrink-0 font-medium tabular-nums text-secondary">{formatClock(row.time)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-primary">{row.label}</span>
                  {row.who && <span className="block text-sm text-tertiary">{label(row.who)}</span>}
                  {row.supplyIds.length > 0 && (
                    <span className="block text-sm text-tertiary">
                      Uses{" "}
                      {plan.supplies
                        .filter((s) => row.supplyIds.includes(s.id))
                        .map((s) => s.label.toLowerCase())
                        .join(", ")}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ),
        )}
        {editing && !plan.schedule.some((r) => r.id === editing.id) && (
          <li className="p-3">
            <TimeEditor row={editing} isNew onSave={save} onCancel={() => setEditing(null)} />
          </li>
        )}
        {shown.length === 0 && !editing && <li className="p-6 text-center text-sm text-tertiary">Nothing here yet.</li>}
      </ul>

      {!editing && (
        <Button
          variant="outline"
          className="self-start"
          onClick={() => setEditing(newTime("", "", newId()))}
        >
          <span className="inline-flex items-center gap-1.5">
            <Plus className="size-4" />
            Add a time
          </span>
        </Button>
      )}
    </section>
  );
}

function TimeEditor({
  row,
  isNew = false,
  onSave,
  onCancel,
  onRemove,
}: {
  row: ScheduleRow;
  isNew?: boolean;
  onSave: (row: ScheduleRow) => void;
  onCancel: () => void;
  onRemove?: () => void;
}) {
  const [time, setTime] = useState(row.time);
  const [label, setLabel] = useState(row.label);
  const [who, setWho] = useState(row.who ? [row.who] : []);
  const [supplyIds, setSupplyIds] = useState(row.supplyIds);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!time || !label.trim()) return;
        // A time a host sets stays put. Otherwise it follows the party's start.
        onSave({ ...row, time, fromStart: time === row.time ? row.fromStart : null, label: label.trim(), who: who[0] ?? null, supplyIds });
      }}
      className="flex flex-col gap-4"
    >
      <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3">
        <Input label="Time" type="time" value={time} onChange={setTime} isRequired />
        <Input label="What" value={label} onChange={setLabel} isRequired autoFocus={isNew} />
      </div>
      <PeoplePicker label="Who runs it" value={who} onChange={setWho} />
      <SupplyPicker label="Supplies it uses" value={supplyIds} onChange={setSupplyIds} />
      <div className="flex items-center gap-2">
        <Button type="submit">Save</Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        {onRemove && (
          <RowActionsMenu
            label={`More actions for ${row.label}`}
            className="ml-auto"
            actions={[{ id: "remove", label: "Remove", icon: Trash2, destructive: true }]}
            onAction={onRemove}
          />
        )}
      </div>
    </form>
  );
}
