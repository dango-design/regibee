"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { MapPin, Building2 } from "lucide-react";
import { pickPlace, suggestPlaces } from "@/lib/actions/places";
import { newPlaceSession, placeQuery, PLACE_SEARCH_DELAY_MS, type PlacePick, type PlaceSuggestion } from "@/lib/place-search";
import { cx } from "@/lib/utils/cx";

// Once the server says it has no Google key, no field on the page asks again.
let placesOff = false;

/**
 * Google's suggestions under a text field, as someone types a place or an
 * address (src/lib/place-search.ts). The event form's fields (place-fields.tsx)
 * and a mailing address's street (address-fields.tsx) both use it.
 *
 * `fields` names the fields that share one list, with a ref to each. The form
 * calls `search` as someone types, spreads `handlers` on the field, and puts
 * `list` after it, inside a `relative` wrapper. `onPick` gets what the picked
 * suggestion fills in.
 */
export function usePlaceSuggestions<F extends string>({
  fields,
  onPick,
  suggestAction = suggestPlaces,
  pickAction = pickPlace,
}: {
  fields: Record<F, RefObject<HTMLInputElement | HTMLTextAreaElement | null>>;
  onPick: (pick: PlacePick) => void;
  /** Stories pass stand-ins for the server actions. */
  suggestAction?: typeof suggestPlaces;
  pickAction?: typeof pickPlace;
}) {
  const listId = useId();
  const [open, setOpen] = useState<F | null>(null);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [active, setActive] = useState(-1);
  const session = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Answers that arrive after a newer search, or after a pick, are dropped.
  const latest = useRef(0);
  // Signed out, the server turns this field down. Logging in later brings a new page.
  const refused = useRef(false);
  const onPickRef = useRef(onPick);
  useEffect(() => {
    onPickRef.current = onPick;
  });

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const close = () => {
    latest.current++;
    if (timer.current) clearTimeout(timer.current);
    setOpen(null);
    setSuggestions([]);
    setActive(-1);
  };

  const search = (field: F, text: string) => {
    if (timer.current) clearTimeout(timer.current);
    const query = placesOff || refused.current ? null : placeQuery(text);
    if (!query) {
      close();
      return;
    }
    const request = ++latest.current;
    timer.current = setTimeout(async () => {
      // The browser filled the field in from a saved address, so there's nothing to suggest.
      if (fields[field].current?.matches(":autofill")) {
        close();
        return;
      }
      session.current ??= newPlaceSession();
      try {
        const result = await suggestAction(query, session.current);
        if (request !== latest.current) return;
        if ("error" in result || result.off) {
          if ("error" in result) refused.current = true;
          else placesOff = true;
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

  const choose = async (suggestion: PlaceSuggestion) => {
    const token = session.current;
    session.current = null;
    close();
    if (!token) return;
    const request = latest.current;
    try {
      const result = await pickAction(suggestion, token);
      if (request !== latest.current || "error" in result || !result.pick) return;
      onPickRef.current(result.pick);
    } catch {
      // Google didn't answer. The fields keep what was typed.
    }
  };

  const handlers = (field: F) => ({
    onKeyDown: (event: KeyboardEvent) => {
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
    },
    onBlur: () => {
      if (open === field) close();
    },
  });

  // The fields are react-aria text fields, which don't take combobox
  // attributes, so they're set on the elements here.
  useEffect(() => {
    for (const field of Object.keys(fields) as F[]) {
      const element = fields[field].current;
      if (!element) continue;
      const expanded = open === field;
      // A one-line field is a combobox. A textarea can't be one, so it gets
      // only the attributes a text box may have.
      if (element instanceof HTMLInputElement) {
        element.setAttribute("role", "combobox");
        element.setAttribute("aria-expanded", String(expanded));
      }
      element.setAttribute("aria-autocomplete", "list");
      element.setAttribute("aria-controls", `${listId}-${field}`);
      if (expanded && active >= 0) element.setAttribute("aria-activedescendant", `${listId}-${field}-${active}`);
      else element.removeAttribute("aria-activedescendant");
    }
  });

  const list = (field: F): ReactNode =>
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

  return { search, handlers, list };
}
