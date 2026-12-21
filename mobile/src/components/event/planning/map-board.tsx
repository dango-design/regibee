// The map of the party's place, drawn from above at one time of the day
// (@shared/event-planning-map). The website's is VenueBoard in
// src/components/event-planning/map-board.tsx, drawn in SVG. The app has no SVG
// package, so this draws the same pictures with plain views: boxes, rounded
// boxes and circles. The star, the bunting and the canopy's lines are simpler
// than the website's.
//
// Without `handlers` it's only a picture, as on the day-of sheet. With them,
// the Map part of the Schedule (map.tsx) makes it something to drag things
// around on. A drag is reported as it goes and once when it's let go, in the
// map's units, so the map can save it as one change.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Pressable, StyleSheet, View, type AccessibilityActionEvent } from "react-native";
import { GestureDetector, usePanGesture, type PanGestureActiveEvent } from "react-native-gesture-handler";

import { MAP_SIZE, type EventPlan, type MapArea, type MapStop, type MapThing } from "@shared/event-planning";
import { ROW_OF, areaAt, lookOf, sizeOf, spotAt, thingName, type ThingLook } from "@shared/event-planning-map";

import { useMotionSetting } from "@/components/invitation/scene";
import { haptic, Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";

// ── Colors ───────────────────────────────────────────────────

/** The map's own colors, the website's light and dark pairs. Nothing else in the app is a lawn or a table. */
export interface MapColors {
  ground: string;
  in: string;
  wall: string;
  out: string;
  hedge: string;
  paved: string;
  ink: string;
  line: string;
  paper: string;
  wood: string;
  edge: string;
  chair: string;
  coral: string;
}

const LIGHT: MapColors = {
  ground: "#f1ebe4",
  in: "#fffdf9",
  wall: "#a89d95",
  out: "#d5ecd9",
  hedge: "#9cc7a6",
  paved: "#e4deda",
  ink: "#231b18",
  line: "#5e5652",
  paper: "#ffffff",
  wood: "#ecd0a6",
  edge: "#b98f5c",
  chair: "#2e7387",
  coral: "#d73434",
};

const DARK: MapColors = {
  ground: "#120d0c",
  in: "#2b2320",
  wall: "#7c716b",
  out: "#1f3a2c",
  hedge: "#3f6a52",
  paved: "#37302d",
  ink: "#fdfaf6",
  line: "#b3aaa4",
  paper: "#1d1614",
  wood: "#b08c60",
  edge: "#7a5d3b",
  chair: "#7cc3d1",
  coral: "#ff8c86",
};

export function useMapColors(): MapColors {
  return useTheme().dark ? DARK : LIGHT;
}

const SUN = "#f2d51c";
const [SAGE, CREAM, RUST, PINK, SKY] = ["#8fa98f", "#f3ead8", "#c8743c", "#f9b8b9", "#8cc7c4"];
/** The yellow of "this time happens here", and of supplies the picked time uses. */
const SUNSHINE = "#fac515";
const SUNSHINE_SOFT = "#feee95";

const areaFill = (c: MapColors, kind: MapArea["kind"]) => ({ in: c.in, out: c.out, paved: c.paved })[kind];

// ── Pictures ─────────────────────────────────────────────────
// Each is drawn around a point, in the map's units. `u` is how many points one unit is.

interface Pen {
  u: number;
  c: MapColors;
}

/** How thick a drawn line is: the website's, but never thinner than a hairline. */
const stroke = (pen: Pen, units: number) => Math.max(units * pen.u, StyleSheet.hairlineWidth);

function Box({ pen, x, y, w, h, fill, edge, r = 0.3, opacity }: { pen: Pen; x: number; y: number; w: number; h: number; fill: string; edge?: string; r?: number; opacity?: number }) {
  const { u } = pen;
  return (
    <View
      style={{
        position: "absolute",
        left: x * u,
        top: y * u,
        width: w * u,
        height: h * u,
        borderRadius: r * u,
        backgroundColor: fill,
        borderColor: edge,
        borderWidth: edge ? stroke(pen, 0.14) : 0,
        opacity,
      }}
    />
  );
}

function Dot({ pen, x = 0, y = 0, r, fill, edge }: { pen: Pen; x?: number; y?: number; r: number; fill: string; edge?: string }) {
  return <Box pen={pen} x={x - r} y={y - r} w={r * 2} h={r * 2} r={r} fill={fill} edge={edge} />;
}

/** A straight line through a point, turned by `angle` degrees. */
function Line({ pen, x = 0, y = 0, length, thick, color, angle = 0, opacity }: { pen: Pen; x?: number; y?: number; length: number; thick: number; color: string; angle?: number; opacity?: number }) {
  const { u } = pen;
  const height = stroke(pen, thick);
  return (
    <View
      style={{
        position: "absolute",
        left: (x - length / 2) * u,
        top: y * u - height / 2,
        width: length * u,
        height,
        backgroundColor: color,
        opacity,
        transform: [{ rotate: `${angle}deg` }],
      }}
    />
  );
}

/** A small flag hanging down, for bunting. */
function Pennant({ pen, x, y, color }: { pen: Pen; x: number; y: number; color: string }) {
  const { u } = pen;
  return (
    <View
      style={{
        position: "absolute",
        left: (x - 0.4) * u,
        top: y * u,
        width: 0,
        height: 0,
        borderLeftWidth: 0.4 * u,
        borderRightWidth: 0.4 * u,
        borderTopWidth: 0.8 * u,
        borderLeftColor: "transparent",
        borderRightColor: "transparent",
        borderTopColor: color,
      }}
    />
  );
}

const Top = ({ pen, w, h }: { pen: Pen; w: number; h: number }) => <Box pen={pen} x={-w / 2} y={-h / 2} w={w} h={h} fill={pen.c.wood} edge={pen.c.edge} />;

/** One chair, with its back at the top or the bottom. */
const Chair = ({ pen, x, y, back }: { pen: Pen; x: number; y: number; back: "top" | "bottom" }) => (
  <>
    <Box pen={pen} x={x - 0.6} y={y - 0.55} w={1.2} h={1.1} fill={pen.c.chair} />
    <Box pen={pen} x={x - 0.6} y={back === "top" ? y - 0.75 : y + 0.45} w={1.2} h={0.3} fill={pen.c.ink} r={0.14} />
  </>
);

function Chairs({ pen, count, set }: { pen: Pen; count: number; set: MapStop["set"] }) {
  if (set === "stack") return [0, 0.25, 0.5].map((at) => <Box key={at} pen={pen} x={at - 1.1} y={at - 1.1} w={1.7} h={1.7} fill={pen.c.chair} edge={pen.c.paper} />);
  if (set === "table") {
    const top = Math.ceil(count / 2);
    const side = (many: number, y: number, back: "top" | "bottom") =>
      Array.from({ length: many }, (_, i) => <Chair key={`${back}${i}`} pen={pen} x={(i - (many - 1) / 2) * Math.min(1.9, 6 / many)} y={y} back={back} />);
    return [...side(top, -2.05, "top"), ...side(count - top, 2.05, "bottom")];
  }
  const rows = Math.ceil(count / ROW_OF);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / ROW_OF);
    const here = Math.min(count, ROW_OF);
    return <Chair key={i} pen={pen} x={((i % ROW_OF) - (here - 1) / 2) * 1.85} y={(row - (rows - 1) / 2) * 1.9} back="bottom" />;
  });
}

