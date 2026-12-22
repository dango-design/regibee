"use client";

// The hosts' Planning tab (src/lib/event-planning.ts). Its parts are in
// src/components/event-planning: a summary to work from, to-dos, supplies with
// rental quotes, games and activities, the schedule and costs. The theme and
// the places being considered open from the summary, and the day-of sheet from
// the schedule, which also shows the day on a map. The open part is in the address as ?part=. A baby shower and a
// birthday start with a ready-made plan (src/lib/ready-plans.ts): while nothing
// is on the plan, the Summary shows it, filled in, to use or change.
//
// A change shows at once and is saved a moment later: the tab works out which
// rows and fields differ from what the server has (planChanges) and sends only
// those. Without `save`, as in the demo and the stories, the plan stays in the
// page and a reload starts it over.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { ReadOnly } from "@/components/read-only";
import { answerFrom } from "@/lib/action-answer";
import { missedEmailsNotice } from "@/lib/signups";
import { cx } from "@/lib/utils/cx";
import {
  isEmptyPlan,
  planChanges,
  planOnDay,
  tidyMap,
  type EventPlan,
  type Headcount,
  type PersonKey,
  type PlanChange,
  type PlanSignupRow,
  type VenueOption,
} from "@/lib/event-planning";
import { activitiesOn, activityPlan, isDoneAlready, withReadyPlan, type ReadyChoices } from "@/lib/ready-plan";
import { planFromStarter, readyPlanFor, type ReadySetup } from "@/lib/ready-plans";
import type { PhotoUploadResult } from "@/lib/upload-registry-photo";
import { ActivitiesDialog, PlanActivities } from "./event-planning/activities";
import { PlanCosts } from "./event-planning/costs";
import { PlanDaySheet } from "./event-planning/day-sheet";
import { PlanMap } from "./event-planning/map";
import { PlanPlace } from "./event-planning/place";
import { ReadyPlanSetup, type SetupDraft } from "./event-planning/ready-plan";
import { PlanSchedule } from "./event-planning/schedule";
import { PlanContext, TEXT_BUTTON, newId, type ListFilter, type PlanContextValue, type PlanSpot, type PlanSection, type ReadyPlanContext } from "./event-planning/shared";
import { PlanSummary } from "./event-planning/summary";
import { PlanSupplies } from "./event-planning/supplies";
import { PlanTheme } from "./event-planning/theme";
import { PlanTodos } from "./event-planning/todos";

export type SavePlan = (changes: PlanChange[]) => Promise<{ error: string | null; missed?: number }>;

/** What an event's ready-made plan goes by (readyPlanSetup in src/lib/ready-plans.ts). */
export type { ReadySetup };

export interface EventPlanningPanelProps {
  /** The plan as the server has it. A newer one replaces what the tab shows, unless a change is still being saved. */
  plan: EventPlan;
  /** Saves what changed. Without it, the plan only lives in the page. */
  save?: SavePlan;
  /** Asks the page for the plan again, after a save that failed. */
  reload?: () => void;
  /** False for a host who can't edit the event, and for the support team. */
  canEdit?: boolean;
  /** A name for each host and guest, by key. */
  people: Record<PersonKey, string>;
  hosts: PersonKey[];
  /** The viewer, one of `hosts`. */
  me: PersonKey;
  guests: { key: PersonKey; name: string }[];
  count: Headcount;
  /** YYYY-MM-DD. */
  today: string;
  /** The party's date, YYYY-MM-DD. */
  eventDate: string | null;
  /** When the party starts, HH:MM. */
  startTime: string | null;
  /** When the party ends, HH:MM, or null. */
  endTime: string | null;
  /** The sign-up sheet's rows, for what guests were asked for. */
  signupRows: PlanSignupRow[];
  /** The event's title, and when it is in words, for the day-of sheet. */
  eventName: string;
  eventWhen: string | null;
  /** False for the support team, who look but don't copy anything out. */
  canShare?: boolean;
  /** For an event with a ready-made plan, what the plan goes by. Null for other events. */
  readySetup?: ReadySetup | null;
  /** The place the invitation shows now. */
  eventPlace: { name: string | null; address: string | null };
  /** Null for a host who can plan but not edit the event: the plan can't change the invitation. */
  onPutPlace: ((venue: VenueOption) => void) | null;
  /** The scene the invitation has now. */
  sceneInUse: string | null;
  onUseScene: ((scene: string) => void) | null;
  uploadPicture: (file: File) => Promise<PhotoUploadResult>;
  /** Called with the plan after each change. The demo keeps its sign-up sheet in step with it. */
  onChange?: (plan: EventPlan) => void;
  /** Called with the plan on screen, when the tab opens and each time it changes, before it's saved. */
  onShown?: (plan: EventPlan) => void;
}

