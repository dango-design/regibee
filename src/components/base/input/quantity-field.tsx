"use client";

import { type ReactNode, useState } from "react";
import { Minus, Plus } from "@untitledui/icons";
import { Button as AriaButton, Group as AriaGroup, Input as AriaInput, NumberField as AriaNumberField } from "react-aria-components";
import { HintText } from "@/components/base/input/hint-text";
import { Label } from "@/components/base/input/label";
import { cx } from "@/lib/utils/cx";

/**
 * A whole number with − and + buttons beside it. People can still click the
 * number and type one, or use the arrow keys.
 *
 * Use it for counts: how many of an item, how many people. Not for money or
 * for a field that may be left empty, like a guest limit.
 *
 * Pass `value` and `onChange` to control it, or `name` and `defaultValue` in
 * an uncontrolled form: it sends the number in a hidden input named `name`.
 * Clearing the box puts the last number back, so it never sends an empty value.
 */
export interface QuantityFieldProps {
  label?: string;
  /** Names the field for screen readers when it has no visible label. */
  "aria-label"?: string;
  hint?: ReactNode;
  name?: string;
  value?: number;
  defaultValue?: number;
  onChange?: (value: number) => void;
  /** @default 1 */
  min?: number;
  max?: number;
  isDisabled?: boolean;
  isRequired?: boolean;
  className?: string;
}

const button = cx(
  "flex size-10 shrink-0 cursor-pointer items-center justify-center text-fg-secondary outline-hidden transition duration-100 ease-linear max-sm:size-11",
  "hover:bg-primary_hover hover:text-fg-secondary_hover pressed:bg-secondary",
  "disabled:cursor-not-allowed disabled:bg-transparent disabled:text-fg-disabled_subtle",
  "focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-inset",
);

export function QuantityField({
  label,
  "aria-label": ariaLabel,
  hint,
  name,
  value,
  defaultValue,
  onChange,
  min = 1,
  max,
  isDisabled,
  isRequired,
  className,
}: QuantityFieldProps) {
  const [own, setOwn] = useState(() => clamp(defaultValue ?? min, min, max));
  const current = value ?? own;

  const change = (next: number) => {
    // An empty box commits NaN. Ignoring it shows the last number again.
    if (Number.isNaN(next)) return;
    if (value === undefined) setOwn(next);
    onChange?.(next);
  };

  return (
    <AriaNumberField
      aria-label={label ? undefined : ariaLabel}
      value={current}
      onChange={change}
      minValue={min}
      maxValue={max}
      name={name}
      isDisabled={isDisabled}
      isRequired={isRequired}
      formatOptions={{ maximumFractionDigits: 0, useGrouping: false }}
      className={cx("group flex flex-col items-start gap-1.5", className)}
    >
      {label && <Label>{label}</Label>}
      <AriaGroup
        className={({ isFocusWithin, isDisabled }) =>
          cx(
            "inline-flex items-stretch overflow-hidden rounded-lg bg-primary shadow-xs ring-1 ring-primary transition-shadow duration-100 ease-linear ring-inset",
            isFocusWithin && !isDisabled && "ring-2 ring-brand",
            isDisabled && "cursor-not-allowed bg-disabled_subtle ring-disabled",
          )
        }
      >
        <AriaButton slot="decrement" className={button}>
          <Minus className="size-4" aria-hidden="true" />
        </AriaButton>
        <AriaInput
          className={cx(
            "w-12 min-w-0 border-x border-secondary bg-transparent px-1 text-center text-md font-medium text-primary tabular-nums outline-hidden",
            isDisabled && "cursor-not-allowed text-disabled",
          )}
        />
        <AriaButton slot="increment" className={button}>
          <Plus className="size-4" aria-hidden="true" />
        </AriaButton>
      </AriaGroup>
      {hint && <HintText>{hint}</HintText>}
    </AriaNumberField>
  );
}

function clamp(value: number, min: number, max: number | undefined) {
  return Math.min(max ?? Infinity, Math.max(min, value));
}