function Picture({ pen, look, count, set }: { pen: Pen; look: ThingLook; count: number; set: MapStop["set"] }) {
  const { c } = pen;
  switch (look) {
    case "chairs":
      return <Chairs pen={pen} count={count} set={set} />;
    case "table":
      return <Top pen={pen} w={6} h={2.5} />;
    case "canopy":
      return (
        <>
          <Box pen={pen} x={-5} y={-5} w={10} h={10} r={0.4} fill={c.paper} opacity={0.25} />
          <View
            style={{
              position: "absolute",
              left: -5 * pen.u,
              top: -5 * pen.u,
              width: 10 * pen.u,
              height: 10 * pen.u,
              borderRadius: 0.4 * pen.u,
              borderWidth: stroke(pen, 0.13),
              borderStyle: "dashed",
              borderColor: c.line,
            }}
          />
          <Line pen={pen} length={14.14} thick={0.05} color={c.line} angle={45} opacity={0.35} />
          <Line pen={pen} length={14.14} thick={0.05} color={c.line} angle={-45} opacity={0.35} />
        </>
      );
    case "heater":
      return (
        <>
          <Dot pen={pen} r={0.8} fill={c.paper} edge={c.coral} />
          <Dot pen={pen} r={0.45} fill={c.coral} />
        </>
      );
    case "balloons":
      return [-3, -2, -1, 0, 1, 2, 3].map((x, i) => <Dot key={x} pen={pen} x={x * 0.95} y={x * x * 0.11 - 0.4} r={0.6} fill={[SAGE, CREAM, RUST][i % 3]} edge="#00000033" />);
    case "garland":
      // A string with flags hanging from it.
      return (
        <>
          <Line pen={pen} y={-0.2} length={5} thick={0.12} color={c.line} />
          {[-1.8, -0.6, 0.6, 1.8].map((x) => (
            <Pennant key={x} pen={pen} x={x} y={-0.2} color={RUST} />
          ))}
        </>
      );
    case "cake":
      return (
        <>
          <Dot pen={pen} r={0.9} fill={c.paper} edge={c.line} />
          <Dot pen={pen} r={0.65} fill={PINK} />
          <Dot pen={pen} r={0.2} fill={RUST} />
        </>
      );
    case "drinks":
      return (
        <>
          <Top pen={pen} w={3.8} h={1.8} />
          {[-1.2, 0, 1.2].map((x) => (
            <Dot key={x} pen={pen} x={x} r={0.42} fill="#f6dc5b" edge="#00000044" />
          ))}
        </>
      );
    case "plates":
      return (
        <>
          <Dot pen={pen} r={0.9} fill={c.paper} edge={c.line} />
          <Dot pen={pen} r={0.55} fill="transparent" edge={c.line} />
        </>
      );
    case "prizes":
      // A star: two squares, one turned.
      return (
        <>
          <View style={[prizeStyle(pen), { transform: [{ rotate: "45deg" }] }]} />
          <View style={prizeStyle(pen)} />
        </>
      );
    case "speaker":
      return (
        <>
          <Box pen={pen} x={-0.65} y={-0.85} w={1.3} h={1.7} fill={c.line} />
          <Dot pen={pen} y={0.25} r={0.42} fill={c.paper} />
          <Dot pen={pen} y={-0.5} r={0.18} fill={c.paper} />
        </>
      );
    case "food":
      return (
        <>
          <Top pen={pen} w={5.8} h={2.3} />
          <Dot pen={pen} x={-1.8} r={0.7} fill={c.paper} edge="#00000033" />
          <Dot pen={pen} x={-0.1} r={0.7} fill="#b8d8a8" edge="#00000033" />
          <Box pen={pen} x={1} y={-0.6} w={1.4} h={1.2} fill={RUST} />
        </>
      );
    case "gifts":
      return (
        <>
          <Top pen={pen} w={4.8} h={2.3} />
          <Box pen={pen} x={-1.9} y={-0.75} w={1.5} h={1.5} fill={PINK} />
          <Box pen={pen} x={-1.25} y={-0.75} w={0.2} h={1.5} fill="#d73434" r={0} />
          <Box pen={pen} x={0.4} y={-0.6} w={1.2} h={1.2} fill={SKY} />
          <Box pen={pen} x={0.9} y={-0.6} w={0.2} h={1.2} fill="#004659" r={0} />
        </>
      );
    case "games":
      return (
        <View
          style={{
            position: "absolute",
            left: -3.8 * pen.u,
            top: -3.8 * pen.u,
            width: 7.6 * pen.u,
            height: 7.6 * pen.u,
            borderRadius: 3.8 * pen.u,
            backgroundColor: "rgba(242, 213, 28, 0.18)",
            borderWidth: stroke(pen, 0.25),
            borderStyle: "dashed",
            borderColor: SUN,
          }}
        />
      );
    case "photo":
      return (
        <>
          <Box pen={pen} x={-2.4} y={-0.9} w={4.8} h={0.5} fill={SAGE} />
          <Box pen={pen} x={-0.6} y={-0.1} w={1.2} h={0.8} fill={c.line} />
          <Dot pen={pen} y={0.3} r={0.25} fill={c.paper} />
        </>
      );
    case "coats":
      return (
        <>
          <Box pen={pen} x={-1.9} y={-0.15} w={3.8} h={0.3} fill={c.edge} />
          {[c.chair, RUST, SAGE, c.line].map((fill, i) => (
            <Box key={i} pen={pen} x={i * 0.9 - 1.7} y={-0.55} w={0.7} h={1.1} fill={fill} />
          ))}
        </>
      );
    case "trash":
      return (
        <>
          <Box pen={pen} x={-0.8} y={-0.8} w={1.6} h={1.6} fill={c.line} />
          <Dot pen={pen} r={0.45} fill={c.ink} />
        </>
      );
    case "cooler":
      return (
        <>
          <Box pen={pen} x={-1.3} y={-0.8} w={2.6} h={1.6} fill={SKY} edge={c.line} />
          <Box pen={pen} x={-1.3} y={-0.2} w={2.6} h={0.4} fill={c.paper} r={0} />
        </>
      );
    case "grill":
      return (
        <>
          <Box pen={pen} x={-1.2} y={-0.9} w={2.4} h={1.8} fill={c.ink} r={0.5} />
          {[-0.6, 0, 0.6].map((x) => (
            <Box key={x} pen={pen} x={x - 0.1} y={-0.6} w={0.2} h={1.2} fill={c.coral} r={0.1} />
          ))}
        </>
      );
    default:
      return (
        <>
          <Box pen={pen} x={-1.15} y={-1.15} w={2.3} h={2.3} fill={CREAM} edge={c.edge} />
          <Line pen={pen} length={2.3} thick={0.14} color={c.edge} />
        </>
      );
  }
}

