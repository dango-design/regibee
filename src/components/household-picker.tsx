"use client";

import { Checkbox } from "@/components/base/checkbox/checkbox";
import { QuantityField } from "@/components/base/input/quantity-field";
import type { HouseholdMember } from "@/lib/households";
import { cx } from "@/lib/utils/cx";

/**
 * "Who's coming?" on a family's RSVP: a box for each person on the
 * invitation, and, when the host lets them bring others, how many
 * (src/lib/households.ts). The guest RSVP form and the host's guest dialog
 * both use it.
 */
export function HouseholdPicker({
  members,
  going,
  onChange,
  extraLimit,
  extras,
  onExtras,
  askKids = false,
  extraKids = 0,
  onExtraKids,
  legend = "Who's coming?",
}: {
  members: HouseholdMember[];
  /** The ids of the people going. */
  going: string[];
  onChange: (going: string[]) => void;
  /** How many others the family may bring. 0 hides the field. */
  extraLimit: number;
  extras: number;
  onExtras: (extras: number) => void;
  /** Ask how many of the others are kids. */
  askKids?: boolean;
  extraKids?: number;
  onExtraKids?: (kids: number) => void;
  legend?: string;
}) {
  const toggle = (id: string, on: boolean) => {
    const next = new Set(going);
    if (on) next.add(id);
    else next.delete(id);
    // In the family's own order.
    onChange(members.filter((m) => next.has(m.id)).map((m) => m.id));
  };

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1.5 text-sm font-medium text-secondary">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {members.map((member) => {
          const on = going.includes(member.id);
          return (
            <Checkbox
              key={member.id}
              size="md"
              isSelected={on}
              onChange={(value) => toggle(member.id, value)}
              label={
                <span className="text-primary">
                  {member.name}
                  {member.kid && <span className="font-normal text-tertiary"> · Kid</span>}
                </span>
              }
              className={cx(
                "cursor-pointer rounded-xl border px-3 py-2.5 transition",
                on ? "border-brand-solid bg-brand-primary" : "border-secondary hover:border-primary",
              )}
            />
          );
        })}
      </div>
      {extraLimit > 0 && (
        <div className={cx("grid gap-4", askKids && extras > 0 && "sm:grid-cols-2")}>
          <QuantityField
            label="Anyone else coming?"
            value={Math.min(extras, extraLimit)}
            onChange={(value) => {
              onExtras(value);
              if (extraKids > value) onExtraKids?.(value);
            }}
            min={0}
            max={extraLimit}
          />
          {askKids && extras > 0 && (
            <QuantityField
              label="How many of them are kids?"
              value={Math.min(extraKids, extras)}
              onChange={(value) => onExtraKids?.(value)}
              min={0}
              max={extras}
            />
          )}
        </div>
      )}
    </fieldset>
  );
}
