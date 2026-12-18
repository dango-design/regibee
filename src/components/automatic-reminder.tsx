"use client";

// What the editors for the two reminders Regibee sends by itself share: the
// switch that turns the reminder off, and who it goes to as of now, where the
// host can leave guests out (automaticGuests in src/lib/message-timeline.ts).
// The reminder to reply is edited in event-send-composer.tsx and the
// day-before one in day-before-dialog.tsx.

import { useState, type Ref } from "react";
import { Search } from "lucide-react";
import { Switch } from "react-aria-components";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { SendGuestRow } from "@/components/send-guest-picker";
import { Button } from "@/components/ui/button";
import { automaticCount, type AutomaticGuest } from "@/lib/message-timeline";
import { recipientsLine } from "@/lib/recipients";
import { cx } from "@/lib/utils/cx";

/** A list this long gets a search box. */
const SEARCH_FROM = 8;

export interface AutomaticList {
  emailed: AutomaticGuest[];
  missed: { id: string; name: string; reason: string }[];
}

/** Whether the host changed who is left out. */
export function sameSkip(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  return a.size === b.size && [...a].every((id) => b.has(id));
}

/** Turns the reminder on or off. It saves with the rest of the form. */
export function ReminderSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Switch
      isSelected={on}
      onChange={onChange}
      className="group/switch flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-secondary p-3 text-sm"
    >
      <span className="font-medium text-primary">Send this reminder</span>
      <span
        aria-hidden="true"
        className={cx(
          "flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 outline-focus-ring transition-colors duration-150 group-data-focus-visible/switch:outline-2 group-data-focus-visible/switch:outline-offset-2",
          on ? "bg-mint-700 dark:bg-mint-500" : "bg-gray-400 dark:bg-gray-600",
        )}
      >
        <span
          className={cx(
            "size-5 rounded-full bg-white shadow-sm transition-transform duration-150 motion-reduce:transition-none",
            on && "translate-x-4",
          )}
        />
      </span>
    </Switch>
  );
}

/** Who it goes to, in the form: the group, who is in it now, and a button to leave guests out. */
export function AutomaticGuestRow({
  group,
  guests,
  onOpen,
  buttonRef,
}: {
  /** "Everyone going". */
  group: string;
  guests: AutomaticList;
  onOpen: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  const getting = guests.emailed.filter((g) => !g.off);
  const off = guests.emailed.length - getting.length;
  const missed = guests.missed.length;
  return (
    <SendGuestRow
      buttonRef={buttonRef}
      onOpen={onOpen}
      title={
        <>
          {group}
          <span className="font-normal text-tertiary">{` · ${automaticCount(guests.emailed)} now`}</span>
        </>
      }
      names={getting.length > 0 ? recipientsLine(getting.map((g) => g.name), getting.length, 6) : null}
      button={guests.emailed.length + missed > 0 ? "Change guests" : null}
      notes={[
        off > 0 ? `You left out ${off === 1 ? "1 guest" : `${off} guests`}.` : "",
        missed > 0 ? `${missed === 1 ? "1 guest" : `${missed} guests`} can't get this email.` : "",
        "Regibee checks the list again on the day.",
      ].filter(Boolean)}
    />
  );
}

/** Everyone it would email now, with a box for each, then the guests it can't reach. It takes the form's place until Done. */
export function AutomaticGuestList({
  guests,
  skip,
  onChange,
  onDone,
}: {
  guests: AutomaticList;
  /** The ids left out. Some can be guests who aren't in the group now, and they stay left out. */
  skip: ReadonlySet<string>;
  onChange: (skip: Set<string>) => void;
  onDone: () => void;
}) {
  const [search, setSearch] = useState("");
  const matches = (name: string) => name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  const emailed = guests.emailed.filter((g) => matches(g.name));
  const missed = guests.missed.filter((g) => matches(g.name));
  const ticked = emailed.filter((g) => !g.off).length;

  const set = (ids: string[], on: boolean) => {
    const next = new Set(skip);
    for (const id of ids) {
      if (on) next.delete(id);
      else next.add(id);
    }
    onChange(next);
  };

  return (
    <section aria-label="Choose guests" className="flex h-full flex-col text-sm">
      <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-5 pb-3 sm:px-6">
        <h3 className="text-md font-semibold text-primary">Choose guests</h3>
        {/* Opening the list takes the button that had the focus off the screen. */}
        <Button variant="outline" onClick={onDone} autoFocus>
          Done
        </Button>
      </div>
      {guests.emailed.length + guests.missed.length >= SEARCH_FROM && (
        <label className="relative mx-4 mb-3 block shrink-0 sm:mx-6">
          <span className="sr-only">Search guests</span>
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-quaternary" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search guests"
            className="h-9 w-full rounded-lg border border-primary bg-primary pr-3 pl-8 text-sm text-primary shadow-xs outline-none placeholder:text-placeholder focus:ring-2 focus:ring-brand-solid max-sm:h-11"
          />
        </label>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-secondary pb-4">
        {emailed.length + missed.length === 0 && (
          <p className="px-4 py-4 text-tertiary sm:px-6">{search.trim() ? "No guests match." : "Nobody would get it now."}</p>
        )}
        {emailed.length > 0 && (
          <ul aria-label="Gets this email">
            <li className="border-b border-secondary px-4 py-2 sm:px-6">
              <Checkbox
                size="sm"
                label={ticked === emailed.length ? "Clear all" : "Select all"}
                isSelected={ticked === emailed.length}
                isIndeterminate={ticked > 0 && ticked < emailed.length}
                onChange={() => set(emailed.map((g) => g.id), ticked < emailed.length)}
              />
            </li>
            {emailed.map((guest) => (
              <li key={guest.id} className="border-b border-secondary px-4 py-2 sm:px-6">
                <Checkbox size="sm" label={guest.name} isSelected={!guest.off} onChange={(on) => set([guest.id], on)} />
              </li>
            ))}
          </ul>
        )}
        {missed.length > 0 && (
          <>
            <h4 className="px-4 pt-4 pb-1 font-medium text-secondary sm:px-6">Can&apos;t get this email</h4>
            <ul>
              {missed.map((guest) => (
                <li key={guest.id} className="flex items-baseline justify-between gap-3 px-4 py-1.5 text-tertiary sm:px-6">
                  <span className="min-w-0 break-words">{guest.name}</span>
                  <span className="shrink-0 text-xs">{guest.reason}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
