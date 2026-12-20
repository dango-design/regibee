"use client";

// The map of the party's place, drawn from above at one time of the day
// (src/lib/event-planning-map.ts). The Map view of the Schedule makes it
// something to drag things around on (map.tsx). The day-of sheet shows it as a
// picture.

import type { KeyboardEvent, PointerEvent, ReactNode } from "react";
import { MAP_SIZE, type EventPlan, type MapArea, type MapStop, type MapThing } from "@/lib/event-planning";
import { ROW_OF, areaAt, lookOf, sizeOf, spotAt, thingName, type ThingLook } from "@/lib/event-planning-map";
import { cx } from "@/lib/utils/cx";

/** The map's own colors. They aren't in the theme, since nothing else is a lawn or a table. */
const COLORS =
  "[--map-ground:#f1ebe4] dark:[--map-ground:#120d0c] [--map-in:#fffdf9] dark:[--map-in:#2b2320] [--map-wall:#a89d95] dark:[--map-wall:#7c716b] " +
  "[--map-out:#d5ecd9] dark:[--map-out:#1f3a2c] [--map-hedge:#9cc7a6] dark:[--map-hedge:#3f6a52] [--map-paved:#e4deda] dark:[--map-paved:#37302d] " +
  "[--map-ink:#231b18] dark:[--map-ink:#fdfaf6] [--map-line:#5e5652] dark:[--map-line:#b3aaa4] [--map-paper:#ffffff] dark:[--map-paper:#1d1614] " +
  "[--map-wood:#ecd0a6] dark:[--map-wood:#b08c60] [--map-edge:#b98f5c] dark:[--map-edge:#7a5d3b] [--map-chair:#2e7387] dark:[--map-chair:#7cc3d1] " +
  "[--map-coral:#d73434] dark:[--map-coral:#ff8c86]";

/** The map prints light from a page in dark mode too. Goes in the day-of sheet's print styles. */
export const MAP_IN_PRINT =
  "[data-venue-map] { --map-ink: #231b18 !important; --map-line: #5e5652 !important; --map-paper: #fff !important; --map-wood: #ecd0a6 !important; --map-edge: #b98f5c !important; --map-chair: #2e7387 !important; --map-coral: #d73434 !important; }";

const INK = "var(--map-ink)";
const LINE = "var(--map-line)";
const PAPER = "var(--map-paper)";
const WOOD = "var(--map-wood)";
const EDGE = "var(--map-edge)";
const CHAIR = "var(--map-chair)";
const CORAL = "var(--map-coral)";
const SUN = "#f2d51c";
const [SAGE, CREAM, RUST, PINK, SKY] = ["#8fa98f", "#f3ead8", "#c8743c", "#f9b8b9", "#8cc7c4"];

// ── Pictures ─────────────────────────────────────────────────
// Each is drawn around 0,0 in the map's units.

const Box = ({ x, y, w, h, fill, edge, r = 0.3 }: { x: number; y: number; w: number; h: number; fill: string; edge?: string; r?: number }) => (
  <rect x={x} y={y} width={w} height={h} rx={r} fill={fill} stroke={edge} strokeWidth={edge && 0.14} />
);
const Dot = ({ x = 0, y = 0, r, fill, edge }: { x?: number; y?: number; r: number; fill: string; edge?: string }) => (
  <circle cx={x} cy={y} r={r} fill={fill} stroke={edge} strokeWidth={edge && 0.14} />
);
const Top = ({ w, h }: { w: number; h: number }) => <Box x={-w / 2} y={-h / 2} w={w} h={h} fill={WOOD} edge={EDGE} />;

/** One chair, with its back at the top or the bottom. */
const Chair = ({ x, y, back }: { x: number; y: number; back: "top" | "bottom" }) => (
  <>
    <Box x={x - 0.6} y={y - 0.55} w={1.2} h={1.1} fill={CHAIR} />
    <Box x={x - 0.6} y={back === "top" ? y - 0.75 : y + 0.45} w={1.2} h={0.3} fill={INK} r={0.14} />
  </>
);