const prizeStyle = ({ u }: Pen) => ({ position: "absolute" as const, left: -0.6 * u, top: -0.6 * u, width: 1.2 * u, height: 1.2 * u, backgroundColor: SUN, borderRadius: 0.1 * u });

/** A point with a picture drawn around it, turned. */
function Origin({ turn = 0, children }: { turn?: number; children: ReactNode }) {
  return <View pointerEvents="none" style={{ position: "absolute", left: "50%", top: "50%", width: 0, height: 0, transform: [{ rotate: `${turn}deg` }] }}>{children}</View>;
}

/** A thing's picture on its own, for a list or a button. */
export function ThingIcon({ look, size = 24 }: { look: ThingLook; size?: number }) {
  const c = useMapColors();
  // One chair says "chairs" better than a row of them at this size.
  const [w, h] = look === "chairs" ? [1.6, 1.8] : sizeOf(look, null, null);
  const pen = { u: size / (Math.max(w, h) + 0.3), c };
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
      <Origin>
        {look === "chairs" ? (
          <Chair pen={pen} x={0} y={0} back="bottom" />
        ) : look === "canopy" ? (
          // A canopy's thin edge would be lost this small.
          <>
            <View style={{ position: "absolute", left: -4.6 * pen.u, top: -4.6 * pen.u, width: 9.2 * pen.u, height: 9.2 * pen.u, borderWidth: 0.6 * pen.u, borderColor: c.line }} />
            <Line pen={pen} length={13} thick={0.6} color={c.line} angle={45} />
            <Line pen={pen} length={13} thick={0.6} color={c.line} angle={-45} />
          </>
        ) : (
          <Picture pen={pen} look={look} count={1} set={null} />
        )}
      </Origin>
    </View>
  );
}

