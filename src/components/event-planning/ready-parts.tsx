"use client";

// Pieces of the ready-made plan's setup screen (ready-plan.tsx): the pictures
// people pick from, the faces and the clock on the first step, the activity
// cards, and the lists of what's on the plan.

import { useState, type ReactNode } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatClock } from "@/lib/event-planning";
import type { ReadyActivity } from "@/lib/ready-plan";
import { cx } from "@/lib/utils/cx";
import { PlanPicture } from "./pictures";

const FOCUS = "outline-focus-ring focus-visible:outline-2 focus-visible:outline-offset-2";
export const tileClass = (on: boolean) =>
  cx(
    "relative flex cursor-pointer flex-col overflow-hidden rounded-2xl border bg-primary text-left transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none",
    FOCUS,
    on ? "border-brand ring-2 ring-brand" : "border-primary hover:border-brand hover:shadow-md",
  );

/** A picture with its name under it, to pick. */
export function PictureTile({ picture, label, sub, flag, on, onClick, wide = false }: { picture: ReactNode; label: string; sub?: string; flag?: string; on: boolean; onClick: () => void; wide?: boolean }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cx(tileClass(on), wide && "max-sm:flex-row max-sm:items-center")}>
      <span className={cx("relative block w-full", wide && "max-sm:w-32 max-sm:shrink-0")}>
        {picture}
        {flag && <span className="absolute top-2 left-2 rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-gray-900">{flag}</span>}
        {on && (
          <span aria-hidden="true" className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-full bg-brand-solid text-primary_on-brand">
            <Check className="size-4" strokeWidth={3} />
          </span>
        )}
      </span>
      <span className="px-3 pt-2 pb-2.5">
        <span className="block leading-snug font-semibold text-primary">{label}</span>
        {sub && <span className="block text-sm text-tertiary">{sub}</span>}
      </span>
    </button>
  );
}

/** A picture beside its name, where more than one can be picked. */
export function PictureCheck({ picture, label, on, onClick }: { picture: string; label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} onClick={onClick} className={cx(tileClass(on), "w-full flex-row items-center sm:w-76")}>
      <PlanPicture name={picture} className="w-28 shrink-0" />
      <span className="min-w-0 flex-1 px-4 leading-snug font-semibold text-primary">{label}</span>
      <Tick on={on} className="mr-4" />
    </button>
  );
}

function Tick({ on, className }: { on: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={cx("flex size-5 shrink-0 items-center justify-center rounded-md border", on ? "border-brand bg-brand-solid text-primary_on-brand" : "border-primary bg-primary", className)}>
      {on && <Check className="size-3.5" strokeWidth={3.5} />}
    </span>
  );
}

// ── The first step ───────────────────────────────────────────

const SKIN = ["#f2cfae", "#b98560", "#dcae83", "#8a5a3c", "#f6dcc4"];
const HAIR = ["#3b2f2a", "#8a6244", "#2f2320", "#c8743c", "#3a261b", "#d9b48a", "#6b4a32"];
const PARTING = [50, 38, 62];
const MOST_FACES = 48;

/** A small face for each person, up to a point. */
export function Crowd({ count }: { count: number }) {
  return (
    <span aria-hidden="true" className="flex flex-wrap items-center gap-1 max-sm:justify-center">
      {Array.from({ length: Math.min(count, MOST_FACES) }, (_, i) => (
        <span
          key={i}
          className="size-6 rounded-full shadow-xs"
          style={{
            background: `radial-gradient(circle at 34% 58%, #3b2f2a 6.5%, transparent 9%), radial-gradient(circle at 66% 58%, #3b2f2a 6.5%, transparent 9%), radial-gradient(circle at ${PARTING[i % 3]}% 86%, ${SKIN[(i * 3) % 5]} 60%, ${HAIR[(i * 5) % 7]} 63%)`,
          }}
        />
      ))}
      {count > MOST_FACES && <span className="pl-1 text-sm text-tertiary">and {count - MOST_FACES} more</span>}
    </span>
  );
}