function Chairs({ count, set }: { count: number; set: MapStop["set"] }) {
  if (set === "stack") return [0, 0.25, 0.5].map((at) => <Box key={at} x={at - 1.1} y={at - 1.1} w={1.7} h={1.7} fill={CHAIR} edge={PAPER} />);
  if (set === "table") {
    const top = Math.ceil(count / 2);
    const side = (many: number, y: number, back: "top" | "bottom") =>
      Array.from({ length: many }, (_, i) => <Chair key={`${back}${i}`} x={(i - (many - 1) / 2) * Math.min(1.9, 6 / many)} y={y} back={back} />);
    return [...side(top, -2.05, "top"), ...side(count - top, 2.05, "bottom")];
  }
  const rows = Math.ceil(count / ROW_OF);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / ROW_OF);
    const here = Math.min(count, ROW_OF);
    return <Chair key={i} x={((i % ROW_OF) - (here - 1) / 2) * 1.85} y={(row - (rows - 1) / 2) * 1.9} back="bottom" />;
  });
}

function Picture({ look, count, set }: { look: ThingLook; count: number; set: MapStop["set"] }) {
  switch (look) {
    case "chairs":
      return <Chairs count={count} set={set} />;
    case "table":
      return <Top w={6} h={2.5} />;
    case "canopy":
      return (
        <>
          <rect x={-5} y={-5} width={10} height={10} rx={0.4} fill={PAPER} fillOpacity={0.25} stroke={LINE} strokeWidth={0.13} strokeDasharray=".5 .35" />
          <path d="M-5-5L5 5M5-5L-5 5" stroke={LINE} strokeWidth={0.05} opacity={0.35} />
          {/* A wider edge to get hold of than the one that shows. */}
          <rect x={-5} y={-5} width={10} height={10} fill="none" stroke="transparent" strokeWidth={1} />
        </>
      );
    case "heater":
      return (
        <>
          <Dot r={0.8} fill={PAPER} edge={CORAL} />
          <Dot r={0.45} fill={CORAL} />
        </>
      );
    case "balloons":
      return [-3, -2, -1, 0, 1, 2, 3].map((x, i) => <Dot key={x} x={x * 0.95} y={x * x * 0.11 - 0.4} r={0.6} fill={[SAGE, CREAM, RUST][i % 3]} edge="#0003" />);
    case "garland":
      return (
        <>
          <path d="M-2.5-.4Q0 1 2.5-.4" fill="none" stroke={LINE} strokeWidth={0.12} />
          {[-1.8, -0.6, 0.6, 1.8].map((x) => (
            <path key={x} d={`M${x - 0.4} -.2h.8l-.4 .8z`} fill={RUST} />
          ))}
        </>
      );
    case "cake":
      return (
        <>
          <Dot r={0.9} fill={PAPER} edge={LINE} />
          <Dot r={0.65} fill={PINK} />
          <Dot r={0.2} fill={RUST} />
        </>
      );
    case "drinks":
      return (
        <>
          <Top w={3.8} h={1.8} />
          {[-1.2, 0, 1.2].map((x) => (
            <Dot key={x} x={x} r={0.42} fill="#f6dc5b" edge="#0004" />
          ))}
        </>
      );
    case "plates":
      return (
        <>
          <Dot r={0.9} fill={PAPER} edge={LINE} />
          <Dot r={0.55} fill="none" edge={LINE} />
        </>
      );
    case "prizes":
      return <path d="M0-.85l.26.54.6.07-.45.4.13.6L0 .46l-.54.3.13-.6-.45-.4.6-.07z" fill={SUN} stroke={INK} strokeWidth={0.1} />;
    case "speaker":
      return (
        <>
          <Box x={-0.65} y={-0.85} w={1.3} h={1.7} fill={LINE} />
          <Dot y={0.25} r={0.42} fill={PAPER} />
          <Dot y={-0.5} r={0.18} fill={PAPER} />
        </>
      );
    case "food":
      return (
        <>
          <Top w={5.8} h={2.3} />
          <Dot x={-1.8} r={0.7} fill={PAPER} edge="#0003" />
          <Dot x={-0.1} r={0.7} fill="#b8d8a8" edge="#0003" />
          <Box x={1} y={-0.6} w={1.4} h={1.2} fill={RUST} />
        </>
      );
    case "gifts":
      return (
        <>
          <Top w={4.8} h={2.3} />
          <Box x={-1.9} y={-0.75} w={1.5} h={1.5} fill={PINK} />
          <Box x={-1.25} y={-0.75} w={0.2} h={1.5} fill="#d73434" r={0} />
          <Box x={0.4} y={-0.6} w={1.2} h={1.2} fill={SKY} />
          <Box x={0.9} y={-0.6} w={0.2} h={1.2} fill="#004659" r={0} />
        </>
      );
    case "games":
      return <circle r={3.8} fill={SUN} fillOpacity={0.18} stroke={SUN} strokeWidth={0.25} strokeDasharray=".8 .5" />;
    case "photo":
      return (
        <>
          <Box x={-2.4} y={-0.9} w={4.8} h={0.5} fill={SAGE} />
          <Box x={-0.6} y={-0.1} w={1.2} h={0.8} fill={LINE} />
          <Dot y={0.3} r={0.25} fill={PAPER} />
        </>
      );
    case "coats":
      return (
        <>
          <Box x={-1.9} y={-0.15} w={3.8} h={0.3} fill={EDGE} />
          {[CHAIR, RUST, SAGE, LINE].map((fill, i) => (
            <Box key={fill} x={i * 0.9 - 1.7} y={-0.55} w={0.7} h={1.1} fill={fill} />
          ))}
        </>
      );
    case "trash":
      return (
        <>
          <Box x={-0.8} y={-0.8} w={1.6} h={1.6} fill={LINE} />
          <Dot r={0.45} fill={INK} />
        </>
      );
    case "cooler":
      return (
        <>
          <Box x={-1.3} y={-0.8} w={2.6} h={1.6} fill={SKY} edge={LINE} />
          <Box x={-1.3} y={-0.2} w={2.6} h={0.4} fill={PAPER} r={0} />
        </>
      );
    case "grill":
      return (
        <>
          <Box x={-1.2} y={-0.9} w={2.4} h={1.8} fill={INK} r={0.5} />
          {[-0.6, 0, 0.6].map((x) => (
            <Box key={x} x={x - 0.1} y={-0.6} w={0.2} h={1.2} fill={CORAL} r={0.1} />
          ))}
        </>
      );
    default:
      return (
        <>
          <Box x={-1.15} y={-1.15} w={2.3} h={2.3} fill={CREAM} edge={EDGE} />
          <path d="M-1.15 0h2.3" stroke={EDGE} strokeWidth={0.14} />
        </>
      );
  }
}

