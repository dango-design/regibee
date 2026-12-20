"use client";

// The Schedule as a map: the party's place from above, with what goes where at
// each time of the day. The rules are in src/lib/event-planning-map.ts. A host
// starts from a ready-made shape, then taps or drags supplies onto it. Moving
// something while a time is picked moves it from then on, and what differs
// from the time before is listed as what to move.
//
// Nothing has a Save button. A drag is one change, made when it's let go.

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Clock, LayoutTemplate, Play, Plus, RotateCw, Square, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReadOnly } from "@/components/read-only";
import { RowActionsMenu } from "@/components/row-actions-menu";
import { SegmentedControl } from "@/components/segmented-control";
import { AREA_KINDS, MAP_SIZE, formatClock, sortSchedule, suppliesAt, type ChairSet, type EventPlan, type MapArea, type MapThing } from "@/lib/event-planning";
import {
  MAP_SPOTS,
  VENUE_SHAPES,
  bringOutAt,
  changeShape,
  dropAt,
  isAllDay,
  keepAllDay,
  leftToPlace,
  lookOf,
  mapTimes,
  moveArea,
  movesBy,
  placeSupply,
  placeTyped,
  putAwayFrom,
  putOnMap,
  resizeArea,
  seatsAt,
  setChairs,
  shapeOf,
  spotAt,
  takeOff,
  thingName,
  turnThing,
  undoMap,
  type MapMove,
} from "@/lib/event-planning-map";
import { cx } from "@/lib/utils/cx";
import { ChipPopover, LineField, Option, QuickAdd, Stepper, chip } from "./controls";
import { ShapePicture, ThingIcon, VenueBoard, type MapHandlers, type MapPart } from "./map-board";
import { EmptyList } from "./rows";
import { AreaChip, ScheduleTop } from "./schedule-top";
import { TEXT_BUTTON, newId, usePlan } from "./shared";

/** Something that goes on the map: a supply, or a spot with a name of its own. */
type Placeable = { supplyId: string; label: string } | { supplyId: null; label: string };

/** Something being dragged: part of the map, or something from the lists that isn't on it yet. */
type Drag = (MapPart & { dx: number; dy: number }) | { kind: "new"; what: Placeable; left: number; top: number };

/** How far the mouse goes before a click is a drag. */
const DRAG_PX = 4;
/** How long "Play the day" stays on each time. */
const PLAY_MS = 1700;

export function PlanMap() {
  const { plan, canEdit, update } = usePlan();
  return (
    <section aria-label="Map" className="flex flex-col gap-5">
      <ScheduleTop view="map" />
      {plan.areas.length > 0 ? (
        <DayMap />
      ) : canEdit ? (
        <div className="flex max-w-3xl flex-col gap-3">
          <p className="text-sm text-tertiary">Pick the shape closest to your place. You can change it after.</p>
          <Shapes onPick={(id) => update((p) => changeShape(p, id, newId))} />
        </div>
      ) : (
        <EmptyList text="No map yet." />
      )}
    </section>
  );
}

/** The ready-made shapes to start from. */
function Shapes({ picked = null, onPick }: { picked?: string | null; onPick: (id: string) => void }) {
  return (
    <div role="group" aria-label="Shapes" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {VENUE_SHAPES.map((shape) => (
        <button
          key={shape.id}
          type="button"
          aria-pressed={shape.id === picked}
          onClick={() => onPick(shape.id)}
          className={cx(
            "flex cursor-pointer flex-col gap-1.5 rounded-xl border bg-primary p-2 text-center text-sm font-medium text-primary outline-focus-ring transition-colors hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2",
            shape.id === picked ? "border-brand ring-1 ring-brand" : "border-secondary",
          )}
        >
          <ShapePicture areas={shape.areas} />
          {shape.label}
        </button>
      ))}
    </div>
  );
}

