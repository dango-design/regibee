"use client";

// The hosts' Planning tab (src/lib/event-planning.ts). Its parts are in
// src/components/event-planning: a summary, the theme, the places being
// considered, to-dos, supplies with rental quotes, the schedule and costs.
//
// A change shows at once and is saved a moment later: the tab works out which
// rows and fields differ from what the server has (planChanges) and sends only
// those. Without `save`, as in the demo and the stories, the plan stays in the
// page and a reload starts it over.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { ReadOnly } from "@/components/read-only";
import { answerFrom } from "@/lib/action-answer";
import { missedEmailsNotice } from "@/lib/signups";
import { cx } from "@/lib/utils/cx";
import {
  BABY_SHOWER_GAMES,
  addMinutes,
  newSupply,
  newTodo,
  planChanges,
  type EventPlan,
  type GameIdea,
  type Headcount,
  type PersonKey,
  type PlanChange,
  type PlanSignupRow,
  type VenueOption,
} from "@/lib/event-planning";
import type { PhotoUploadResult } from "@/lib/upload-registry-photo";
import { PlanCosts } from "./event-planning/costs";
import { PlanPlace } from "./event-planning/place";
import { PlanSchedule } from "./event-planning/schedule";
import { PlanContext, newId, type PlanContextValue, type PlanSection } from "./event-planning/shared";
import { PlanSummary } from "./event-planning/summary";
import { PlanSupplies } from "./event-planning/supplies";
import { PlanTheme } from "./event-planning/theme";
import { PlanTodos } from "./event-planning/todos";

export type SavePlan = (changes: PlanChange[]) => Promise<{ error: string | null; missed?: number }>;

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
  /** When the party starts, HH:MM. */
  startTime: string | null;
  /** The sign-up sheet's rows, for what guests were asked for. */
  signupRows: PlanSignupRow[];
  /** Whether to offer the baby shower games. */
  games?: boolean;
  /** The place the invitation shows now. */
  eventPlace: { name: string | null; address: string | null };
  onPutPlace: (venue: VenueOption) => void;
  /** The scene the invitation has now. */
  sceneInUse: string | null;
  onUseScene: (scene: string) => void;
  uploadPicture: (file: File) => Promise<PhotoUploadResult>;
  /** Called with the plan after each change. The demo keeps its sign-up sheet in step with it. */
  onChange?: (plan: EventPlan) => void;
}

