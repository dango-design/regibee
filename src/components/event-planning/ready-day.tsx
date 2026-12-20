"use client";

// The day on the ready-made plan's setup screen: each part as a block down a
// line. A longer part is taller, but not to scale, so a four-hour one doesn't
// leave a screen of nothing. A tap on a block opens it where it is, to change
// how long it takes, move it or take it off. The strip is the same day in one
// row, for the bar at the bottom and the whole-plan view.

import { useState } from "react";
import { ArrowDown, ArrowUp, Minus, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { USUAL_START, addMinutes, formatClock } from "@/lib/event-planning";
import { canMovePart, dayParts, isSpare, withLength, withMove, withPartAfter, withRow, type DayPart, type ReadyActivity, type ReadyChoices, type ReadyPlan, type ReadyPlanKind } from "@/lib/ready-plan";
import { cx } from "@/lib/utils/cx";
import { PlanPicture } from "./pictures";
import { ActivityCard, ActivityDialog, Fold, HowItGoes, useLast } from "./ready-parts";
import { ACTIVITY_GRID } from "./ready-steps";
import { chipClass } from "./shared";

const ACTIVITY = "time.activity.";

/** How tall a part is, in pixels: 30 minutes is about 80, and four hours about 225. */
export const partHeight = (minutes: number) => Math.max(54, Math.round(14.5 * Math.sqrt(minutes)));

type Tone = "people" | "food" | "game" | "easy" | "cake" | "gifts" | "spare";
const TONES: Record<Tone, { bar: string; block: string }> = {
  people: { bar: "bg-[#cdbfae]", block: "bg-[#f8f4ef] dark:bg-[#cdbfae]/12" },
  food: { bar: "bg-[#f2a66f]", block: "bg-[#fff1e5] dark:bg-[#f2a66f]/15" },
  game: { bar: "bg-[#5bbfa6]", block: "bg-[#e7f7f2] dark:bg-[#5bbfa6]/15" },
  easy: { bar: "bg-[#a58bd6]", block: "bg-[#f4effc] dark:bg-[#a58bd6]/18" },
  cake: { bar: "bg-[#e6c33f]", block: "bg-[#fdf7da] dark:bg-[#e6c33f]/14" },
  gifts: { bar: "bg-[#ea8f98]", block: "bg-[#fdeeef] dark:bg-[#ea8f98]/15" },
  spare: { bar: "bg-[#d8cfc6]", block: "bg-[#fdfaf6] dark:bg-[#d8cfc6]/8" },
};

function looksOf(part: DayPart, kind: ReadyPlanKind, choices: ReadyChoices): { tone: Tone; picture: string | null; activity: ReadyActivity | null } {
  const activity = part.key.startsWith(ACTIVITY) ? (kind.activities.find((a) => a.id === part.key.slice(ACTIVITY.length)) ?? null) : null;
  if (activity) return { tone: activity.kind === "game" ? "game" : "easy", picture: activity.picture, activity };
  const picked = (step: "food" | "gifts") => {
    for (const field of kind.fields(choices)) if (field.step === step && field.look === "pictures") return field.options.find((option) => option.value === field.value)?.picture ?? null;
    return null;
  };
  if (part.key === "time.food") return { tone: "food", picture: picked("food") ?? "food-meal", activity: null };
  if (part.key === "time.cake") return { tone: "cake", picture: "food-dessert", activity: null };
  if (part.key === "time.gifts") return { tone: "gifts", picture: picked("gifts"), activity: null };
  return { tone: isSpare(part.key) ? "spare" : "people", picture: null, activity: null };
}

const inWords = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} hr${minutes % 60 ? ` ${minutes % 60} min` : ""}`);
/** "2:20", since the whole party is in one half of the day or close to it. */
const at = (startTime: string | null, minutes: number) => formatClock(addMinutes(startTime ?? USUAL_START, minutes));
const short = (time: string) => time.slice(0, -3);

/** The day in one row. Wider is longer, by the same scale. */
export function DayStrip({ kind, choices, plan, className }: { kind: ReadyPlanKind; choices: ReadyChoices; plan: Pick<ReadyPlan, "schedule">; className?: string }) {
  return (
    <span aria-hidden="true" className={cx("flex h-3.5 gap-0.5", className)}>
      {dayParts(plan).map((part) => (
        <span key={part.key} className={cx("min-w-0 basis-0 rounded-sm", TONES[looksOf(part, kind, choices).tone].bar)} style={{ flexGrow: Math.sqrt(Math.max(part.minutes, 1)) }} />
      ))}
    </span>
  );
}

export function DayTimeline({
  kind,
  choices,
  setChoices,
  plan,
  startTime,
  openStep,
}: {
  kind: ReadyPlanKind;
  choices: ReadyChoices;
  setChoices: (change: (now: ReadyChoices) => ReadyChoices) => void;
  plan: ReadyPlan & { over: number };
  startTime: string | null;
  /** Opens the food, or the gifts and games. */
  openStep: (step: "food" | "gifts") => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [addAfter, setAddAfter] = useState<string | null>(null);
  const [how, setHow] = useState<ReadyActivity | null>(null);
  const parts = dayParts(plan);
  const after = useLast(addAfter);
  const before = plan.schedule.filter((row) => row.fromStart < 0);
  const end = parts.reduce((sum, part) => sum + part.minutes, 0);
  const activities = kind.activitiesFor(choices);
  const allParty = activities.filter((a) => a.minutes === 0 && !a.withGifts && choices.activities.includes(a.id));
  const toAdd = activities.filter((a) => a.minutes > 0 && !choices.activities.includes(a.id));
  const people = kind.players(choices);
  const toggle = (activity: ReadyActivity) =>
    setChoices((now) => ({ ...now, activities: now.activities.includes(activity.id) ? now.activities.filter((id) => id !== activity.id) : [...now.activities, activity.id] }));
  const addHere = (activity: ReadyActivity) => {
    const key = `${ACTIVITY}${activity.id}`;
    setChoices((now) => withPartAfter({ ...now, activities: [...now.activities, activity.id] }, parts, key, addAfter!));
    setAddAfter(null);
    setOpen(key);
  };

  return (
    <div className="flex flex-col gap-2">
      {before.length > 0 && (
        <Fold title="Getting ready" sub={`From ${at(startTime, before[0].fromStart)}`}>
          <ul className="flex flex-col gap-1 text-sm">
            {before.map((row) => (
              <li key={row.key} className="flex gap-3">
                <span className="w-18 shrink-0 text-tertiary tabular-nums">{at(startTime, row.fromStart)}</span>
                <span className="text-secondary">{row.label}</span>
              </li>
            ))}
          </ul>
        </Fold>
      )}

      {plan.over > 0 && (
        <p role="status" className="rounded-xl bg-sunshine-50 px-4 py-3 text-sm font-medium text-gray-900 dark:bg-sunshine-400/10 dark:text-sunshine-200">
          This runs {inWords(plan.over)} over. Shorten something, or take one off.
        </p>
      )}

      <div className="flex items-stretch gap-3">
        <ol aria-label="The day" className="min-w-0 flex-1">
          {parts.map((part, i) => {
            const { tone, picture, activity } = looksOf(part, kind, choices);
            const isOpen = open === part.key;
            const time = at(startTime, part.start);
            return (
              <li key={part.key} className="relative grid grid-cols-[2.75rem_0.5rem_minmax(0,1fr)] gap-2 pb-1.5 sm:grid-cols-[3.25rem_0.5rem_minmax(0,1fr)] sm:gap-3" style={{ minHeight: partHeight(part.minutes) }}>
                <span className="pt-3 text-right text-sm text-tertiary tabular-nums">{short(time)}</span>
                <span aria-hidden="true" className={cx("rounded-full", TONES[tone].bar)} />
                <div className={cx("rounded-xl border-2", TONES[tone].block, isOpen ? "border-brand" : "border-transparent")}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? null : part.key)}
                    className={cx("flex w-full cursor-pointer items-start gap-3 rounded-xl px-2 py-1.5 text-left outline-focus-ring focus-visible:outline-2 focus-visible:outline-offset-2", !isOpen && "h-full")}
                  >
                    {picture && <PlanPicture name={picture} className="w-14 shrink-0 rounded-md max-sm:w-12" />}
                    <span className="min-w-0 flex-1 pt-1 pl-1 leading-snug font-semibold text-primary">{part.label}</span>
                    <span className="shrink-0 pt-1 pr-1 text-sm text-secondary">{inWords(part.minutes)}</span>
                  </button>
                  {isOpen && (
                    <OpenPart
                      part={part}
                      startTime={startTime}
                      activity={activity}
                      people={people}
                      onLength={(minutes) => setChoices((now) => withLength(now, part.key, minutes))}
                      onMove={(by) => setChoices((now) => withMove(now, parts, part.key, by))}
                      first={parts.findIndex((p) => canMovePart(p.key)) === i}
                      last={parts.findLastIndex((p) => canMovePart(p.key)) === i}
                      change={part.key === "time.food" ? { label: "Change the food", go: () => openStep("food") } : part.key === "time.gifts" ? { label: "Open them later, or skip them", go: () => openStep("gifts") } : null}
                      onRemove={
                        activity
                          ? () => toggle(activity)
                          : part.key === "time.cake"
                            ? () => setChoices((now) => withRow(now, part.key, false))
                            : null
                      }
                    />
                  )}
                </div>
                {toAdd.length > 0 && i > 0 && i < parts.length - 1 && !isSpare(part.key) && (
                  <button
                    type="button"
                    aria-label={`Add something after ${part.label}`}
                    onClick={() => setAddAfter(part.key)}
                    className="group absolute -bottom-5 left-8.5 z-10 flex size-11 cursor-pointer items-center justify-center sm:left-11"
                  >
                    <span aria-hidden="true" className="flex size-6 items-center justify-center rounded-full bg-brand-solid text-primary_on-brand ring-3 ring-bg-primary group-hover:scale-110">
                      <Plus className="size-3.5" strokeWidth={3} />
                    </span>
                  </button>
                )}
              </li>
            );
          })}
          <li className="grid grid-cols-[2.75rem_0.5rem_minmax(0,1fr)] gap-2 sm:grid-cols-[3.25rem_0.5rem_minmax(0,1fr)] sm:gap-3">
            <span className="pt-1.5 text-right text-sm text-tertiary tabular-nums">{short(at(startTime, end))}</span>
            <span aria-hidden="true" className="mt-1 h-3 rounded-full bg-[#cdbfae]" />
            <span className="pt-1.5 text-sm text-tertiary">{plan.schedule.find((row) => row.key === "time.cleanup")?.label ?? "Clean up"}</span>
          </li>
        </ol>
        {allParty.length > 0 && (
          <div role="group" aria-label="All party" className="mb-8 flex w-14 shrink-0 flex-col gap-3 rounded-xl bg-[#f4effc] px-1.5 py-3 text-center text-xs sm:w-26 sm:px-2 dark:bg-[#a58bd6]/18">
            <span className="font-semibold text-primary">All party</span>
            {allParty.map((activity) => (
              <button key={activity.id} type="button" aria-label={`How ${activity.name} works`} onClick={() => setHow(activity)} className="cursor-pointer rounded-lg text-secondary outline-focus-ring hover:underline focus-visible:outline-2">
                <PlanPicture name={activity.picture} className="rounded-lg max-sm:aspect-square" />
                <span className="mt-1 block max-sm:sr-only">{activity.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <ActivityDialog activity={how} people={people} added={how !== null && choices.activities.includes(how.id)} onToggle={() => how && (addAfter ? addHere(how) : toggle(how))} onClose={() => setHow(null)} />
      <Dialog open={addAfter !== null} onOpenChange={(now) => !now && setAddAfter(null)}>
        <DialogContent size="wide" className="sm:max-h-[calc(100dvh-4rem)] sm:overflow-y-auto">
          <DialogHeader className="pr-8 text-left">
            <DialogTitle>Add something after {parts.find((part) => part.key === after)?.label.toLowerCase()}</DialogTitle>
          </DialogHeader>
          <div className={cx(ACTIVITY_GRID, "xl:grid-cols-3")}>
            {toAdd.map((activity) => (
              <ActivityCard key={activity.id} activity={activity} added={false} onToggle={() => addHere(activity)} onOpen={() => setHow(activity)} />
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function OpenPart({
  part,
  startTime,
  activity,
  people,
  onLength,
  onMove,
  first,
  last,
  change,
  onRemove,
}: {
  part: DayPart;
  startTime: string | null;
  activity: ReadyActivity | null;
  people: number;
  onLength: (minutes: number) => void;
  onMove: (by: -1 | 1) => void;
  first: boolean;
  last: boolean;
  change: { label: string; go: () => void } | null;
  onRemove: (() => void) | null;
}) {
  if (isSpare(part.key)) return <p className="px-3 pb-3 text-sm text-secondary">Any time left over goes here.</p>;
  const round = "flex size-11 cursor-pointer items-center justify-center rounded-full outline-focus-ring hover:bg-secondary focus-visible:outline-2 disabled:cursor-default disabled:text-disabled";
  const chip = cx(chipClass(false), "inline-flex items-center gap-1.5 bg-primary disabled:cursor-default disabled:opacity-50");
  return (
    <div className="flex flex-col gap-4 px-3 pt-1 pb-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-full border border-primary bg-primary">
          <button type="button" aria-label="5 minutes less" disabled={part.minutes <= 5} onClick={() => onLength(part.minutes - 5)} className={round}>
            <Minus aria-hidden="true" className="size-4" />
          </button>
          <output aria-label="How long" className="min-w-16 text-center text-sm font-semibold text-primary tabular-nums">
            {inWords(part.minutes)}
          </output>
          <button type="button" aria-label="5 minutes more" onClick={() => onLength(part.minutes + 5)} className={round}>
            <Plus aria-hidden="true" className="size-4" />
          </button>
        </span>
        {canMovePart(part.key) && (
          <>
            <button type="button" disabled={first} onClick={() => onMove(-1)} className={chip}>
              <ArrowUp aria-hidden="true" className="size-4" />
              Earlier
            </button>
            <button type="button" disabled={last} onClick={() => onMove(1)} className={chip}>
              <ArrowDown aria-hidden="true" className="size-4" />
              Later
            </button>
          </>
        )}
        {onRemove && (
          <button type="button" onClick={onRemove} className={chip}>
            <X aria-hidden="true" className="size-4" />
            Take it off
          </button>
        )}
        <span className="text-sm text-tertiary tabular-nums">
          {short(at(startTime, part.start))} to {at(startTime, part.start + part.minutes)}
        </span>
      </div>
      {change && (
        <Button variant="outline" className="self-start" onClick={change.go}>
          {change.label}
        </Button>
      )}
      {activity && (
        <>
          <p className="text-secondary">{activity.about}</p>
          <HowItGoes activity={activity} people={people} />
        </>
      )}
    </div>
  );
}
