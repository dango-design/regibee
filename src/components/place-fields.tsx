"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { MapPin, Building2 } from "lucide-react";
import { Input } from "@/components/base/input/input";
import { TextArea } from "@/components/base/textarea/textarea";
import { pickPlace, suggestPlaces } from "@/lib/actions/places";
import { newPlaceSession, placeQuery, PLACE_SEARCH_DELAY_MS, type PlaceSuggestion } from "@/lib/place-search";
import { cx } from "@/lib/utils/cx";

/** An event's place as the form keeps it. */
export interface PlaceValue {
  name: string;
  address: string;
  /** Google's id, when the place was picked from the suggestions. */
  placeId: string | null;
}

type Field = "name" | "address";

// Once the server says it has no Google key, no field on the page asks again.
let placesOff = false;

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
  suggestAction = suggestPlaces,
  pickAction = pickPlace,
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
  const listId = useId();
  const [open, setOpen] = useState<Field | null>(null);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [active, setActive] = useState(-1);
  const session = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Answers that arrive after a newer search, or after a pick, are dropped.
  const latest = useRef(0);
  const nameInput = useRef<HTMLInputElement>(null);
  const addressInput = useRef<HTMLTextAreaElement>(null);
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  });

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const close = () => {
    latest.current++;
    if (timer.current) clearTimeout(timer.current);
    setOpen(null);
    setSuggestions([]);
    setActive(-1);
  };

  const search = (field: Field, text: string) => {
    if (timer.current) clearTimeout(timer.current);
    const query = placesOff ? null : placeQuery(text);
    if (!query) {
      close();
      return;
    }
    const request = ++latest.current;
    timer.current = setTimeout(async () => {
      session.current ??= newPlaceSession();
      try {
        const result = await suggestAction(query, session.current);
        if (request !== latest.current) return;
        if ("error" in result || result.off) {
          placesOff = true;
          close();
          return;
        }
        setSuggestions(result.suggestions);
        setActive(-1);
        setOpen(result.suggestions.length > 0 ? field : null);
      } catch {
        if (request === latest.current) close();
      }
    }, PLACE_SEARCH_DELAY_MS);
  };

  const type = (field: Field, text: string) => {
    // Typed by hand, so whatever Google id the place had no longer fits it.
    onChange({ ...valueRef.current, [field]: text, placeId: null });
    search(field, text);
  };

  const choose = async (suggestion: PlaceSuggestion) => {
    const token = session.current;
    session.current = null;
    close();
    if (!token) return;
    const request = latest.current;
    try {
      const result = await pickAction(suggestion, token);
      if (request !== latest.current || "error" in result || !result.pick) return;
      const { pick } = result;
      const now = valueRef.current;
      onChange(
        addressOnly
          ? { ...now, address: pick.address, placeId: null }
          : { name: pick.name ?? now.name, address: pick.address, placeId: pick.placeId },
      );
    } catch {
      // Google didn't answer. The fields keep what the host typed.
    }
  };

  const onKeyDown = (field: Field) => (event: KeyboardEvent) => {
    if (open !== field || suggestions.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const last = suggestions.length - 1;
      setActive((index) =>
        event.key === "ArrowDown" ? (index >= last ? 0 : index + 1) : index <= 0 ? last : index - 1,
      );
    } else if (event.key === "Enter" && active >= 0 && active < suggestions.length) {
      event.preventDefault();
      void choose(suggestions[active]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    }
  };

  // The fields are react-aria text fields, which don't take combobox
  // attributes, so they're set on the elements here.
  useEffect(() => {
    for (const [field, element] of [
      ["name", nameInput.current],
      ["address", addressInput.current],
    ] as const) {
      if (!element) continue;
      const expanded = open === field;
      // The Place field is a combobox. A textarea can't be one, so the
      // Address gets only the attributes a text box may have.
      if (field === "name") {
        element.setAttribute("role", "combobox");
        element.setAttribute("aria-expanded", String(expanded));
      }
      element.setAttribute("aria-autocomplete", "list");
      element.setAttribute("aria-controls", `${listId}-${field}`);
      if (expanded && active >= 0) element.setAttribute("aria-activedescendant", `${listId}-${field}-${active}`);
      else element.removeAttribute("aria-activedescendant");
    }
  });

  const list = (field: Field) =>
    open === field ? (
      <div className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-lg bg-primary shadow-lg ring-1 ring-secondary_alt">
        <ul role="listbox" id={`${listId}-${field}`} aria-label="Suggested places" className="py-1">
          {suggestions.map((suggestion, index) => (
            <li
              key={suggestion.placeId}
              id={`${listId}-${field}-${index}`}
              role="option"
              aria-selected={index === active}
              // Keeps focus in the field, so picking doesn't blur it first.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => void choose(suggestion)}
              onMouseEnter={() => setActive(index)}
              className="px-1.5 py-px"
            >
              <div
                className={cx(
                  "flex cursor-pointer items-start gap-2 rounded-md px-2 py-2",
                  index === active && "bg-primary_hover",
                )}
              >
                {suggestion.isBusiness ? (
                  <Building2 aria-hidden className="mt-0.5 size-4 shrink-0 text-fg-quaternary" />
                ) : (
                  <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-fg-quaternary" />
                )}
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-primary">{suggestion.name}</span>
                  {suggestion.detail && <span className="block truncate text-sm text-tertiary">{suggestion.detail}</span>}
                </span>
              </div>
            </li>
          ))}
        </ul>
        {/* Google's terms ask for its attribution next to its suggestions. */}
        <p className="border-t border-secondary px-3.5 py-1.5 text-right text-xs text-quaternary">Google Maps</p>
      </div>
    ) : null;

  return (
    <>
      {!addressOnly && (
        <div className={cx("relative", fieldClassName)}>
          <Input
            ref={nameInput}
            label="Place"
            value={value.name}
            onChange={(text) => type("name", text)}
            onKeyDown={onKeyDown("name")}
            onBlur={() => open === "name" && close()}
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
          onKeyDown={onKeyDown("address")}
          onBlur={() => open === "address" && close()}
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
