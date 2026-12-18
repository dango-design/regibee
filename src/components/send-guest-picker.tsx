"use client";

// Who an email goes to, in the composer (src/components/event-send-composer.tsx).
// SendGuestRow is one row in the form: how many guests, their names, and a
// button that opens SendGuestPicker in the form's place. That's every guest
// with what they've been sent so far, filters like the guest list's, and a box
// for each. The rules are in src/lib/send-picks.ts, which the phone app shares.

import { useState, type Ref } from "react";
import { Search } from "lucide-react";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { CELL_DOTS, Dot } from "@/components/send-dot";
import { Button } from "@/components/ui/button";
import { TightSelect } from "@/components/ui/tight-select";
import { RSVP_LABELS, type EventGuest } from "@/lib/events";
import { sendKindLabel, type EventSendSummary, type SendKind } from "@/lib/event-sends";
import { matchesSearch } from "@/lib/guest-table";
import { ALL_TAGS, guestsWithTag, liveTagFilter, tagFilterOptions, type GuestTag, type TagFilter } from "@/lib/guest-tags";
import { familiesTogether } from "@/lib/households";
import {
  PICK_FILTERS,
  cantSend,
  otherEmails,
  pickFiltered,
  sentColumns,
  sentSoFar,
  startFilter,
  type PickFilter,
  type SentSoFar,
} from "@/lib/send-picks";
import { cx } from "@/lib/utils/cx";

/** A list this long gets a search box. */
const SEARCH_FROM = 8;

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function SentCell({ sent }: { sent: SentSoFar | null }) {
  if (!sent) return <span className="text-quaternary">Not sent</span>;
  return (
    <span className="flex flex-col">
      <span className="flex items-center gap-1.5 font-medium whitespace-nowrap text-primary">
        {sent.cell && <Dot className={CELL_DOTS[sent.cell]} />}
        {sent.at ? shortDate(sent.at) : sent.label}
        {sent.times > 1 && <span className="font-normal text-tertiary">×{sent.times}</span>}
      </span>
      {sent.at && <span className={sent.cell === "bounced" ? "text-error-primary" : "text-tertiary"}>{sent.label}</span>}
    </span>
  );
}