function DayMap() {
  const { plan, update, canEdit, askRemove, count, opened, clearOpened, clearArrival } = usePlan();
  const [time, setTime] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  // Something just put on the map is still finding its place, so moving it moves it for the whole day.
  const [settling, setSettling] = useState<string | null>(null);
  const [shapesOpen, setShapesOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const history = useRef<((plan: EventPlan) => EventPlan)[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);
  const stopDragging = useRef<() => void>(() => {});

  const times = useMemo(() => mapTimes(plan), [plan]);
  const index = times.length === 0 ? -1 : Math.max(times.indexOf(time ?? ""), 0);
  const rows = useMemo(() => sortSchedule(plan.schedule), [plan.schedule]);
  const now = rows[index];

  useEffect(() => () => stopDragging.current(), []);
  // "Show on the map" on a time opens the map at it.
  useEffect(() => {
    if (!opened || !plan.schedule.some((r) => r.id === opened)) return;
    setTime(opened);
    clearOpened();
    clearArrival();
    // The link was on a row of the list, which may be far down the page.
    const here = top.current;
    if (here && here.getBoundingClientRect().top < 0) here.scrollIntoView();
  }, [opened, plan.schedule, clearOpened, clearArrival]);
  useEffect(() => {
    if (!playing) return;
    const next = setTimeout(() => (index < times.length - 1 ? setTime(times[index + 1]) : setPlaying(false)), PLAY_MS);
    return () => clearTimeout(next);
  }, [playing, index, times]);

  const change = (make: (plan: EventPlan) => EventPlan) =>
    update((p) => {
      const next = make(p);
      if (next === p) return p;
      history.current.push(undoMap(p, next));
      setCanUndo(true);
      return next;
    });
  const undo = () => {
    const back = history.current.pop();
    if (back) update(back);
    setCanUndo(history.current.length > 0);
  };

  /** The time a change to a thing counts from. */
  const from = (p: EventPlan, id: string) => {
    const thing = p.things.find((t) => t.id === id);
    return settling === id && thing && isAllDay(thing) ? Math.min(index, 0) : index;
  };
  const moved = (p: EventPlan, part: Drag): EventPlan => {
    if (part.kind === "area") return moveArea(p, part.id, part.dx, part.dy);
    if (part.kind === "corner") return resizeArea(p, part.id, part.dx, part.dy);
    if (part.kind === "new") return p;
    const at = from(p, part.id);
    const thing = p.things.find((t) => t.id === part.id);
    const spot = thing && spotAt(thing, times, at);
    return spot ? dropAt(p, part.id, times, at, { x: spot.x + part.dx, y: spot.y + part.dy }) : p;
  };
  const shown = drag ? moved(plan, drag) : plan;
  const pickedArea = shown.areas.find((a) => a.id === picked) ?? null;
  const pickedThing = shown.things.find((t) => t.id === picked && spotAt(t, times, index)) ?? null;

  const pick = (id: string | null) => {
    setPicked(id);
    setSettling(null);
  };
  const goTo = (id: string) => {
    setPlaying(false);
    setTime(id);
    setSettling(null);
  };

  // ── Dragging ──
  const startDrag = (event: ReactPointerEvent, make: (event: PointerEvent, unit: number) => Drag, drop: (part: Drag, event: PointerEvent) => void) => {
    if (event.button !== 0 || !canEdit || !board.current) return;
    // A mouse would otherwise select the page's words as it goes.
    if (event.pointerType === "mouse") event.preventDefault();
    setPlaying(false);
    stopDragging.current();
    const unit = board.current.getBoundingClientRect().width / MAP_SIZE.w;
    const { clientX, clientY, pointerId } = event;
    let part: Drag | null = null;
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointerId || (!part && Math.hypot(e.clientX - clientX, e.clientY - clientY) < DRAG_PX)) return;
      part = make(e, unit);
      setDrag(part);
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", end);
      setDrag(null);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      end();
      if (!part) return;
      // The click that follows a drag doesn't count as one.
      dragged.current = true;
      setTimeout(() => (dragged.current = false));
      drop(part, e);
    };
    stopDragging.current = end;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", end);
  };

  const handlers: MapHandlers = {
    onPress: (part, event) =>
      startDrag(
        event,
        (e, unit) => ({ ...part, dx: (e.clientX - event.clientX) / unit, dy: (e.clientY - event.clientY) / unit }),
        (done) => {
          change((p) => moved(p, done));
          if (part.id !== picked) pick(part.id);
        },
      ),
    onPick: (part) => {
      if (!dragged.current) pick(part && part.id !== picked ? part.id : null);
    },
    onKey: (id, event) => onKey(id, event),
  };

  // ── Putting things on the map ──
  const put = (what: Placeable, to: { x: number; y: number } | null) => {
    const id = newId();
    const where = { to, areaId: pickedArea?.id ?? null };
    change((p) => (what.supplyId ? placeSupply(p, what.supplyId, id, times, index, where) : putOnMap(p, { supplyId: null, label: what.label, count: null, ...where }, id, times, index)) ?? p);
    setPicked(id);
    setSettling(id);
  };
  const pressNew = (what: Placeable, event: ReactPointerEvent) => {
    // On a phone a swipe scrolls the page, so there a tap puts it on the map.
    if (event.pointerType !== "mouse") return;
    startDrag(
      event,
      (e) => ({ kind: "new", what, left: e.clientX, top: e.clientY }),
      (_, e) => {
        const box = board.current?.getBoundingClientRect();
        if (!box || e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) return;
        put(what, { x: ((e.clientX - box.left) / box.width) * MAP_SIZE.w, y: ((e.clientY - box.top) / box.height) * MAP_SIZE.h });
      },
    );
  };

  const remove = (thing: MapThing) => {
    const off = () => {
      change((p) => takeOff(p, thing.id));
      pick(null);
    };
    // A supply or a usual spot goes back to the lists. A name someone typed would be gone.
    if (thing.supplyId || MAP_SPOTS.includes(thing.label)) return off();
    askRemove({ title: `Take "${thing.label}" off the map?`, description: "It's only on the map.", confirmLabel: "Take off", onConfirm: off });
  };
  const onKey = (id: string, event: KeyboardEvent) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (step) {
      event.preventDefault();
      if (id !== picked) pick(id);
      change((p) => moved(p, { kind: "thing", id, dx: step[0], dy: step[1] }));
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      const thing = plan.things.find((t) => t.id === id);
      if (thing) remove(thing);
    } else if (event.key === "Escape") pick(null);
  };
  const addArea = () => {
    const id = newId();
    change((p) => ({ ...p, areas: [...p.areas, { id, name: "New area", kind: "in", x: 17, y: 9, w: 14, h: 11 }] }));
    pick(id);
  };
  const reshape = (shapeId: string) => {
    const start = () => {
      change((p) => changeShape(p, shapeId, newId));
      pick(null);
      setShapesOpen(false);
    };
    if (shapeOf(plan.areas)) return start();
    askRemove({
      title: "Start over from this shape?",
      description: "It replaces the areas you changed. What's on the map moves to the new ones.",
      confirmLabel: "Start over",
      onConfirm: start,
    });
  };

  const moves = useMemo(() => times.map((_, i) => movesBy(plan, times, i)), [plan, times]);
  const seats = seatsAt(shown, times, index);
  const mostSeats = Math.max(seats, ...times.map((_, i) => seatsAt(plan, times, i)));
  const here = now?.areaId ? { areaId: now.areaId, label: now.label } : null;

  return (
    <div ref={top} className={cx("grid scroll-mt-20 gap-x-6 gap-y-5", times.length > 0 && "lg:grid-cols-[14rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr]")}>
      {times.length > 0 && (
        <DayTimes
          rows={rows.map((row, i) => ({ id: row.id, time: formatClock(row.time), label: row.label, moves: moves[i].length }))}
          index={index}
          onPick={goTo}
        />
      )}

      <div className={cx("flex min-w-0 flex-col gap-3", times.length > 0 && "lg:col-start-2 lg:row-span-2 lg:row-start-1")}>
        <div className="flex flex-wrap items-center gap-2">
          {now && (
            <ReadOnly on={!canEdit}>
              <AreaChip
                what={now.label}
                value={now.areaId}
                onChange={(areaId) => change((p) => ({ ...p, schedule: p.schedule.map((r) => (r.id === now.id ? { ...r, areaId } : r)) }))}
              />
            </ReadOnly>
          )}
          {seats > 0 && (
            <p className={cx("text-sm", mostSeats < count.coming ? "font-medium text-warning-primary" : "text-tertiary")}>
              {seats} {seats === 1 ? "seat" : "seats"}
              {count.coming > 0 && ` for ${count.coming} coming`}
            </p>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2 max-sm:ml-0 max-sm:w-full max-sm:gap-1.5">
            {times.length > 1 && (
              <Button
                variant="outline"
                aria-label={playing ? "Stop" : "Play the day"}
                onClick={() => {
                  pick(null);
                  if (!playing && index === times.length - 1) setTime(times[0]);
                  setPlaying(!playing);
                }}
              >
                <span className="inline-flex items-center gap-1.5">
                  {playing ? <Square className="size-4 max-sm:hidden" /> : <Play className="size-4 max-sm:hidden" />}
                  <span>
                    {playing ? "Stop" : "Play"}
                    {!playing && <span className="max-sm:hidden"> the day</span>}
                  </span>
                </span>
              </Button>
            )}
            {canEdit && (
              <>
                <Button variant="outline" onClick={addArea}>
                  <span className="inline-flex items-center gap-1.5">
                    <Plus className="size-4" />
                    Area
                  </span>
                </Button>
                <Button variant="outline" aria-expanded={shapesOpen} onClick={() => setShapesOpen(!shapesOpen)}>
                  <span className="inline-flex items-center gap-1.5">
                    <LayoutTemplate className="size-4 max-sm:hidden" />
                    Shape
                  </span>
                </Button>
                <Button variant="outline" size="icon" className="size-9 max-sm:size-11" aria-label="Undo" title="Undo" disabled={!canUndo} onClick={undo}>
                  <Undo2 className="size-4" />
                </Button>
              </>
            )}
          </div>
        </div>
        {shapesOpen && <Shapes picked={shapeOf(plan.areas)} onPick={reshape} />}

        {/* On a phone the map keeps a size that's easy to touch, and scrolls sideways. */}
        <div className="scrollbar-hide -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <div ref={board} className="min-w-150">
            <VenueBoard
              plan={shown}
              times={times}
              index={index}
              picked={picked}
              here={here}
              inUse={now && suppliesAt(now, plan).map((s) => s.id)}
              still={drag !== null}
              handlers={canEdit ? handlers : undefined}
            >
              {index > 0 && !drag && !playing && <MovedFrom plan={plan} times={times} index={index} />}
            </VenueBoard>
          </div>
        </div>

        {canEdit && (
          <>
            <div className="flex min-h-13 flex-wrap items-center gap-2 rounded-xl border border-secondary px-3 py-2">
              {pickedArea ? (
                <AreaOptions
                  key={pickedArea.id}
                  area={pickedArea}
                  onPatch={(patch) => change((p) => ({ ...p, areas: p.areas.map((a) => (a.id === pickedArea.id ? { ...a, ...patch } : a)) }))}
                  onRemove={
                    plan.areas.length > 1
                      ? () =>
                          askRemove({
                            title: `Remove "${pickedArea.name}"?`,
                            description: "What's in it stays on the map.",
                            onConfirm: () => {
                              change((p) => ({ ...p, areas: p.areas.filter((a) => a.id !== pickedArea.id) }));
                              pick(null);
                            },
                          })
                      : null
                  }
                />
              ) : pickedThing ? (
                <ThingOptions
                  thing={pickedThing}
                  times={times}
                  index={index}
                  clock={now ? formatClock(now.time) : ""}
                  onChange={(make) => change((p) => make(p, from(p, pickedThing.id)))}
                  onRemove={() => remove(pickedThing)}
                />
              ) : (
                <p className="text-sm text-tertiary">
                  {index > 0 ? `Drag something to where it goes from ${formatClock(now.time)} on.` : "Drag things to where they go. Pick one to change it."}
                </p>
              )}
            </div>
            <ToPlace
              onPut={(what) => !dragged.current && put(what, null)}
              onPress={pressNew}
              onType={(text) => {
                const at: { last: string | null } = { last: null };
                change((p) => {
                  const typed = placeTyped(p, text, newId, times, index, pickedArea?.id ?? null);
                  at.last = typed.last;
                  return typed.plan;
                });
                setPicked(at.last);
                setSettling(at.last);
              }}
            />
          </>
        )}
      </div>

      {now && <Moves first={index === 0} clock={formatClock(now.time)} label={now.label} moves={moves[index]} />}

      {drag?.kind === "new" && (
        <span
          aria-hidden="true"
          style={{ left: drag.left, top: drag.top }}
          className={cx(chip(true), "pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 -rotate-2 shadow-lg")}
        >
          <ThingIcon look={lookOf(drag.what.label)} />
          {drag.what.label}
        </span>
      )}
    </div>
  );
}

/** The day's times to pick from: down the side, or in a row that scrolls on a small screen. */
function DayTimes({ rows, index, onPick }: { rows: { id: string; time: string; label: string; moves: number }[]; index: number; onPick: (id: string) => void }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = list.current?.children[index] as HTMLElement | undefined;
    if (!list.current || !on || list.current.scrollWidth <= list.current.clientWidth) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.current.scrollTo({ left: on.offsetLeft - list.current.offsetLeft - 24, behavior: still ? "instant" : "smooth" });
  }, [index]);
  return (
    <div
      ref={list}
      role="group"
      aria-label="Time"
      className="scrollbar-hide -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 sm:mx-0 sm:px-0.5 lg:flex-col lg:gap-0.5 lg:self-start lg:overflow-visible"
    >
      {rows.map((row, i) => (
        <button
          key={row.id}
          type="button"
          aria-pressed={i === index}
          onClick={() => onPick(row.id)}
          className={cx(
            "flex max-w-48 shrink-0 cursor-pointer flex-col rounded-lg px-3 py-1.5 text-left text-sm outline-focus-ring transition-colors focus-visible:outline-2 max-lg:border max-lg:border-secondary lg:max-w-none",
            i === index ? "bg-sunshine-100 text-gray-900 max-lg:border-sunshine-400! dark:bg-sunshine-400/15 dark:text-sunshine-100" : "text-tertiary hover:bg-primary_hover",
          )}
        >
          <span className="tabular-nums">{row.time}</span>
          <span className={cx("w-full truncate font-medium", i !== index && "text-primary")}>{row.label}</span>
          {i > 0 && row.moves > 0 && <span className="text-xs">{row.moves} to move</span>}
        </button>
      ))}
    </div>
  );
}