const across = (units: number) => `${(units / MAP_SIZE.w) * 100}%` as const;
const down = (units: number) => `${(units / MAP_SIZE.h) * 100}%` as const;

/** A ready-made shape, small. */
export function ShapePicture({ areas }: { areas: Omit<MapArea, "id">[] }) {
  const c = useMapColors();
  return (
    <View style={{ width: "100%", aspectRatio: MAP_SIZE.w / MAP_SIZE.h, borderRadius: 6, overflow: "hidden", backgroundColor: c.ground }}>
      {areas.map((a) => (
        <View
          key={a.name}
          style={{
            position: "absolute",
            left: across(a.x),
            top: down(a.y),
            width: across(a.w),
            height: down(a.h),
            borderRadius: 3,
            backgroundColor: areaFill(c, a.kind),
            borderWidth: a.kind === "in" ? 1.5 : 0,
            borderColor: c.wall,
          }}
        />
      ))}
    </View>
  );
}

// ── The map ──────────────────────────────────────────────────

/** What's on top of what. A cake sits on a table. The canopy and the games' circle lie under the rest, so what's under them can be tapped. */
const LAYER: Partial<Record<ThingLook, number>> = { games: 1, canopy: 1, chairs: 2, table: 3, cake: 5, prizes: 5, plates: 5 };
/** Things there are many of, or that anyone can tell. Their names show once one is picked. */
const NAMELESS: ThingLook[] = ["table", "chairs", "heater"];
/** The smallest a thing is to a finger, in points. */
const TOUCH = 36;
/** How long a thing takes to glide to where it is at the next time. */
const GLIDE_MS = 600;

