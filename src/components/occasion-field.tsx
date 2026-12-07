"use client";

import { useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ChoiceChip } from "@/components/step-sections";
import { EVENT_TYPE_OPTIONS, eventTypeLabel, type EventType } from "@/lib/events";
import { OCCASION_GROUPS } from "@/lib/occasions";
import { cx } from "@/lib/utils/cx";

/** The occasions in the New page's groups (OCCASION_GROUPS), each with its label. */
function occasionGroups() {
  return OCCASION_GROUPS.map((group) => ({
    label: group.label,
    options: group.ids.flatMap((id) => EVENT_TYPE_OPTIONS.filter((o) => o.value === id)),
  }));
}

/**
 * A new event's first step: the occasions in their groups, as chips. The
 * phone app's version is in mobile/src/app/event-form.tsx.
 */
export function OccasionChoices({ value, onChoose }: { value: EventType; onChoose: (type: EventType) => void }) {
  return (
    <div role="group" aria-label="Occasion" className="flex flex-col gap-4">
      {occasionGroups().map((group) => (
        <div key={group.label} className="flex flex-col gap-2">
          <p className="text-sm font-medium text-tertiary">{group.label}</p>
          <div className="flex flex-wrap gap-2">
            {group.options.map((option) => (
              <ChoiceChip
                key={option.value}
                selected={value === option.value}
                onClick={() => onChoose(option.value)}
                label={option.label}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * The occasion on the edit page: "Occasion · Birthday ›". It's rarely
 * changed, so it shows as text, and a click opens the grouped list. Picking
 * one closes it.
 */
export function OccasionField({ value, onChange }: { value: EventType; onChange: (type: EventType) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left ring-1 ring-primary transition outline-none ring-inset hover:bg-primary_hover focus-visible:ring-2 focus-visible:ring-brand-solid"
      >
        <span className="flex-1 text-sm font-medium text-secondary">Occasion</span>
        <span className="text-md text-primary">{eventTypeLabel(value)}</span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-quaternary" />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Occasion</DialogTitle>
          </DialogHeader>
          <div role="radiogroup" aria-label="Occasion" className="flex flex-col gap-4">
            {occasionGroups().map((group) => (
              <div key={group.label} className="flex flex-col gap-1">
                <p className="px-2 text-sm font-medium text-tertiary">{group.label}</p>
                {group.options.map((option) => {
                  const selected = option.value === value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        onChange(option.value);
                        setOpen(false);
                      }}
                      className={cx(
                        "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-left text-md outline-none hover:bg-primary_hover focus-visible:ring-2 focus-visible:ring-brand-solid",
                        selected ? "font-semibold text-primary" : "text-secondary",
                      )}
                    >
                      <span className="flex-1">{option.label}</span>
                      {selected && <Check aria-hidden="true" className="size-4 text-brand-tertiary" />}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
