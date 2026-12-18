"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { usePlaceSuggestions } from "@/components/place-suggestions";
import type { pickPlace, suggestPlaces } from "@/lib/actions/places";
import { cx } from "@/lib/utils/cx";

/** An event's place as the form keeps it. */
export interface PlaceValue {
  name: string;
  address: string;
  /** Google's id, when the place was picked from the suggestions. */
  placeId: string | null;
}

/**
 * The event form's Place and Address fields, with suggestions from Google as
 * the host types in either (src/lib/place-search.ts). Picking a business
 * fills in both and keeps Google's id for the maps link. Picking an address
 * fills in the Address only. Typing in either field by hand drops the id.
 *
 * With `addressOnly`, it shows only the Address, as for a meal train's
 * drop-off address. Picks there never keep an id.
 */
export function PlaceFields({
  value,
  onChange,
  addressOnly = false,
  addressLabel = "Address",
  addressHint,
  namePlaceholder,
  fieldClassName,
  suggestAction,
  pickAction,
}: {
  value: PlaceValue;
  onChange: (next: PlaceValue) => void;
  addressOnly?: boolean;
  addressLabel?: string;
  addressHint?: ReactNode;
  namePlaceholder?: string;
  /** Classes for each field's wrapper, such as a grid column span. */
  fieldClassName?: string;
  /** Stories pass stand-ins for the server actions. */
  suggestAction?: typeof suggestPlaces;
  pickAction?: typeof pickPlace;
}) {
  const nameInput = useRef<HTMLInputElement>(null);
  const addressInput = useRef<HTMLTextAreaElement>(null);
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  });

  const { search, handlers, list } = usePlaceSuggestions({
    fields: { name: nameInput, address: addressInput },
    onPick: (pick) => {
      const now = valueRef.current;
      onChange(
        addressOnly
          ? { ...now, address: pick.address, placeId: null }
          : { name: pick.name ?? now.name, address: pick.address, placeId: pick.placeId },
      );
    },
    suggestAction,
    pickAction,
  });

  const type = (field: "name" | "address", text: string) => {
    // Typed by hand, so whatever Google id the place had no longer fits it.
    onChange({ ...valueRef.current, [field]: text, placeId: null });
    search(field, text);
  };

  return (
    <>
      {!addressOnly && (
        <div className={cx("relative", fieldClassName)}>
          <Input
            ref={nameInput}
            label="Place"
            value={value.name}
            onChange={(text) => type("name", text)}
            {...handlers("name")}
            maxLength={120}
            placeholder={namePlaceholder}
            autoComplete="off"
          />
          {list("name")}
        </div>
      )}
      <div className={cx("relative", fieldClassName)}>
        <TextArea
          textAreaRef={addressInput}
          label={addressLabel}
          value={value.address}
          onChange={(text) => type("address", text)}
          {...handlers("address")}
          maxLength={300}
          rows={2}
          placeholder={"123 Main St\nSan Francisco, CA 94102"}
          hint={addressHint}
          autoComplete="off"
        />
        {list("address")}
      </div>
    </>
  );
}
