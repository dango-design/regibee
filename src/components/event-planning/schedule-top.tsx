"use client";

// What the Schedule's list and its map share: the heading with the switch
// between them, and the chip for where a time happens.

import { MapPin, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/segmented-control";
import { USUAL_START, formatClock } from "@/lib/event-planning";
import { ChipPopover, Option, chip } from "./controls";
import { SectionTop, usePlan } from "./shared";
import type { ReactNode } from "react";

/** A host who can't edit the plan still uses all of it, so it goes outside ReadOnly. */
export function ScheduleTop({ view, children }: { view: "schedule" | "map"; children?: ReactNode }) {
  const { plan, startTime, go } = usePlan();
  return (
    <SectionTop
      title="Schedule"
      sub={!startTime && plan.schedule.some((r) => r.fromStart !== null) ? `The event has no start time yet, so this starts at ${formatClock(USUAL_START)}.` : undefined}
    >
      <SegmentedControl
        label="Show the day as"
        hideLabel
        className="w-full sm:w-40"
        options={[
          { value: "schedule", label: "List" },
          { value: "map", label: "Map" },
        ]}
        value={view}
        onChange={(next) => go(next)}
      />
      {plan.schedule.length > 0 && (
        <Button variant="outline" onClick={() => go("sheet")}>
          <span className="inline-flex items-center gap-1.5">
            <Printer className="size-4" />
            Day-of sheet
          </span>
        </Button>
      )}
      {children}
    </SectionTop>
  );
}

/** The area of the map a time happens in. */
export function AreaChip({ what, value, onChange }: { what: string; value: string | null; onChange: (areaId: string | null) => void }) {
  const { plan } = usePlan();
  const area = plan.areas.find((a) => a.id === value);
  return (
    <ChipPopover
      label={area ? `${what}: in ${area.name}. Change` : `${what}: where it happens`}
      className={chip(Boolean(area))}
      face={
        <>
          <MapPin aria-hidden="true" className="size-4 shrink-0" />
          <span className="truncate">{area?.name ?? "Where it happens"}</span>
        </>
      }
    >
      {(close) => (
        <div className="flex flex-col py-0.5">
          {plan.areas.map((a) => (
            <Option
              key={a.id}
              on={a.id === value}
              onPick={() => {
                onChange(a.id === value ? null : a.id);
                close();
              }}
            >
              <span className="truncate">{a.name}</span>
            </Option>
          ))}
        </div>
      )}
    </ChipPopover>
  );
}