/** A thing's picture on its own, for a list or a button. */
export function ThingIcon({ look, className }: { look: ThingLook; className?: string }) {
  // One chair says "chairs" better than a row of them at this size.
  const [w, h] = look === "chairs" ? [1.6, 1.8] : sizeOf(look, null, null);
  const side = Math.max(w, h) + 0.3;
  return (
    <svg aria-hidden="true" viewBox={`${-side / 2} ${-side / 2} ${side} ${side}`} className={cx("size-6 shrink-0", COLORS, className)}>
      {look === "chairs" ? <Chair x={0} y={0} back="bottom" /> : <Picture look={look} count={1} set={null} />}
      {/* A canopy's thin edge would be lost this small. */}
      {look === "canopy" && <path d="M-4.6-4.6h9.2v9.2h-9.2zl9.2 9.2m0-9.2l-9.2 9.2" fill="none" stroke={LINE} strokeWidth={0.6} />}
    </svg>
  );
}

const AREA_FILL: Record<MapArea["kind"], string> = { in: "var(--map-in)", out: "var(--map-out)", paved: "var(--map-paved)" };

/** A ready-made shape, small. */
export function ShapePicture({ areas }: { areas: Omit<MapArea, "id">[] }) {
  return (
    <svg aria-hidden="true" viewBox={`0 0 ${MAP_SIZE.w} ${MAP_SIZE.h}`} className={cx("block w-full rounded-md bg-(--map-ground)", COLORS)}>
      {areas.map((a) => (
        <rect key={a.name} x={a.x} y={a.y} width={a.w} height={a.h} rx={1} fill={AREA_FILL[a.kind]} stroke={a.kind === "in" ? "var(--map-wall)" : undefined} strokeWidth={0.6} />
      ))}
    </svg>
  );
}

// ── The map ──────────────────────────────────────────────────