/** What's on the map that a finger is on. */
export interface MapPart {
  kind: "thing" | "area" | "corner";
  id: string;
}

export interface MapHandlers {
  /** While a finger drags, how far it has gone, in the map's units. */
  onDrag: (part: MapPart, dx: number, dy: number) => void;
  /** Once it's let go. */
  onDrop: (part: MapPart, dx: number, dy: number) => void;
  /** A drag the phone called off, such as for a call coming in. */
  onCancel: () => void;
  /** A tap. Null is a tap on the ground. */
  onPick: (part: MapPart | null) => void;
  /** A step one way, from VoiceOver's or TalkBack's actions. */
  onNudge: (part: MapPart, dx: number, dy: number) => void;
}

/**
 * The map at one time of the day. It fills its parent's width. Without
 * `handlers` it's only a picture, with nothing to tap.
 */
export function VenueBoard({
  plan,
  times,
  index,
  picked = null,
  here = null,
  inUse = [],
  still = false,
  handlers,
  label = "Map",
  overlay,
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
  /** While something is dragged, nothing glides. */
  still?: boolean;
  /** Without them it's only a picture. */
  handlers?: MapHandlers;
  /** What a screen reader calls the map. */
  label?: string;
  /** Drawn over the map, given how many points one unit is. */
  overlay?: (unit: number) => ReactNode;
}) {
  const c = useMapColors();
  const [width, setWidth] = useState(0);
  const pen = { u: width / MAP_SIZE.w, c };
  return (
    <View
      accessibilityLabel={label}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ width: "100%", aspectRatio: MAP_SIZE.w / MAP_SIZE.h, borderRadius: 12, overflow: "hidden", backgroundColor: c.ground }}
    >
      {/* A tap on the ground picks nothing. */}
      {handlers ? <Pressable accessible={false} importantForAccessibility="no" onPress={() => handlers.onPick(null)} style={StyleSheet.absoluteFill} /> : null}
      {width > 0 ? (
        <>
          {plan.areas.map((area) => (
            <Area key={area.id} area={area} pen={pen} picked={picked === area.id} here={here?.areaId === area.id ? here.label : null} handlers={handlers} />
          ))}
          {plan.things.map((thing) => (
            <Thing
              key={thing.id}
              plan={plan}
              thing={thing}
              pen={pen}
              spot={spotAt(thing, times, index)}
              picked={picked === thing.id}
              inUse={thing.supplyId !== null && inUse.includes(thing.supplyId)}
              still={still}
              handlers={handlers}
            />
          ))}
          {overlay ? (
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 7 }]}>
              {overlay(pen.u)}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const MOVES = [
  { name: "left", label: "Move left", step: [-1, 0] },
  { name: "right", label: "Move right", step: [1, 0] },
  { name: "up", label: "Move up", step: [0, -1] },
  { name: "down", label: "Move down", step: [0, 1] },
] as const;

/** Screen reader actions that move a part a step, as the arrow keys do on the website. */
function moveActions(part: MapPart, handlers: MapHandlers) {
  return {
    accessibilityActions: MOVES.map(({ name, label }) => ({ name, label })),
    onAccessibilityAction: (e: AccessibilityActionEvent) => {
      const move = MOVES.find((m) => m.name === e.nativeEvent.actionName);
      if (move) handlers.onNudge(part, move.step[0], move.step[1]);
    },
  };
}

/**
 * Lets a finger drag what's inside it. A drag starts once the finger has moved
 * a few points, so a tap still taps. It reports in the map's units.
 */
function Draggable({ part, unit, handlers, slop = 0, children }: { part: MapPart; unit: number; handlers: MapHandlers; slop?: number; children: ReactNode }) {
  // The gesture is made once. What it calls is read when it calls, so it's always the newest.
  const latest = useRef({ part, unit, handlers });
  useEffect(() => {
    latest.current = { part, unit, handlers };
  });
  const config = useMemo(() => {
    const moved = (e: PanGestureActiveEvent): [MapPart, number, number] => {
      const now = latest.current;
      return [now.part, e.translationX / now.unit, e.translationY / now.unit];
    };
    return {
      // Plain JavaScript: each step changes what the page shows, like the website's drag.
      disableReanimated: true,
      runOnJS: true,
      minDistance: 4,
      hitSlop: slop,
      onActivate: () => haptic(),
      onUpdate: (e: PanGestureActiveEvent) => latest.current.handlers.onDrag(...moved(e)),
      onDeactivate: (e: PanGestureActiveEvent & { canceled: boolean }) => {
        if (e.canceled) latest.current.handlers.onCancel();
        else latest.current.handlers.onDrop(...moved(e));
      },
    };
  }, [slop]);
  const pan = usePanGesture(config);
  return <GestureDetector gesture={pan}>{children}</GestureDetector>;
}

function Area({ area, pen, picked, here, handlers }: { area: MapArea; pen: Pen; picked: boolean; here: string | null; handlers?: MapHandlers }) {
  const theme = useTheme();
  const { c } = pen;
  const part = { kind: "area" as const, id: area.id };
  const name = (
    <Text numberOfLines={1} style={[styles.areaName, { color: here ? "#231b18" : theme.textSecondary, backgroundColor: here ? SUNSHINE_SOFT : "transparent" }]}>
      {area.name}
      {here ? <Text style={{ fontWeight: "400", color: "#231b18" }}>{`  ${here}`}</Text> : null}
    </Text>
  );
  return (
    <View
      style={{
        position: "absolute",
        left: across(area.x),
        top: down(area.y),
        width: across(area.w),
        height: down(area.h),
        backgroundColor: areaFill(c, area.kind),
        borderRadius: area.kind === "in" ? 3 : area.kind === "out" ? 10 : 8,
        borderWidth: area.kind === "paved" ? 0 : 2,
        borderStyle: area.kind === "out" ? "dashed" : "solid",
        borderColor: area.kind === "in" ? c.wall : c.hedge,
      }}
    >
      {handlers ? (
        <>
          {/* Its name below is the button a screen reader finds. */}
          <Pressable accessible={false} importantForAccessibility="no" onPress={() => handlers.onPick(part)} style={StyleSheet.absoluteFill} />
          <View style={styles.areaNameBox}>
            <Draggable part={part} unit={pen.u} handlers={handlers} slop={8}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={here ? `${area.name}, ${here}` : area.name}
                accessibilityHint="Drag to move the area"
                accessibilityState={{ selected: picked }}
                {...moveActions(part, handlers)}
                onPress={() => handlers.onPick(part)}
                hitSlop={8}
                style={{ maxWidth: "100%", flexShrink: 1 }}
              >
                {name}
              </Pressable>
            </Draggable>
          </View>
          {picked ? (
            <Draggable part={{ kind: "corner", id: area.id }} unit={pen.u} handlers={handlers}>
              <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.corner}>
                <View style={[styles.cornerMark, { backgroundColor: theme.tint, borderColor: c.paper }]} />
              </View>
            </Draggable>
          ) : null}
        </>
      ) : (
        <View style={styles.areaNameBox} pointerEvents="none">
          {name}
        </View>
      )}
      {/* The picked area and where this time happens are ringed. */}
      {here || picked ? (
        <View pointerEvents="none" style={[styles.ring, { borderColor: picked ? theme.tint : SUNSHINE, borderRadius: area.kind === "in" ? 5 : 12 }]} />
      ) : null}
    </View>
  );
}