const SECTIONS: { id: PlanSection; label: string }[] = [
  { id: "summary", label: "Summary" },
  { id: "theme", label: "Theme" },
  { id: "place", label: "Place" },
  { id: "todos", label: "To-dos" },
  { id: "supplies", label: "Supplies" },
  { id: "schedule", label: "Schedule" },
  { id: "costs", label: "Costs" },
];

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
  startTime,
  signupRows,
  games = false,
  eventPlace,
  onPutPlace,
  sceneInUse,
  onUseScene,
  uploadPicture,
  onChange,
}: EventPlanningPanelProps) {
  const [plan, setPlan] = useState(fromServer);
  const [section, setSection] = useState<PlanSection>("summary");
  const [opened, setOpened] = useState<string | null>(null);
  const [removing, setRemoving] = useState<{ title: string; description: string; confirmLabel?: string; onConfirm: () => void } | null>(null);
  const [gamesOpen, setGamesOpen] = useState(false);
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
      const changed = change(shown.current);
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
  const clearOpened = useCallback(() => setOpened(null), []);
  const top = useRef<HTMLDivElement>(null);
  const go = useCallback((next: PlanSection, rowId?: string) => {
    setSection(next);
    setOpened(rowId ?? null);
    // From a link low on the page, start the next part at its top.
    requestAnimationFrame(() => {
      if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView();
    });
  }, []);

  const value: PlanContextValue = useMemo(() => {
    const nameOf = (key: PersonKey) => people[key] ?? (/^(host|guest):/.test(key) ? "Someone" : key);
    return {
      plan,
      update,
      hosts,
      me,
      guests,
      nameOf,
      label: (key) => (key === me ? "Me" : nameOf(key)),
      count,
      today,
      startTime,
      signupRows,
      go,
      opened,
      clearOpened,
      askRemove: setRemoving,
      openGames: games ? () => setGamesOpen(true) : null,
      eventPlace,
      putPlaceOnInvitation: onPutPlace,
      sceneInUse,
      applyScene: onUseScene,
      uploadPicture,
    };
  }, [plan, update, people, hosts, me, guests, count, today, startTime, signupRows, go, opened, clearOpened, games, eventPlace, onPutPlace, sceneInUse, onUseScene, uploadPicture]);

  // A game is on the plan while one of its supplies is.
  const gamesAdded = BABY_SHOWER_GAMES.filter((game) => plan.supplies.some((s) => s.group === "Games" && s.note === game.name)).map((game) => game.id);

  // A game adds what it takes to the supplies, a time to the schedule, and one to-do to get it all.
  const addGame = (game: GameIdea) => {
    const supplies = game
      .needs(Math.max(count.coming, 1))
      .map((need) => ({ ...newSupply("Games", need.label, newId()), quantity: need.quantity, source: "buy" as const, note: game.name }));
    const ids = supplies.map((s) => s.id);
    // Games go one after another, from the schedule's "Games" row.
    const first = plan.schedule.find((row) => /game/i.test(row.label))?.time ?? addMinutes(startTime ?? "14:00", 45);
    const taken = BABY_SHOWER_GAMES.filter((g) => gamesAdded.includes(g.id)).reduce((sum, g) => sum + g.minutes, 0);
    update((p) => ({
      ...p,
      supplies: [...p.supplies, ...supplies],
      todos: [...p.todos, { ...newTodo(`Get what "${game.name}" needs`, newId()), supplyIds: ids }],
      schedule: game.minutes > 0 ? [...p.schedule, { id: newId(), time: addMinutes(first, taken), label: game.name, who: null, supplyIds: ids }] : p.schedule,
    }));
  };

  const counts: Partial<Record<PlanSection, number>> = {
    todos: plan.todos.filter((t) => t.status !== "done").length,
    supplies: plan.supplies.filter((s) => !s.got).length,
  };

  return (
    <PlanContext.Provider value={value}>
      <div ref={top} className="flex scroll-mt-20 flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <nav aria-label="Planning" className="scrollbar-hide -mx-4 flex max-w-[100vw] gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            {SECTIONS.map((item) => {
              const on = item.id === section;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={on ? "page" : undefined}
                  onClick={() => go(item.id)}
                  className={cx(
                    "inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-sm whitespace-nowrap max-sm:min-h-11",
                    on ? "bg-brand-solid font-semibold text-primary_on-brand" : "font-medium text-secondary hover:bg-secondary",
                  )}
                >
                  {item.label}
                  {counts[item.id] !== undefined && (
                    <span className={cx("rounded-full px-1.5 text-xs", on ? "bg-primary/20" : "bg-secondary text-tertiary")}>{counts[item.id]}</span>
                  )}
                </button>
              );
            })}
          </nav>
          <p className="flex items-center gap-1.5 text-sm text-tertiary">
            <Lock aria-hidden="true" className="size-4 shrink-0" />
            Only hosts see this tab.
            <span role="status" className="min-w-14">
              {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : status === "failed" ? "Not saved" : ""}
            </span>
          </p>
        </div>

        {/* The summary only leads to the other parts, so it stays live for a host who can't edit. */}
        {section === "summary" && <PlanSummary canEdit={canEdit} />}
        <ReadOnly on={!canEdit}>
          {section === "theme" && <PlanTheme />}
          {section === "place" && <PlanPlace />}
          {section === "todos" && <PlanTodos />}
          {section === "supplies" && <PlanSupplies />}
          {section === "schedule" && <PlanSchedule />}
          {section === "costs" && <PlanCosts />}
        </ReadOnly>
      </div>

      {games && <GamesDialog open={gamesOpen} onOpenChange={setGamesOpen} coming={Math.max(count.coming, 1)} added={gamesAdded} onAdd={addGame} />}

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

function GamesDialog({
  open,
  onOpenChange,
  coming,
  added,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  coming: number;
  added: string[];
  onAdd: (game: GameIdea) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Game ideas</DialogTitle>
          <DialogDescription>
            Adding one puts what it takes on your supplies, counted for {coming} {coming === 1 ? "person" : "people"}, with a to-do to get it.
          </DialogDescription>
        </DialogHeader>
        <ul className="flex flex-col divide-y divide-secondary">
          {BABY_SHOWER_GAMES.map((game) => {
            const isAdded = added.includes(game.id);
            return (
              <li key={game.id} className="flex items-start gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-primary">
                    {game.name}
                    <span className="font-normal text-tertiary"> · {game.minutes > 0 ? `${game.minutes} minutes` : "all party"}</span>
                  </p>
                  <p className="text-sm text-secondary">{game.about}</p>
                  <p className="text-sm text-tertiary">
                    {game
                      .needs(coming)
                      .map((need) => `${need.quantity} ${need.label.toLowerCase()}`)
                      .join(", ")}
                  </p>
                </div>
                <Button variant={isAdded ? "ghost" : "outline"} disabled={isAdded} onClick={() => onAdd(game)}>
                  {isAdded ? "Added" : "Add"}
                </Button>
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