/** A dashed line from where each thing was to where it is now. */
function MovedFrom({ plan, times, index }: { plan: EventPlan; times: string[]; index: number }) {
  const lines = plan.things.flatMap((thing) => {
    const [was, is] = [spotAt(thing, times, index - 1), spotAt(thing, times, index)];
    const far = was && is ? Math.hypot(is.x - was.x, is.y - was.y) : 0;
    if (!was || !is || far < 2) return [];
    // It stops short of the thing, so the arrow shows.
    const part = 1 - 1.6 / far;
    return [{ id: thing.id, was, to: { x: was.x + (is.x - was.x) * part, y: was.y + (is.y - was.y) * part } }];
  });
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${MAP_SIZE.w} ${MAP_SIZE.h}`} className="pointer-events-none absolute inset-0 z-7 size-full stroke-(--map-line)">
      <defs>
        <marker id="moved-to" viewBox="0 0 6 6" refX="4" refY="3" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0 0L6 3L0 6z" className="fill-(--map-line) stroke-none" />
        </marker>
      </defs>
      {lines.map(({ id, was, to }) => (
        <g key={id} fill="none" strokeWidth={0.16}>
          <circle cx={was.x} cy={was.y} r={0.55} strokeDasharray=".35 .25" />
          <path d={`M${was.x} ${was.y}L${to.x} ${to.y}`} strokeDasharray=".6 .4" opacity={0.75} markerEnd="url(#moved-to)" />
        </g>
      ))}
    </svg>
  );
}

/** What has to be somewhere else by this time. */
function Moves({ first, clock, label, moves }: { first: boolean; clock: string; label: string; moves: MapMove[] }) {
  return (
    <section aria-label="What to move" className="flex flex-col gap-2 text-sm lg:border-t lg:border-secondary lg:pt-4">
      <h3 className="font-semibold text-primary">{first ? `Out from ${clock}` : `Move by ${clock}, for "${label}"`}</h3>
      {moves.length === 0 ? (
        <p className="text-tertiary">{first ? "Nothing is out yet." : "Nothing moves."}</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
          {moves.map((move) => (
            <li key={move.key} className="flex items-start gap-2">
              <ThingIcon look={move.look} className="size-5" />
              <span className="min-w-0">
                <span className="block font-medium text-primary">{move.what}</span>
                <span className="block text-tertiary">{move.how}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const OPTIONS_MENU = "ml-auto size-9 max-sm:size-11";

function AreaOptions({ area, onPatch, onRemove }: { area: MapArea; onPatch: (patch: Partial<MapArea>) => void; onRemove: (() => void) | null }) {
  return (
    <>
      <LineField
        label="Area's name"
        value={area.name}
        onSave={(name) => onPatch({ name })}
        required
        maxLength={40}
        className="min-h-9 w-44 rounded-md border border-primary bg-primary px-2.5 text-md font-medium focus:border-brand max-sm:min-h-11 max-sm:w-full sm:text-sm"
      />
      <SegmentedControl label="Kind of area" hideLabel className="w-64 max-sm:flex-1" options={AREA_KINDS} value={area.kind} onChange={(kind) => onPatch({ kind })} />
      {onRemove && (
        <RowActionsMenu
          label={`More actions for ${area.name}`}
          actions={[{ id: "remove", label: "Remove", icon: Trash2, destructive: true }]}
          onAction={onRemove}
          placement="top start"
          className={OPTIONS_MENU}
        />
      )}
    </>
  );
}

const CHAIR_SETS: { value: ChairSet; label: string }[] = [
  { value: "table", label: "At a table" },
  { value: "row", label: "Rows" },
  { value: "stack", label: "Stacked" },
];

function ThingOptions({
  thing,
  times,
  index,
  clock,
  onChange,
  onRemove,
}: {
  thing: MapThing;
  times: string[];
  index: number;
  /** The picked time, in words. */
  clock: string;
  /** `make` gets the plan and the time the change counts from. */
  onChange: (make: (plan: EventPlan, from: number) => EventPlan) => void;
  onRemove: () => void;
}) {
  const { plan } = usePlan();
  const { id } = thing;
  const name = thingName(thing, plan.supplies);
  const look = lookOf(name);
  const supply = plan.supplies.find((s) => s.id === thing.supplyId);
  const left = supply ? leftToPlace(supply, plan.things) : null;
  const chairs = look === "chairs";
  return (
    <>
      <span className="inline-flex max-w-full min-w-0 items-center gap-2 text-sm font-semibold text-primary">
        <ThingIcon look={look} />
        <span className="truncate">{name}</span>
      </span>
      {chairs && thing.count !== null && (
        <Stepper
          label={`How many ${name}`}
          value={thing.count}
          max={left === null ? 200 : thing.count + left}
          onChange={(next) => onChange((p) => ({ ...p, things: p.things.map((t) => (t.id === id ? { ...t, count: next } : t)) }))}
        />
      )}
      {chairs && (
        <SegmentedControl
          label="How they stand"
          hideLabel
          className="w-64 max-sm:w-full"
          options={CHAIR_SETS}
          value={spotAt(thing, times, index)?.set ?? "row"}
          onChange={(set) => onChange((p, from) => setChairs(p, id, times, from, set))}
        />
      )}
      <button type="button" onClick={() => onChange((p, from) => turnThing(p, id, times, from))} className={chip(false)}>
        <RotateCw aria-hidden="true" className="size-4 shrink-0" />
        Turn
      </button>
      {index >= 0 && (index > 0 || !isAllDay(thing)) && (
        <ChipPopover
          label={`${name}: when it's out`}
          className={chip(false)}
          face={
            <>
              <Clock aria-hidden="true" className="size-4 shrink-0" />
              When it&apos;s out
            </>
          }
        >
          {(close) => {
            const pick = (make: (plan: EventPlan) => EventPlan) => () => {
              onChange(make);
              close();
            };
            return (
              <div className="flex flex-col py-0.5">
                <Option on={isAllDay(thing)} onPick={pick((p) => keepAllDay(p, id, times, index))}>
                  Here all day
                </Option>
                {index > 0 && (
                  <>
                    <Option on={!spotAt(thing, times, index - 1)} onPick={pick((p) => bringOutAt(p, id, times, index))}>
                      Bring out at {clock}
                    </Option>
                    <Option onPick={pick((p) => putAwayFrom(p, id, times, index))}>Put away from {clock}</Option>
                  </>
                )}
              </div>
            );
          }}
        </ChipPopover>
      )}
      <RowActionsMenu
        label={`More actions for ${name}`}
        actions={[{ id: "remove", label: "Take off the map", icon: Trash2, destructive: true }]}
        onAction={onRemove}
        placement="top start"
        className={OPTIONS_MENU}
      />
    </>
  );
}