/** The parts in the row at the top. */
const SECTIONS: { id: PlanSection; label: string }[] = [
  { id: "summary", label: "Summary" },
  { id: "todos", label: "To-dos" },
  { id: "supplies", label: "Supplies" },
  { id: "activities", label: "Activities" },
  { id: "schedule", label: "Schedule" },
  { id: "costs", label: "Costs" },
];

/**
 * The parts that open from another one, and which. The place and the theme are
 * each decided once, so they open from the Summary. The map is the Schedule
 * shown another way.
 */
const OPENS_FROM: Partial<Record<PlanSection, PlanSection>> = { place: "summary", theme: "summary", map: "schedule", sheet: "schedule" };

/** The part named in the address as ?part=, so a reload keeps it and Back returns to the one before. */
function readPart(value: string | null | undefined): PlanSection {
  return [...SECTIONS.map((s) => s.id), ...(Object.keys(OPENS_FROM) as PlanSection[])].find((id) => id === value) ?? "summary";
}

/** How long the tab waits after the last change before it saves, so typing a price is one save. */
const SAVE_AFTER_MS = 700;

/** With no server, a row that asks guests gets a sign-up row id of its own, so the demo can show it. */
function withLocalSignups(plan: EventPlan): EventPlan {
  const link = <T extends { id: string; askGuests: boolean; signupItemId: string | null }>(row: T): T => {
    const signupItemId = row.askGuests ? `signup-${row.id}` : null;
    return row.signupItemId === signupItemId ? row : { ...row, signupItemId };
  };
  return { ...plan, supplies: plan.supplies.map(link), todos: plan.todos.map(link) };
}

/** The plan with a tick on each to-do the event has done already, like sending the invitations. */
function withDone(plan: EventPlan, isDone: ReadyPlanContext["isDone"]): EventPlan {
  return { ...plan, todos: plan.todos.map((t) => (t.status !== "done" && isDone(t) ? { ...t, status: "done" } : t)) };
}