/** What's on top of what. A cake sits on a table, and a canopy covers both. */
const LAYER: Partial<Record<ThingLook, string>> = { games: "z-1", chairs: "z-2", table: "z-3", canopy: "z-6", cake: "z-5", prizes: "z-5", plates: "z-5" };
/** Things there are many of, or that anyone can tell. Their names show once one is pointed at or picked. */
const NAMELESS: ThingLook[] = ["table", "chairs", "heater"];

const across = (units: number) => `${(units / MAP_SIZE.w) * 100}%`;
const down = (units: number) => `${(units / MAP_SIZE.h) * 100}%`;

/** What's on the map that someone has the mouse or a finger on. */
export interface MapPart {
  kind: "thing" | "area" | "corner";
  id: string;
}

export interface MapHandlers {
  onPress: (part: MapPart, event: PointerEvent) => void;
  onPick: (part: MapPart | null) => void;
  onKey: (id: string, event: KeyboardEvent) => void;
}

export function VenueBoard({
  plan,
  times,
  index,
  picked = null,
  here = null,
  inUse = [],
  still = false,
  handlers,
  className,
  children,
}: {
  plan: EventPlan;
  times: string[];
  index: number;
  /** The id of the thing or area that's picked. */
  picked?: string | null;
  /** Where this time happens, and what it's called. */
  here?: { areaId: string; label: string } | null;
  /** The supplies this time uses, which stand out. */
  inUse?: string[];
  /** While something is dragged, nothing else glides. */
  still?: boolean;
  /** Without them it's only a picture. */
  handlers?: MapHandlers;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      data-venue-map
      onClick={handlers && ((e) => e.target === e.currentTarget && handlers.onPick(null))}
      style={{ aspectRatio: `${MAP_SIZE.w} / ${MAP_SIZE.h}` }}
      className={cx("relative isolate w-full overflow-clip rounded-xl bg-(--map-ground) text-[0.8125rem] select-none", COLORS, className)}
    >
      {plan.areas.map((area) => (
        <Area key={area.id} area={area} picked={picked === area.id} here={here?.areaId === area.id ? here.label : null} handlers={handlers} />
      ))}
      {plan.things.map((thing) => (
        <Thing
          key={thing.id}
          plan={plan}
          thing={thing}
          spot={spotAt(thing, times, index)}
          picked={picked === thing.id}
          inUse={thing.supplyId !== null && inUse.includes(thing.supplyId)}
          still={still}
          handlers={handlers}
        />
      ))}
      {children}
    </div>
  );
}

function Area({ area, picked, here, handlers }: { area: MapArea; picked: boolean; here: string | null; handlers?: MapHandlers }) {
  const name = (
    <>
      {area.name}
      {here && <span className="ml-1.5 font-normal">{here}</span>}
    </>
  );
  const nameClass = cx(
    "absolute top-0.5 left-0.5 max-w-[calc(100%-0.25rem)] truncate rounded-md px-1.5 py-0.5 text-left font-semibold",
    here ? "bg-sunshine-200 text-gray-900" : "text-secondary",
  );
  return (
    <div
      onClick={handlers && (() => handlers.onPick({ kind: "area", id: area.id }))}
      style={{ left: across(area.x), top: down(area.y), width: across(area.w), height: down(area.h), background: AREA_FILL[area.kind] }}
      className={cx(
        "group/area absolute",
        area.kind === "in" && "rounded-sm border-2 border-(--map-wall)",
        area.kind === "out" && "rounded-xl border-2 border-dashed border-(--map-hedge)",
        area.kind === "paved" && "rounded-lg print:border print:border-dotted",
        here && "ring-2 ring-sunshine-400",
        picked && "outline-2 outline-offset-1 outline-focus-ring",
      )}
    >
      {handlers ? (
        <button
          type="button"
          aria-pressed={picked}
          onPointerDown={(e) => handlers.onPress({ kind: "area", id: area.id }, e)}
          className={cx(nameClass, "cursor-grab touch-none outline-focus-ring hover:bg-black/5 focus-visible:outline-2 dark:hover:bg-white/10", here && "hover:bg-sunshine-200 dark:hover:bg-sunshine-200")}
        >
          {name}
        </button>
      ) : (
        <span className={nameClass}>{name}</span>
      )}
      {handlers && (
        // Only for a mouse or a finger. The picked area can also be changed with its buttons under the map.
        <span
          aria-hidden="true"
          onPointerDown={(e) => handlers.onPress({ kind: "corner", id: area.id }, e)}
          className={cx(
            "absolute -right-1 -bottom-1 z-1 size-7 cursor-nwse-resize touch-none after:absolute after:right-0 after:bottom-0 after:size-3.5 after:rounded-sm after:border-2 after:border-(--map-paper) after:bg-focus-ring",
            picked ? "block" : "hidden group-hover/area:block",
          )}
        />
      )}
    </div>
  );
}