/** Where a thing is, gliding there when the time changes, and fading in and out. */
function useGlide(left: number, top: number, opacity: number, still: boolean) {
  const less = useMotionSetting();
  const [at] = useState(() => ({ left: new Animated.Value(left), top: new Animated.Value(top), opacity: new Animated.Value(opacity) }));
  useEffect(() => {
    if (still || less !== false) {
      at.left.setValue(left);
      at.top.setValue(top);
      at.opacity.setValue(opacity);
      return;
    }
    const to = (value: Animated.Value, toValue: number) => Animated.timing(value, { toValue, duration: GLIDE_MS, easing: Easing.inOut(Easing.ease), useNativeDriver: false });
    const glide = Animated.parallel([to(at.left, left), to(at.top, top), to(at.opacity, opacity)]);
    glide.start();
    return () => glide.stop();
  }, [at, left, top, opacity, still, less]);
  return at;
}

function Thing({
  plan,
  thing,
  pen,
  spot,
  picked,
  inUse,
  still,
  handlers,
}: {
  plan: EventPlan;
  thing: MapThing;
  pen: Pen;
  /** Null while it isn't out. */
  spot: MapStop | null;
  picked: boolean;
  inUse: boolean;
  still: boolean;
  handlers?: MapHandlers;
}) {
  const theme = useTheme();
  // One that isn't out stays on the map, unseen, so it fades in and out where it was.
  const at = spot ?? thing.stops.find((stop) => !stop.away) ?? thing.stops[0] ?? null;
  const name = thingName(thing, plan.supplies);
  const look = lookOf(name);
  const count = thing.count ?? 6;
  const [w, h] = sizeOf(look, count, at?.set ?? null);
  const onSide = (at?.turn ?? 0) % 180 !== 0;
  const [boxW, boxH] = [(onSide ? h : w) * pen.u, (onSide ? w : h) * pen.u];
  const glide = useGlide((at?.x ?? 0) * pen.u - boxW / 2, (at?.y ?? 0) * pen.u - boxH / 2, spot ? 1 : 0, still);
  if (!at || (!spot && !handlers)) return null;
  const quiet = NAMELESS.includes(look);
  const showName = !quiet || picked;
  // The name may be wider than the thing. Near an edge of the map it moves in, so it isn't cut off.
  const thingLeft = at ? at.x * pen.u - boxW / 2 : 0;
  const roomLeft = Math.max(0, Math.min(60, thingLeft));
  const roomRight = Math.max(0, Math.min(60, MAP_SIZE.w * pen.u - thingLeft - boxW));
  const nameAlign = roomLeft < 60 && roomLeft < roomRight ? "flex-start" : roomRight < 60 && roomRight < roomLeft ? "flex-end" : "center";
  const body = (
    <>
      {inUse ? <View pointerEvents="none" style={[styles.glow, { borderRadius: 6 }]} /> : null}
      {picked ? <View pointerEvents="none" style={[styles.ring, { borderColor: theme.tint, borderRadius: 6 }]} /> : null}
      <Origin turn={at.turn}>
        <Picture pen={pen} look={look} count={count} set={at.set} />
      </Origin>
      {showName ? (
        <View pointerEvents="none" style={[styles.nameRow, { left: -roomLeft, right: -roomRight, alignItems: nameAlign }, look === "canopy" ? { bottom: 2 } : { top: "100%" }]}>
          <Text
            numberOfLines={1}
            style={[styles.thingName, { color: theme.textSecondary }, (quiet || picked) && { backgroundColor: theme.surface, color: theme.text }]}
          >
            {name}
            {look === "chairs" ? ` (${count})` : ""}
          </Text>
        </View>
      ) : null}
    </>
  );
  // Chairs around a table stay under it, or they'd be in the way of dragging the table.
  const z = picked && at.set !== "table" ? 10 : (LAYER[look] ?? 4);
  const style = { position: "absolute" as const, width: boxW, height: boxH, left: glide.left, top: glide.top, opacity: glide.opacity, zIndex: z };
  if (!handlers) {
    return (
      <Animated.View pointerEvents="none" style={style}>
        {body}
      </Animated.View>
    );
  }
  const part = { kind: "thing" as const, id: thing.id };
  // A small thing is still easy to hit.
  const slop = Math.max(0, Math.ceil((TOUCH - Math.min(boxW, boxH)) / 2));
  return (
    <Draggable part={part} unit={pen.u} handlers={handlers} slop={slop}>
      <Animated.View
        pointerEvents={spot ? "auto" : "none"}
        accessibilityElementsHidden={!spot}
        importantForAccessibility={spot ? "auto" : "no-hide-descendants"}
        style={style}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[name, look === "chairs" && `${count}`, areaAt(plan.areas, at.x, at.y)?.name ?? "Outside"].filter(Boolean).join(", ")}
          accessibilityHint="Drag to move it"
          accessibilityState={{ selected: picked }}
          {...moveActions(part, handlers)}
          hitSlop={slop}
          onPress={() => handlers.onPick(part)}
          style={StyleSheet.absoluteFill}
        >
          {body}
        </Pressable>
      </Animated.View>
    </Draggable>
  );
}

const styles = StyleSheet.create({
  areaNameBox: { position: "absolute", top: 2, left: 2, right: 2, flexDirection: "row" },
  areaName: { flexShrink: 1, fontSize: 12, fontWeight: "600", paddingHorizontal: 5, paddingVertical: 1, borderRadius: 5, overflow: "hidden" },
  corner: { position: "absolute", right: 0, bottom: 0, width: 30, height: 30, alignItems: "flex-end", justifyContent: "flex-end" },
  cornerMark: { width: 15, height: 15, borderRadius: 3, borderWidth: 2, margin: -2 },
  ring: { position: "absolute", top: -4, left: -4, right: -4, bottom: -4, borderWidth: 2 },
  glow: { position: "absolute", top: -3, left: -3, right: -3, bottom: -3, backgroundColor: "rgba(250, 197, 21, 0.35)" },
  nameRow: { position: "absolute" },
  thingName: { fontSize: 11, fontWeight: "500", paddingHorizontal: 3, borderRadius: 3, overflow: "hidden", maxWidth: 140 },
});