/** A clock with the party's hours filled in, from `from` (HH:MM). */
export function PartyClock({ from, hours, on }: { from: string; hours: number; on: boolean }) {
  const [h, m] = from.split(":").map(Number);
  const start = (h % 12) + m / 60;
  const point = (hour: number) => {
    const angle = (hour / 12) * 2 * Math.PI;
    return `${(32 + 25 * Math.sin(angle)).toFixed(2)} ${(32 - 25 * Math.cos(angle)).toFixed(2)}`;
  };
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className="size-16 sm:size-18">
      <circle cx="32" cy="32" r="30" className="fill-[#fdf8ee] stroke-[#eadfce]" strokeWidth="2" />
      {hours < 12 ? (
        <path d={`M32 32L${point(start)}A25 25 0 ${hours > 6 ? 1 : 0} 1 ${point(start + hours)}Z`} className={on ? "fill-[#ff9f8a]" : "fill-[#f6cf6b]"} />
      ) : (
        <circle cx="32" cy="32" r="25" className={on ? "fill-[#ff9f8a]" : "fill-[#f6cf6b]"} />
      )}
      <path d="M32 5v5M32 54v5M5 32h5M54 32h5" className="stroke-[#b9ab99]" strokeWidth="2" strokeLinecap="round" />
      <circle cx="32" cy="32" r="3" className="fill-[#3b2f2a]" />
    </svg>
  );
}

/** "2 – 5 PM", for a party that starts then and runs this long. */
export function partyTimes(from: string, hours: number): string {
  const short = (minutes: number) => formatClock(`${Math.floor(minutes / 60) % 24}:${String(minutes % 60).padStart(2, "0")}`).replace(":00", "");
  const [h, m] = from.split(":").map(Number);
  const start = short(h * 60 + m);
  const end = short(h * 60 + m + Math.round(hours * 60));
  return start.slice(-2) === end.slice(-2) ? `${start.slice(0, -3)} – ${end}` : `${start} – ${end}`;
}

// ── Activities ───────────────────────────────────────────────

export const activityLength = (activity: ReadyActivity) => (activity.minutes > 0 ? `${activity.minutes} min` : "all party");
const activityMeta = (activity: ReadyActivity) => `${activity.minutes > 0 ? `${activity.minutes} min` : "All party"} · ${activity.kind === "game" ? "Game" : "Easygoing"}`;

/** One activity: what it looks like and what it is. A tap on it says how it goes. */
export function ActivityCard({ activity, added, onToggle, onOpen }: { activity: ReadyActivity; added: boolean; onToggle: () => void; onOpen: () => void }) {
  return (
    <div className={cx("relative flex flex-col overflow-hidden rounded-2xl border bg-primary", added ? "border-brand ring-1 ring-brand" : "border-primary")}>
      <button type="button" aria-label={`How ${activity.name} works`} onClick={onOpen} className={cx("group flex flex-1 cursor-pointer text-left sm:flex-col", FOCUS)}>
        <PlanPicture name={activity.picture} className="max-sm:aspect-auto max-sm:w-26 max-sm:shrink-0" />
        <span className="px-3 pt-2.5 pb-3 text-sm max-sm:min-w-0 max-sm:flex-1 max-sm:pr-14">
          <span className="block text-md leading-snug font-semibold text-primary group-hover:underline">{activity.name}</span>
          <span className="block text-tertiary">{activityMeta(activity)}</span>
          <span className="mt-1 block text-secondary">{activity.about}</span>
        </span>
      </button>
      <button
        type="button"
        aria-pressed={added}
        aria-label={added ? `Take off ${activity.name}` : `Add ${activity.name}`}
        onClick={onToggle}
        className={cx("absolute top-2 right-2 flex size-11 cursor-pointer items-center justify-center rounded-full shadow-md", FOCUS, added ? "bg-brand-solid text-primary_on-brand" : "border border-secondary bg-primary text-primary hover:bg-secondary")}
      >
        {added ? <Check aria-hidden="true" className="size-5" strokeWidth={3} /> : <Plus aria-hidden="true" className="size-5" strokeWidth={2.5} />}
      </button>
    </div>
  );
}