function Thing({
  plan,
  thing,
  spot,
  picked,
  inUse,
  still,
  handlers,
}: {
  plan: EventPlan;
  thing: MapThing;
  /** Null while it isn't out. */
  spot: MapStop | null;
  picked: boolean;
  inUse: boolean;
  still: boolean;
  handlers?: MapHandlers;
}) {
  // One that isn't out stays on the page, unseen, so it fades in and out where it was.
  const at = spot ?? thing.stops.find((stop) => !stop.away) ?? thing.stops[0];
  if (!spot && !handlers) return null;
  const name = thingName(thing, plan.supplies);
  const look = lookOf(name);
  const count = thing.count ?? 6;
  const [w, h] = sizeOf(look, count, at.set);
  const onSide = at.turn % 180 !== 0;
  const quiet = NAMELESS.includes(look);
  const body = (
    <>
      {/* The picture keeps its own shape inside a box that's as wide and tall as it is once turned. */}
      <svg
        aria-hidden="true"
        viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`}
        style={{
          width: onSide ? `${(w / h) * 100}%` : "100%",
          height: onSide ? `${(h / w) * 100}%` : "100%",
          transform: `translate(-50%, -50%) rotate(${at.turn}deg)`,
        }}
        className={cx("absolute top-1/2 left-1/2 max-w-none overflow-visible", inUse && "drop-shadow-[0_0_3px_var(--color-sunshine-400)]")}
      >
        <Picture look={look} count={count} set={at.set} />
      </svg>
      <span
        aria-hidden="true"
        className={cx(
          "pointer-events-none absolute left-1/2 max-w-[11em] -translate-x-1/2 truncate rounded px-1 leading-tight font-medium whitespace-nowrap text-secondary",
          look === "canopy" ? "bottom-0.5" : "top-full",
          quiet && !picked && "hidden group-hover/thing:block group-focus-visible/thing:block",
          (quiet || picked) && "z-10 bg-primary shadow-xs",
        )}
      >
        {name}
        {look === "chairs" && ` (${count})`}
      </span>
    </>
  );
  const style = { left: across(at.x), top: down(at.y), width: across(onSide ? h : w), height: down(onSide ? w : h) };
  const where = cx("group/thing absolute -translate-x-1/2 -translate-y-1/2", LAYER[look] ?? "z-4");
  if (!handlers) {
    return (
      <span style={style} className={where}>
        {body}
      </span>
    );
  }
  return (
    <button
      type="button"
      aria-label={[name, look === "chairs" && `${count}`, spot && (areaAt(plan.areas, at.x, at.y)?.name ?? "Outside")].filter(Boolean).join(", ")}
      aria-pressed={picked}
      disabled={!spot}
      style={style}
      onPointerDown={(e) => handlers.onPress({ kind: "thing", id: thing.id }, e)}
      onClick={() => handlers.onPick({ kind: "thing", id: thing.id })}
      onKeyDown={(e) => handlers.onKey(thing.id, e)}
      className={cx(
        where,
        "cursor-grab touch-none rounded-md outline-focus-ring focus-visible:outline-2 focus-visible:outline-offset-2",
        // A small thing is still easy to hit.
        "before:absolute before:top-1/2 before:left-1/2 before:size-full before:min-h-8 before:min-w-8 before:-translate-1/2",
        // What's under a canopy can be picked. The canopy itself is, by its edge and its name.
        look === "canopy" && "pointer-events-none before:hidden [&_rect]:[pointer-events:stroke] [&>span]:pointer-events-auto",
        picked && "outline-2 outline-offset-4",
        // Chairs around a table stay under it, or they'd be in the way of dragging the table.
        picked && at.set !== "table" && "z-10!",
        !still && "transition-[left,top,opacity,visibility] duration-600 ease-in-out motion-reduce:transition-none",
        !spot && "invisible opacity-0",
      )}
    >
      {body}
    </button>
  );
}
