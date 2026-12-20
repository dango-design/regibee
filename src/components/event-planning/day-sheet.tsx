"use client";

// The day-of sheet on the Planning tab: one page for whoever helps on the day,
// to print or to send as plain text. What goes on it is in
// src/lib/event-planning-sheet.ts. Guests never see the plan, so there's no
// link to it: a host hands it out.

import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Printer, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ReadOnly } from "@/components/read-only";
import { useCopiedNotice } from "@/components/share-item-button";
import { LIST_DOT, daySheet, daySheetText, type DaySheet } from "@/lib/event-planning-sheet";
import { USUAL_START, formatClock } from "@/lib/event-planning";
import { mapTimes } from "@/lib/event-planning-map";
import { cx } from "@/lib/utils/cx";
import { chip } from "./controls";
import { MAP_IN_PRINT, VenueBoard } from "./map-board";
import { EmptyList } from "./rows";
import { SectionTop, TEXT_BUTTON, usePlan } from "./shared";

/**
 * Prints the sheet and nothing else on the page, in black on white. What holds
 * the sheet loses its own size and spacing, or it would push out a second page.
 * It's on the page only while the sheet is, so other pages print as they did.
 */
const PRINT_ONLY_THE_SHEET = `
@media print {
  @page { margin: 12mm; }
  html, body { background: #fff !important; }
  body *:not([data-day-sheet], [data-day-sheet] *, :has([data-day-sheet])) { display: none !important; }
  :has([data-day-sheet]) {
    display: block !important; position: static !important; overflow: visible !important; transform: none !important;
    width: auto !important; max-width: none !important; height: auto !important; min-height: 0 !important;
    margin: 0 !important; padding: 0 !important; border: 0 !important; box-shadow: none !important;
  }
  [data-day-sheet], [data-day-sheet] * { color: #000 !important; background: none !important; border-color: #bbb !important; }
  ${MAP_IN_PRINT}
}`;

export function PlanDaySheet() {
  const { plan, update, hosts, nameOf, eventDate, startTime, endTime, eventPlace, eventName, eventWhen, signupRows, canEdit, canShare, go, setFilter } = usePlan();
  const sheet = useMemo(
    () => daySheet({ plan, title: eventName, when: eventWhen, eventDate, endTime, eventPlace, signupRows, nameOf }),
    [plan, eventName, eventWhen, eventDate, endTime, eventPlace, signupRows, nameOf],
  );
  const empty = sheet.times.length === 0 && sheet.people.length === 0 && sheet.maps.length === 0;

  return (
    <section aria-label="Day-of sheet" className="flex max-w-3xl flex-col gap-5">
      <style>{PRINT_ONLY_THE_SHEET}</style>
      <SectionTop
        title="Day-of sheet"
        sub={!startTime && plan.schedule.some((r) => r.fromStart !== null) ? `The event has no start time yet, so this starts at ${formatClock(USUAL_START)}.` : undefined}
      >
        {!empty && (
          <ReadOnly on={!canShare} className="flex flex-wrap gap-2">
            <SendSheet sheet={sheet} />
            <Button onClick={() => window.print()}>
              <span className="inline-flex items-center gap-1.5">
                <Printer aria-hidden="true" className="size-4" />
                Print
              </span>
            </Button>
          </ReadOnly>
        )}
      </SectionTop>

      {canEdit && !empty && plan.notes.length > 0 && (
        <div role="group" aria-label="Notes on the sheet" className="flex flex-wrap items-center gap-2">
          <span aria-hidden="true" className="text-sm text-tertiary max-sm:w-full">
            Notes on the sheet
          </span>
          {plan.notes.map((note) => (
            <button
              key={note.id}
              type="button"
              aria-pressed={note.onSheet}
              onClick={() => update((p) => ({ ...p, notes: p.notes.map((n) => (n.id === note.id ? { ...n, onSheet: !note.onSheet } : n)) }))}
              className={chip(note.onSheet)}
            >
              {note.onSheet && <Check aria-hidden="true" className="size-4 shrink-0" />}
              <span className="truncate">{note.title}</span>
            </button>
          ))}
        </div>
      )}
      {sheet.leftOut > 0 && !empty && (
        <p className="text-sm text-tertiary">
          {sheet.leftOut === 1 ? "1 supply has no one yet, so it isn't here." : `${sheet.leftOut} supplies have no one yet, so they aren't here.`}{" "}
          <button
            type="button"
            onClick={() => {
              // A host planning alone has no filter to turn off again.
              if (hosts.length > 1) setFilter("open");
              go("supplies");
            }}
            className={TEXT_BUTTON}
          >
            See supplies
          </button>
        </p>
      )}

      {empty ? <EmptyList text="Nothing on the schedule yet." /> : <Sheet sheet={sheet} />}
    </section>
  );
}

