"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Input } from "@/components/base/input/input";
import { GiftFaces, faceOf } from "@/components/gift-history/gift-faces";
import { MAX_GIFT_PEOPLE, matchName, nameKey, samePick, whoNames, type PickedPerson } from "@/lib/gift-history";
import { MAX_PERSON_NAME_LENGTH } from "@/lib/households";

/** How many people it suggests at once. */
const SUGGESTIONS = 6;

/**
 * Picks people for a gift: anyone in the history, anyone the viewer follows,
 * or a name that's new. Typing "Mom & Dad" adds both.
 */
export function PeoplePicker({
  value,
  onChange,
  known,
  label,
  max = MAX_GIFT_PEOPLE,
  autoFocus = false,
}: {
  value: PickedPerson[];
  onChange: (people: PickedPerson[]) => void;
  /** Everyone a name can mean (knownPeople). */
  known: (PickedPerson & { alsoNames: string[] })[];
  /** What the field asks, for screen readers: "Who it's from". */
  label: string;
  max?: number;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState("");
  const key = nameKey(text);
  const left = known.filter((person) => !value.some((picked) => samePick(picked, person)));
  const matches = left.filter((person) => !key || nameKey(person.name).includes(key) || person.alsoNames.some((name) => name.includes(key)));
  const isKnown = known.some((person) => nameKey(person.name) === key);
  const full = value.length >= max;

  const add = (people: PickedPerson[]) => {
    const next = [...value];
    for (const person of people) if (!next.some((picked) => samePick(picked, person))) next.push(person);
    onChange(next.slice(0, max));
    setText("");
  };
  const addTyped = () => add(whoNames(text).map((name) => matchName(name, known)));

  return (
    <div className="space-y-3">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((person) => (
            <li
              key={`${person.id ?? ""}${person.publicId ?? ""}${person.name}`}
              className="flex min-h-9 items-center gap-1.5 rounded-full bg-secondary pr-1 pl-1.5 text-sm font-medium text-secondary ring-1 ring-secondary ring-inset"
            >
              <GiftFaces people={[faceOf(person)]} size="sm" className="-my-px" />
              {person.name}
              <button
                type="button"
                aria-label={`Take off ${person.name}`}
                onClick={() => onChange(value.filter((picked) => !samePick(picked, person)))}
                className="flex size-7 cursor-pointer items-center justify-center rounded-full text-tertiary outline-focus-ring hover:bg-tertiary focus-visible:outline-2"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!full && (
        <>
          <Input
            aria-label={label}
            placeholder="Name"
            value={text}
            onChange={setText}
            maxLength={MAX_PERSON_NAME_LENGTH}
            autoComplete="off"
            autoFocus={autoFocus}
            enterKeyHint="done"
            onKeyDown={(event) => {
              // Enter adds the name instead of saving the gift.
              if (event.key !== "Enter") return;
              event.preventDefault();
              if (text.trim()) addTyped();
            }}
            // A name still in the field when they move on is one they meant.
            // Not when they moved to one of the names below, which adds that one.
            onBlur={(event) => {
              const to = event.relatedTarget as HTMLElement | null;
              if (text.trim() && !to?.closest("[data-people-suggestions]")) addTyped();
            }}
          />
          {(matches.length > 0 || (key && !isKnown)) && (
            <ul data-people-suggestions="" aria-label="People to pick" className="flex flex-wrap gap-1.5">
              {matches.slice(0, SUGGESTIONS).map((person) => {
                const { alsoNames: _alsoNames, ...picked } = person;
                return (
                  <li key={`${person.id ?? ""}${person.publicId ?? ""}${person.name}`}>
                    <button
                      type="button"
                      onClick={() => add([picked])}
                      className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-primary pr-3 pl-1.5 text-sm font-medium text-secondary outline-focus-ring ring-1 ring-primary ring-inset hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      <GiftFaces people={[faceOf(person)]} size="sm" className="-my-px" />
                      {person.name}
                    </button>
                  </li>
                );
              })}
              {key && !isKnown && (
                <li>
                  <button
                    type="button"
                    onClick={addTyped}
                    className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-primary px-3 text-sm font-medium text-brand-tertiary outline-focus-ring ring-1 ring-primary ring-inset hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2"
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    Add {whoNames(text).join(" & ") || text.trim()}
                  </button>
                </li>
              )}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