export function EventPlanningPanel({
  plan: fromServer,
  save,
  reload,
  canEdit = true,
  people,
  hosts,
  me,
  guests,
  count,
  today,
  eventDate,
  startTime,
  endTime,
  signupRows,
  eventName,
  eventWhen,
  canShare = true,
  readySetup = null,
  eventPlace,
  onPutPlace,
  sceneInUse,
  onUseScene,
  uploadPicture,
  onChange,
  onShown,
}: EventPlanningPanelProps) {
  const [stored, setPlan] = useState(fromServer);
  useEffect(() => onShown?.(stored), [stored, onShown]);
  const fromAddress = readPart(useSearchParams()?.get("part"));
  const [section, setSection] = useState<PlanSection>(fromAddress);
  // Back and Forward change the address without a click here, so follow it.
  const [address, setAddress] = useState(fromAddress);
  if (address !== fromAddress) {
    setAddress(fromAddress);
    setSection(fromAddress);
  }
  const [filter, setFilter] = useState<ListFilter>("all");
  const [opened, setOpened] = useState<string | null>(null);
  const [arrival, setArrival] = useState<PlanContextValue["arrival"]>(null);
  const [removing, setRemoving] = useState<{ title: string; description: string; confirmLabel?: string; onConfirm: () => void } | null>(null);
  const [activitiesOpen, setActivitiesOpen] = useState(false);
  const [draft, setDraft] = useState<SetupDraft | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "failed">("idle");

  // ── Saving ──
  // `shown` is the plan on screen, `saved` what the server is known to have,
  // and `latest` the newest one the page sent.
  const shown = useRef(fromServer);
  const saved = useRef(fromServer);
  const latest = useRef(fromServer);
  const adopted = useRef(fromServer);
  const saving = useRef(false);
  const failed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;

  /** Shows the page's newest plan, unless the host has changes it doesn't hold yet. */
  const adopt = useCallback(() => {
    if (latest.current === adopted.current || saving.current) return;
    if (!failed.current && planChanges(saved.current, shown.current).length > 0) return;
    failed.current = false;
    adopted.current = latest.current;
    saved.current = latest.current;
    shown.current = latest.current;
    setPlan(latest.current);
  }, []);

  useEffect(() => {
    latest.current = fromServer;
    adopt();
  }, [fromServer, adopt]);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const send = saveRef.current;
    if (!send || saving.current) return;
    const target = shown.current;
    const changes = planChanges(saved.current, target);
    if (changes.length === 0) return;
    saving.current = true;
    setStatus("saving");
    const result = await answerFrom(send(changes));
    saving.current = false;
    if (result.error) {
      // What the server holds is unknown now, so show what it says it has.
      failed.current = true;
      setStatus("failed");
      toast.error(result.error);
      reload?.();
      adopt();
      return;
    }
    saved.current = target;
    const missed = missedEmailsNotice(result.missed);
    if (missed) toast.warning(missed);
    if (shown.current !== target) {
      void flush();
      return;
    }
    setStatus("saved");
    adopt();
  }, [adopt, reload]);

  const update = useCallback(
    (change: (plan: EventPlan) => EventPlan) => {
      if (!canEdit) return;
      // What's on the map goes with its supply and its time.
      const changed = tidyMap(change(shown.current));
      const next = saveRef.current ? changed : withLocalSignups(changed);
      shown.current = next;
      setPlan(next);
      onChange?.(next);
      if (!saveRef.current) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_AFTER_MS);
    },
    [canEdit, flush, onChange],
  );

  // A change made just before leaving is still sent.
  useEffect(() => {
    const now = () => {
      if (timer.current) void flush();
    };
    window.addEventListener("pagehide", now);
    return () => {
      window.removeEventListener("pagehide", now);
      now();
    };
  }, [flush]);

  // ── Moving around ──
  // On a phone the row of parts scrolls sideways, and a link can open one that's out of sight.
  const partsRow = useRef<HTMLElement>(null);
  useEffect(() => {
    const part = partsRow.current?.querySelector('[aria-current="page"]')?.getBoundingClientRect();
    const box = partsRow.current?.getBoundingClientRect();
    if (!partsRow.current || !part || !box || (part.left >= box.left && part.right <= box.right)) return;
    partsRow.current.scrollBy({ left: part.left < box.left ? part.left - box.left - 16 : part.right - box.right + 16 });
  }, [section]);
  const clearOpened = useCallback(() => setOpened(null), []);
  const clearArrival = useCallback(() => setArrival(null), []);
  const top = useRef<HTMLDivElement>(null);
  const go = useCallback((next: PlanSection, rowId?: string, from?: PlanSpot) => {
    setSection(next);
    setOpened(rowId ?? null);
    setArrival(rowId ? { id: rowId, from: from ?? null } : null);
    const url = new URL(window.location.href);
    if (next === "summary" || next === "setup") url.searchParams.delete("part");
    else url.searchParams.set("part", next);
    if (url.href !== window.location.href) window.history.pushState(null, "", url);
    // The row a link opens puts itself in the middle of the window.
    if (rowId) return;
    // From a link low on the page, start the next part at its top.
    requestAnimationFrame(() => {
      if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView();
    });
  }, []);

  // ── The ready-made plan ──
  const kind = readySetup ? readyPlanFor(readySetup.eventType) : null;
  const choices = useMemo(() => kind?.read(stored.starter) ?? null, [kind, stored.starter]);
  const ready: ReadyPlanContext | null = useMemo(() => {
    if (!kind || !readySetup) return null;
    const isDone: ReadyPlanContext["isDone"] = (todo) => isDoneAlready(todo.key, readySetup.facts);
    const made = (on: EventPlan, next: ReadyChoices) =>
      withReadyPlan(on, kind.plan(next), planFromStarter(on.starter), { newId, today, starter: kind.store(next) });
    const { minutes, title, hosting } = readySetup;
    return {
      kind,
      choices,
      start: choices ?? kind.start({ expected: count.coming + count.waiting, count, minutes, scene: sceneInUse, title, hosting }),
      minutes,
      preview: (next) => withDone(planOnDay(made(stored, next), eventDate, startTime), isDone),
      use: (next) => update((p) => made(p, next)),
      openActivities: () => setActivitiesOpen(true),
      isDone,
    };
  }, [kind, readySetup, choices, stored, count, sceneInUse, eventDate, startTime, today, update]);

  // What the tab shows: dates and times from the party's own, and to-dos the event has done already.
  const plan = useMemo(() => {
    const onDay = planOnDay(stored, eventDate, startTime);
    return ready ? withDone(onDay, ready.isDone) : onDay;
  }, [stored, eventDate, startTime, ready]);

  const value: PlanContextValue = useMemo(() => {
    const nameOf = (key: PersonKey) => people[key] ?? (/^(host|guest):/.test(key) ? "Someone" : key);
    return {
      plan,
      update,
      hosts,
      me,
      canEdit,
      filter,
      setFilter,
      guests,
      nameOf,
      label: (key) => (key === me ? "Me" : nameOf(key)),
      count,
      today,
      eventDate,
      startTime,
      endTime,
      signupRows,
      eventName,
      eventWhen,
      canShare,
      go,
      opened,
      clearOpened,
      arrival,
      clearArrival,
      askRemove: setRemoving,
      ready,
      eventPlace,
      putPlaceOnInvitation: onPutPlace,
      sceneInUse,
      applyScene: onUseScene,
      uploadPicture,
    };
  }, [plan, update, people, hosts, me, canEdit, filter, guests, count, today, eventDate, startTime, endTime, signupRows, eventName, eventWhen, canShare, go, opened, clearOpened, arrival, clearArrival, ready, eventPlace, onPutPlace, sceneInUse, onUseScene, uploadPicture]);

  // An activity adds what it takes to the supplies, a time to the schedule and
  // a to-do. On a ready-made plan, the cake and the gifts move to make room.
  const planFor = kind && choices ? kind.players(choices) : Math.max(count.coming, 1);
  const addActivity = (id: string) => {
    if (ready && choices) return ready.use({ ...choices, activities: [...choices.activities.filter((a) => a !== id), id] });
    // They go one after another, 45 minutes in.
    const taken = plan.schedule.filter((row) => row.key?.startsWith("time.activity.")).length * 15;
    update((p) => withReadyPlan(p, activityPlan(kind?.activities.find((a) => a.id === id), planFor, 45 + taken), null, { newId, today, starter: p.starter }));
  };

  const counts: Partial<Record<PlanSection, number>> = {
    todos: plan.todos.filter((t) => t.status !== "done").length,
    supplies: plan.supplies.filter((s) => !s.got).length,
  };
  // With nothing on the plan, the Summary offers the ready-made one. The other parts work as ever.
  const starting = ready !== null && isEmptyPlan(stored);
  const from = SECTIONS.find((s) => s.id === OPENS_FROM[section]);

  return (
    <PlanContext.Provider value={value}>
      {/* A short part is as tall as the window, so moving to it doesn't scroll the page. */}
      <div ref={top} className="flex min-h-[calc(100dvh-4rem)] scroll-mt-20 flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <nav ref={partsRow} aria-label="Planning" className="scrollbar-hide -mx-4 flex max-w-[100vw] gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            {SECTIONS.map((item) => {
              const on = item.id === (SECTIONS.some((s) => s.id === section) ? section : (from?.id ?? "summary"));
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={on ? "page" : undefined}
                  onClick={() => go(item.id)}
                  className={cx(
                    "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-sm font-medium whitespace-nowrap outline-focus-ring transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 max-sm:min-h-11",
                    // Quieter than the event's own tabs right above.
                    on ? "bg-tertiary text-primary" : "text-tertiary hover:bg-secondary hover:text-secondary",
                  )}
                >
                  {item.label}
                  {Boolean(counts[item.id]) && (
                    <span className="text-xs font-normal text-tertiary tabular-nums">{counts[item.id]}</span>
                  )}
                </button>
              );
            })}
          </nav>
          {/* A phone has no room beside the row, and a toast says when a save fails. */}
          <span role="status" className="min-w-14 text-right text-sm text-tertiary max-sm:sr-only">
            {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : status === "failed" ? "Not saved" : ""}
          </span>
        </div>

        {/* The Schedule's own switch goes between its list and the map. */}
        {from && section !== "map" && (
          <button type="button" onClick={() => go(from.id)} className={cx(TEXT_BUTTON, "-mb-2 inline-flex items-center gap-1.5 self-start text-tertiary")}>
            <ArrowLeft aria-hidden="true" className="size-4" />
            {from.label}
          </button>
        )}
        {/* The Summary's links to the other parts stay live for a host who can't edit. It shuts off the rest itself. */}
        {section === "summary" && !(starting && canEdit) && <PlanSummary />}
        {ready && canEdit && (section === "setup" || (section === "summary" && starting)) && <ReadyPlanSetup ready={ready} draft={draft} setDraft={setDraft} />}
        {/* A host who can't edit the plan can still go through the day on the map, and print the sheet. These shut off the rest themselves. */}
        {section === "schedule" && <PlanSchedule />}
        {section === "map" && <PlanMap />}
        {section === "sheet" && <PlanDaySheet />}
        <ReadOnly on={!canEdit}>
          {section === "theme" && <PlanTheme />}
          {section === "place" && <PlanPlace />}
          {section === "todos" && <PlanTodos />}
          {section === "supplies" && <PlanSupplies />}
          {section === "activities" && <PlanActivities />}
          {section === "costs" && <PlanCosts />}
        </ReadOnly>
      </div>

      {ready && (
        <ActivitiesDialog
          open={activitiesOpen}
          onOpenChange={setActivitiesOpen}
          activities={ready.kind.activitiesFor(ready.start)}
          people={planFor}
          added={activitiesOn(plan)}
          onAdd={addActivity}
        />
      )}

      <ConfirmActionDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={removing?.title ?? ""}
        description={removing?.description ?? ""}
        confirmLabel={removing?.confirmLabel ?? "Remove"}
        onConfirm={() => {
          removing?.onConfirm();
          setRemoving(null);
        }}
      />
    </PlanContext.Provider>
  );
}