/** Who the email goes to, in the form, and the button that opens the list. */
export function SendGuestRow({
  title,
  names,
  notes,
  button = names ? "Change guests" : "Choose guests",
  onOpen,
  buttonRef,
}: {
  /** "To 3 guests". */
  title: React.ReactNode;
  /** "Maria, Luis and Ana", or null with nobody picked. */
  names: string | null;
  /** Why some of the guests picked won't get it. */
  notes: string[];
  /** Null with nobody to choose from. */
  button?: string | null;
  onOpen: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  return (
    <div className="rounded-xl border border-secondary p-3 text-sm">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium text-primary">{title}</p>
          {names && <p className="mt-0.5 break-words text-tertiary">{names}</p>}
        </div>
        {button && (
          <Button ref={buttonRef} type="button" variant="outline" onClick={onOpen} className="shrink-0">
            {button}
          </Button>
        )}
      </div>
      {notes.length > 0 && (
        <ul className="mt-2 flex flex-col gap-0.5 text-tertiary">
          {notes.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Every guest, with a box for each. It fills the column it's in, and Done
 * stays at the top. On a wide screen the filters stay put too, and the guests
 * scroll under them. On a smaller one the filters scroll away with the guests,
 * so a short screen still has room for them.
 */
export function SendGuestPicker({
  kind,
  guests,
  sends,
  messages = [],
  tags = [],
  chosen,
  onChange,
  onDone,
}: {
  kind: SendKind;
  /** Every guest on the event. */
  guests: EventGuest[];
  sends: EventSendSummary[];
  /** The host's messages and change notices, to count the other emails each guest got. */
  messages?: { guest_ids?: string[] | null }[];
  tags?: GuestTag[];
  chosen: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
  /** Goes back to the form. */
  onDone: () => void;
}) {
  const [filter, setFilter] = useState<PickFilter>(() => startFilter(kind, guests, chosen, sends));
  // Who "Selected" held when it was opened, so unticking someone there doesn't make their row vanish.
  const [held, setHeld] = useState<ReadonlySet<string>>(chosen);
  const [chosenTag, setTag] = useState<TagFilter>(ALL_TAGS);
  const [search, setSearch] = useState("");
  const [now] = useState(() => Date.now());

  const tag = liveTagFilter(tags, chosenTag);
  const tagged = guestsWithTag(guests, tag);
  const filtered = (id: PickFilter, picked: ReadonlySet<string>) => pickFiltered(id, kind, tagged, { picked, sends, everyone: guests });
  const columns = sentColumns(kind, guests, sends);
  const shown = familiesTogether(filtered(filter, new Set([...held, ...chosen])).filter((g) => matchesSearch(g, search)));
  const problems = new Map(shown.map((g) => [g.id, cantSend(kind, g, now, guests)]));
  const sendable = shown.filter((g) => !problems.get(g.id));
  const ticked = sendable.filter((g) => chosen.has(g.id)).length;

  const pick = (ids: string[], on: boolean) => {
    const next = new Set(chosen);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    onChange(next);
  };

  return (
    <section
      aria-label="Choose guests"
      className="flex h-full flex-col text-sm"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-5 pb-3 sm:px-6">
        <h3 className="text-md font-semibold text-primary">Choose guests</h3>
        {/* Opening the list takes the button that had the focus off the screen. */}
        <Button type="button" variant="outline" onClick={onDone} autoFocus>
          Done
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain lg:flex lg:flex-col lg:overflow-hidden">
        <div className="flex shrink-0 flex-col gap-2 px-4 pb-4 sm:px-6">
          <div role="group" aria-label="Show guests" className="flex flex-wrap gap-1.5">
            {PICK_FILTERS.map(({ id, label }) => {
              const count = filtered(id, chosen).length;
              // An answer nobody gave, and "Selected" with nobody in it, take room for nothing.
              if (count === 0 && filter !== id && (id !== "not_sent" || kind === "message") && id !== "all") return null;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={filter === id}
                  onClick={() => {
                    setFilter(id);
                    setHeld(chosen);
                  }}
                  className={cx(
                    "cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid max-sm:min-h-9",
                    filter === id
                      ? "border-brand-solid bg-brand-solid text-primary_on-brand"
                      : "border-secondary text-secondary hover:border-primary",
                  )}
                >
                  {label} ({count})
                </button>
              );
            })}
          </div>
          {(guests.length >= SEARCH_FROM || tags.length > 0) && (
            <div className="flex items-center gap-2">
              {guests.length >= SEARCH_FROM && (
                <label className="relative min-w-0 flex-1">
                  <span className="sr-only">Search guests</span>
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-quaternary"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search guests"
                    className="h-9 w-full rounded-lg border border-primary bg-primary pr-3 pl-8 text-sm text-primary shadow-xs outline-none placeholder:text-placeholder focus:ring-2 focus:ring-brand-solid max-sm:h-11"
                  />
                </label>
              )}
              {tags.length > 0 && (
                <TightSelect ariaLabel="Tag" value={tag} onChange={setTag} options={tagFilterOptions(tags, guests)} />
              )}
            </div>
          )}
        </div>

        {shown.length === 0 ? (
          <p className="border-t border-secondary px-4 py-4 text-tertiary sm:px-6">
            {search.trim() || tag !== ALL_TAGS
              ? "No guests match."
              : filter === "not_sent"
                ? "Nobody is waiting for this one."
                : "No guests here."}
          </p>
        ) : (
          <div className="border-t border-secondary lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
            <table className="w-full border-separate border-spacing-0 text-left">
              <thead>
                <tr className="text-xs text-tertiary">
                  <th scope="col" className="sticky top-0 z-10 border-b border-secondary bg-primary py-2 pr-3 pl-4 font-medium sm:pl-6">
                    <Checkbox
                      size="sm"
                      aria-label={`Select all ${sendable.length} shown`}
                      label={ticked === sendable.length && ticked > 0 ? "Clear all" : "Select all"}
                      isDisabled={sendable.length === 0}
                      isSelected={ticked > 0 && ticked === sendable.length}
                      isIndeterminate={ticked > 0 && ticked < sendable.length}
                      onChange={() => pick(sendable.map((g) => g.id), ticked < sendable.length)}
                    />
                  </th>
                  {columns.map((id) => (
                    <th
                      key={id}
                      scope="col"
                      className={cx(
                        "sticky top-0 z-10 w-24 border-b border-secondary bg-primary px-2 py-2 align-middle font-semibold",
                        id === kind && "text-brand-secondary",
                        // A phone has room for the one being sent.
                        id !== kind && "max-sm:hidden",
                      )}
                    >
                      {sendKindLabel(id)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((guest) => {
                  const problem = problems.get(guest.id) ?? null;
                  const on = chosen.has(guest.id) && !problem;
                  const others = otherEmails(guest.id, messages);
                  return (
                    <tr
                      key={guest.id}
                      // The box's own label toggles itself. The rest of the row does it here.
                      onClick={(event) => {
                        if (!problem && !(event.target as HTMLElement).closest("label")) pick([guest.id], !on);
                      }}
                      className={cx("align-top", problem ? "opacity-70" : "cursor-pointer hover:bg-primary_hover", on && "bg-brand-primary")}
                    >
                      <td className="border-b border-secondary py-2 pr-3 pl-4 sm:pl-6">
                        <Checkbox
                          size="sm"
                          aria-label={guest.name}
                          label={guest.name}
                          isSelected={on}
                          isDisabled={problem !== null}
                          onChange={(next) => pick([guest.id], next)}
                        />
                        <p className="pl-6 text-xs text-tertiary">
                          {[RSVP_LABELS[guest.rsvp_status], problem, others > 0 && `${others} other ${others === 1 ? "email" : "emails"}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        {/* The other columns, on a phone, which has no room for them. */}
                        {columns.map((id) => {
                          const had = id === kind ? null : sentSoFar(id, guest, sends, guests);
                          return (
                            had && (
                              <p key={id} className="pl-6 text-xs text-tertiary sm:hidden">
                                {sendKindLabel(id)}: {[had.at && shortDate(had.at), had.label].filter(Boolean).join(" · ")}
                              </p>
                            )
                          );
                        })}
                      </td>
                      {columns.map((id) => (
                        <td
                          key={id}
                          className={cx("border-b border-secondary px-2 py-2 text-xs", id !== kind && "max-sm:hidden")}
                        >
                          <SentCell sent={sentSoFar(id, guest, sends, guests)} />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