/** How an activity goes, and what it takes for this many people. */
export function HowItGoes({ activity, people }: { activity: ReadyActivity; people: number }) {
  const needs = activity.needs(people);
  return (
    <div className="flex flex-col gap-4">
      <ol className="flex flex-col gap-2.5">
        {activity.how.map((step, i) => (
          <li key={step} className="flex gap-3 text-secondary">
            <span aria-hidden="true" className="flex size-6 shrink-0 items-center justify-center rounded-full bg-tertiary text-sm font-semibold text-primary">
              {i + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      {needs.length > 0 && (
        <div className="text-sm">
          <p className="font-semibold text-primary">You&apos;ll need</p>
          <ul className="text-secondary">
            {needs.map((need) => (
              <li key={need.label}>
                {need.label}
                {need.quantity !== null && need.quantity > 1 && <span className="text-tertiary"> × {need.quantity}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** The last value that wasn't null, so a dialog keeps its words while it closes. */
export function useLast<T>(value: T | null): T | null {
  const [last, setLast] = useState(value);
  if (value !== null && value !== last) setLast(value);
  return value ?? last;
}

export function ActivityDialog({ activity: picked, people, added, onToggle, onClose }: { activity: ReadyActivity | null; people: number; added: boolean; onToggle: () => void; onClose: () => void }) {
  const activity = useLast(picked);
  return (
    <Dialog open={picked !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-h-[calc(100dvh-4rem)] sm:overflow-y-auto">
        {activity && (
          <>
            <DialogHeader className="pr-8 text-left">
              <DialogTitle>{activity.name}</DialogTitle>
              <p className="text-sm text-tertiary">
                {activityMeta(activity)}
                {activity.prize && " · Has a winner"}
              </p>
            </DialogHeader>
            <PlanPicture name={activity.picture} className="rounded-xl" />
            <p className="text-secondary">{activity.about}</p>
            <HowItGoes activity={activity} people={people} />
            <Button
              variant={added ? "outline" : "default"}
              onClick={() => {
                onToggle();
                onClose();
              }}
            >
              {added ? "Take it off" : "Add it"}
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── What's on the plan ───────────────────────────────────────

export interface PlanLine {
  key: string;
  label: string;
  /** Beside it: how many, or when. */
  extra?: string;
  /** Under it. */
  note?: string | null;
}

/** Rows to keep or leave out. */
export function KeepList({ label, rows, off, onKeep }: { label: string; rows: PlanLine[]; off: string[]; onKeep: (key: string, on: boolean) => void }) {
  return (
    <ul aria-label={label}>
      {rows.map((row) => {
        const on = !off.includes(row.key);
        return (
          <li key={row.key}>
            <button type="button" role="checkbox" aria-checked={on} onClick={() => onKeep(row.key, !on)} className={cx("flex min-h-11 w-full cursor-pointer items-start gap-3 rounded-lg px-1 py-2 text-left hover:bg-secondary", FOCUS)}>
              <Tick on={on} className="mt-0.5" />
              <span className="min-w-0 flex-1">
                <span className={cx("block", on ? "text-primary" : "text-tertiary line-through")}>{row.label}</span>
                {on && row.note && <span className="block text-sm text-tertiary">{row.note}</span>}
              </span>
              {row.extra && <span className="shrink-0 text-sm text-tertiary tabular-nums">{row.extra}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** A heading that opens what's under it. */
export function Fold({ title, sub, start = false, children }: { title: string; sub?: string; start?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(start);
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={cx("flex min-h-11 w-full cursor-pointer items-center gap-2 text-left font-semibold text-primary", FOCUS)}>
        <ChevronDown aria-hidden="true" className={cx("size-4.5 shrink-0 text-tertiary transition-transform motion-reduce:transition-none", !open && "-rotate-90")} />
        {title}
        {sub && <span className="ml-auto text-sm font-normal text-tertiary">{sub}</span>}
      </button>
      {open && <div className="pb-3 pl-6.5">{children}</div>}
    </div>
  );
}