/** Opens the phone's share menu, or copies the text on a computer, as sharing an item does. */
function SendSheet({ sheet }: { sheet: DaySheet }) {
  const [copied, showCopied] = useCopiedNotice();
  // The server can't tell, so the button starts as a computer's.
  const [shares, setShares] = useState(false);
  useEffect(() => setShares(window.matchMedia("(pointer: coarse)").matches && typeof navigator.share === "function"), []);

  const send = async () => {
    const text = daySheetText(sheet);
    if (shares) {
      try {
        await navigator.share({ title: sheet.title, text });
        return;
      } catch (err) {
        // Closing the menu throws AbortError. Anything else falls back to copying.
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      showCopied();
    } catch {
      toast.error("Couldn't copy the sheet.");
    }
  };
  const Icon = copied ? Check : shares ? Share2 : Copy;
  return (
    <>
      <Button variant="outline" onClick={send}>
        <span className="inline-flex items-center gap-1.5">
          <Icon aria-hidden="true" className="size-4" />
          {copied ? "Copied" : shares ? "Share" : "Copy as text"}
        </span>
      </Button>
      {/* Outside the button: a status inside one takes its name away. */}
      <span role="status" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
    </>
  );
}

const HEADING = "mb-[0.4em] text-[1.1em] font-semibold text-primary";

/** The page itself. Its sizes are in em, so a full one prints smaller all over and still fits. */
function Sheet({ sheet }: { sheet: DaySheet }) {
  return (
    <article
      data-day-sheet
      aria-label={`Day-of sheet for ${sheet.title}`}
      className={cx(
        "flex flex-col gap-[1.4em] rounded-xl border border-secondary bg-primary p-5 text-md text-primary sm:p-8 sm:text-sm",
        "print:rounded-none print:border-0 print:p-0",
        isFull(sheet) ? "print:text-[8.5pt]" : "print:text-[10.5pt]",
        // After the sizes, which each set a line height of their own.
        "leading-normal sm:leading-normal print:leading-[1.35]",
      )}
    >
      <header>
        <h3 className="font-display text-[1.7em] leading-tight font-semibold text-balance">{sheet.title}</h3>
        {sheet.when && <p className="mt-[0.3em]">{sheet.when}</p>}
        {sheet.place && (
          <p>
            <span className="font-semibold">{sheet.place.name}</span>
            {sheet.place.address.length > 0 && <span className="text-secondary"> · {sheet.place.address.join(", ")}</span>}
          </p>
        )}
      </header>

      {sheet.times.length > 0 && (
        <section aria-label="Schedule">
          <h4 className={HEADING}>Schedule</h4>
          <ul className="divide-y divide-secondary border-y border-secondary">
            {sheet.times.map((row) => (
              <li key={row.id} className="flex break-inside-avoid items-baseline gap-[1em] py-[0.3em]">
                <span className="w-[4.8em] shrink-0 text-right font-semibold tabular-nums">{row.time}</span>
                {/* On a phone, who runs it goes under what it is. */}
                <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-[1em]">
                  <span className="min-w-0 wrap-anywhere max-sm:w-full">
                    {row.label}
                    {row.until && <span className="text-secondary">, {row.until}</span>}
                    {row.plays.length > 0 && <span className="text-secondary">: {row.plays.join(", ")}</span>}
                    {row.where && <span className="text-secondary"> · {row.where}</span>}
                  </span>
                  {row.who && <span className="min-w-0 wrap-anywhere text-secondary">{row.who}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {sheet.people.length > 0 && (
        <section aria-label="Who does what">
          <h4 className={HEADING}>Who does what</h4>
          <ul className="gap-[2em] sm:columns-2">
            {sheet.people.map((person) => (
              <li key={person.name} className="mb-[0.7em] break-inside-avoid wrap-anywhere">
                <p className="font-semibold">{person.name}</p>
                {person.brings.length > 0 && <p className="text-secondary">Brings: {person.brings.join(LIST_DOT)}</p>}
                {person.does.length > 0 && <p className="text-secondary">To do: {person.does.join(LIST_DOT)}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {sheet.notes.length > 0 && (
        <section aria-label="Notes" className="gap-[2em] sm:columns-2">
          {sheet.notes.map((note) => (
            <div key={note.id} className="mb-[0.7em] break-inside-avoid wrap-anywhere">
              <h4 className="font-semibold">{note.title}</h4>
              {note.body && <p className="whitespace-pre-line text-secondary">{note.body}</p>}
            </div>
          ))}
        </section>
      )}

      {sheet.maps.length > 0 && <SheetMaps maps={sheet.maps} />}
    </article>
  );
}

/** A map for each time something moves, with what to move. They start a page of their own, so the rest still fits on one. */
function SheetMaps({ maps }: { maps: DaySheet["maps"] }) {
  const { plan } = usePlan();
  const times = mapTimes(plan);
  return (
    <section aria-label="What goes where" className="print:break-before-page">
      <h4 className={HEADING}>What goes where</h4>
      <ul className="grid gap-[1.6em] sm:grid-cols-2 print:grid-cols-2">
        {maps.map((map) => (
          <li key={map.index} className="flex break-inside-avoid flex-col gap-[0.5em]">
            {map.index >= 0 && <p className="font-semibold">{map.heading}</p>}
            {/* The list under it says the same in words. */}
            <div aria-hidden="true">
              <VenueBoard plan={plan} times={times} index={map.index} className="text-[0.7em]" />
            </div>
            <ul className="text-secondary">
              {map.moves.map((move) => (
                <li key={move.key} className="wrap-anywhere">
                  <span className="font-medium text-primary">{move.what}:</span> {move.how}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** About how many lines the sheet takes at its usual print size, two columns under the schedule. */
function isFull({ times, people, notes }: DaySheet): boolean {
  const COLUMN = 56;
  const wraps = (text: string) => text.split("\n").reduce((sum, line) => sum + Math.ceil(line.length / COLUMN), 0);
  const under =
    people.reduce((sum, p) => sum + 1.5 + wraps(p.brings.join(LIST_DOT)) + wraps(p.does.join(LIST_DOT)), 0) +
    notes.reduce((sum, n) => sum + 1.5 + wraps(n.body), 0);
  return times.length * 1.4 + under / 2 > 38;
}
