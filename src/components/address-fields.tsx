"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Input } from "@/components/base/input/input";
import { usePlaceSuggestions } from "@/components/place-suggestions";
import type { pickPlace, suggestPlaces } from "@/lib/actions/places";
import {
  ADDRESS_PART_LABELS,
  ADDRESS_PART_LIMITS,
  joinAddress,
  splitAddress,
  withPickedAddress,
  type AddressParts,
} from "@/lib/address-parts";
import { cx } from "@/lib/utils/cx";

/**
 * A mailing address: name, street, apartment, city, state and ZIP, a field
 * each, so nobody has to start a new line. Typing a street suggests addresses
 * from Google, and picking one fills in the street, city, state and ZIP.
 * Signed out there are no suggestions (src/lib/actions/places.ts), and the
 * browser's own autofill still works.
 *
 * The value is the address as text with line breaks, as it's saved
 * (src/lib/address-parts.ts).
 */
export function AddressFields({
  label,
  hideLabel = false,
  value,
  onChange,
  hint,
  isRequired = false,
  suggestAction,
  pickAction,
}: {
  /** What the address is for, such as "Shipping address". */
  label: string;
  /** Leaves the label to screen readers, under a heading that already says it. */
  hideLabel?: boolean;
  value: string;
  onChange: (address: string) => void;
  hint?: ReactNode;
  /** Asks for a street and a city. */
  isRequired?: boolean;
  /** Stories pass stand-ins for the server actions. */
  suggestAction?: typeof suggestPlaces;
  pickAction?: typeof pickPlace;
}) {
  // The fields keep what's typed as it is. Splitting the joined text again on
  // every key would move a city into the street while the street is empty.
  const [parts, setParts] = useState(() => splitAddress(value));
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    // Changed from outside, such as by a save that tidied it.
    setShown(value);
    setParts(splitAddress(value));
  }

  // The browser's autofill fills several fields at once, maybe before the next
  // render, so each change builds on the latest fields and not the rendered ones.
  const latest = useRef(parts);
  useEffect(() => {
    latest.current = parts;
  }, [parts]);

  const update = (next: AddressParts) => {
    const text = joinAddress(next);
    latest.current = next;
    setParts(next);
    setShown(text);
    onChange(text);
  };

  const hintId = useId();
  const streetInput = useRef<HTMLInputElement>(null);
  const { search, handlers, list } = usePlaceSuggestions({
    fields: { street: streetInput },
    onPick: (pick) => update(withPickedAddress(latest.current, pick.address)),
    suggestAction,
    pickAction,
  });

  const change = (part: keyof AddressParts, text: string) => update({ ...latest.current, [part]: text });

  const field = (part: keyof AddressParts) => ({
    label: ADDRESS_PART_LABELS[part],
    value: parts[part],
    maxLength: ADDRESS_PART_LIMITS[part],
  });

  return (
    <fieldset className="min-w-0" aria-describedby={hint ? hintId : undefined}>
      <legend className={cx("text-sm font-semibold text-primary", hideLabel ? "sr-only" : "mb-3")}>{label}</legend>
      <div className="grid grid-cols-6 gap-x-3 gap-y-4">
        <div className="col-span-6">
          <Input {...field("name")} onChange={(text) => change("name", text)} autoComplete="name" />
        </div>
        <div className="relative col-span-6">
          <Input
            {...field("street")}
            ref={streetInput}
            onChange={(text) => {
              change("street", text);
              search("street", text);
            }}
            {...handlers("street")}
            isRequired={isRequired}
            autoComplete="address-line1"
          />
          {list("street")}
        </div>
        <div className="col-span-6">
          <Input {...field("unit")} onChange={(text) => change("unit", text)} autoComplete="address-line2" />
        </div>
        <div className="col-span-6 sm:col-span-3">
          <Input {...field("city")} onChange={(text) => change("city", text)} isRequired={isRequired} autoComplete="address-level2" />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <Input {...field("state")} onChange={(text) => change("state", text)} autoComplete="address-level1" />
        </div>
        <div className="col-span-4 sm:col-span-2">
          <Input {...field("zip")} onChange={(text) => change("zip", text)} autoComplete="postal-code" />
        </div>
      </div>
      {hint && (
        <p id={hintId} className="mt-1.5 text-sm text-tertiary">
          {hint}
        </p>
      )}
    </fieldset>
  );
}
