"use client";

import { useRef } from "react";
import { cx } from "@/lib/utils/cx";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  /** The choice most people want, such as the invitation: wider than the rest, and in the brand's color. */
  main?: boolean;
}

/**
 * A row of two to five choices with one picked, such as a guest's RSVP or a
 * co-host's role. Use it for a short set people pick often. A long set, or one
 * people rarely change, goes in a SelectField.
 *
 * It's a radio group: arrow keys move the choice, as in any radio group. The
 * phone app's SegmentedControl (mobile/src/components/segmented-control.tsx)
 * looks and reads the same.
 */
export function SegmentedControl<T extends string>({
  label,
  hideLabel = false,
  options,
  value,
  onChange,
  disabled = false,
  className,
}: {
  /** Shown above the row, or only read out when `hideLabel` is set. */
  label: string;
  hideLabel?: boolean;
  options: SegmentOption<T>[];
  /** Null for nothing picked yet. */
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const index = options.findIndex((o) => o.value === value);

  const move = (step: number) => {
    const next = (Math.max(index, 0) + step + options.length) % options.length;
    onChange(options[next].value);
    buttons.current[next]?.focus();
  };

  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      {/* The group reads its label from aria-label, so the visible one isn't read twice. */}
      {!hideLabel && (
        <span aria-hidden="true" className="text-sm font-medium text-secondary">
          {label}
        </span>
      )}
      <div
        role="radiogroup"
        aria-label={label}
        className={cx("flex w-full rounded-lg bg-tertiary p-0.5", disabled && "opacity-50")}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight" || event.key === "ArrowDown") {
            event.preventDefault();
            move(1);
          } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
            event.preventDefault();
            move(-1);
          }
        }}
      >
        {options.map((option, i) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              ref={(el) => {
                buttons.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              // Only the picked choice is a tab stop, as in a radio group.
              tabIndex={selected || (index === -1 && i === 0) ? 0 : -1}
              disabled={disabled}
              onClick={() => !selected && onChange(option.value)}
              className={cx(
                // Narrower padding and text on a small phone, so four choices like "Can't go" fit at 320px.
                option.main ? "flex-[1.3] sm:flex-[1.6]" : "flex-1",
                "min-h-9 min-w-0 cursor-pointer truncate rounded-md px-1 text-[13px] transition sm:px-2 sm:text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand-solid disabled:cursor-not-allowed max-sm:min-h-11",
                option.main
                  ? selected
                    ? "bg-brand-solid font-semibold text-primary_on-brand shadow-xs"
                    : "font-semibold text-brand-secondary hover:text-brand-secondary_hover"
                  : selected
                    ? "bg-primary font-semibold text-primary shadow-xs"
                    : "font-medium text-tertiary hover:text-secondary",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