/** What isn't on the map yet: the plan's supplies, spots most parties have, and a line for anything else. */
function ToPlace({
  onPut,
  onPress,
  onType,
}: {
  onPut: (what: Placeable) => void;
  onPress: (what: Placeable, event: ReactPointerEvent) => void;
  onType: (text: string) => void;
}) {
  const { plan } = usePlan();
  const [all, setAll] = useState(false);
  const supplies = plan.supplies.map((s) => ({ ...s, left: leftToPlace(s, plan.things) })).filter((s) => s.left !== 0);
  // Things like tape and candles are rarely worth a spot, so they wait behind "Show more".
  const usual = supplies.filter((s) => lookOf(s.label) !== "box");
  const shown = all || usual.length === 0 ? supplies : usual;
  const spots = MAP_SPOTS.filter((label) => !plan.things.some((t) => !t.supplyId && t.label === label));
  const item = (what: Placeable, left: number | null) => (
    <button
      key={what.supplyId ?? what.label}
      type="button"
      onPointerDown={(e) => onPress(what, e)}
      onClick={() => onPut(what)}
      className={cx(chip(false), "cursor-grab pl-1.5 text-secondary")}
    >
      <ThingIcon look={lookOf(what.label)} />
      <span className="truncate">{what.label}</span>
      {left !== null && left > 1 && <span className="font-normal text-tertiary tabular-nums">{left}</span>}
    </button>
  );
  return (
    <div className="flex flex-col gap-3">
      {shown.length > 0 && (
        <div role="group" aria-label="Supplies to put on the map" className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-secondary">Supplies</h3>
          <div className="flex flex-wrap items-center gap-2">
            {shown.map((s) => item({ supplyId: s.id, label: s.label }, s.left))}
            {supplies.length > shown.length && (
              <button type="button" onClick={() => setAll(true)} className={cx(TEXT_BUTTON, "px-1")}>
                Show {supplies.length - shown.length} more
              </button>
            )}
          </div>
        </div>
      )}
      <div role="group" aria-label="Other spots" className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-secondary">Other spots</h3>
        {spots.length > 0 && <div className="flex flex-wrap items-center gap-2">{spots.map((label) => item({ supplyId: null, label }, null))}</div>}
        <QuickAdd label="Add something else" hint="2 coolers" onAdd={onType} className="max-w-sm rounded-lg border border-dashed border-primary" />
      </div>
    </div>
  );
}
