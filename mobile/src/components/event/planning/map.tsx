// The Schedule as a map: the party's place from above, with what goes where at
// each time of the day. The website's is PlanMap in
// src/components/event-planning/map.tsx, and the rules are in "The map"
// (.claude/rules/event-planning.md) and @shared/event-planning-map. A host
// starts from a ready-made shape, then taps supplies onto it and drags them
// where they go. Moving something while a time is picked moves it from then
// on, and what differs from the time before is listed as what to move.
//
// Nothing has a Save button. A drag is one change, made when it's let go.
//
// Where the website uses a mouse or the keyboard, the app taps: a tap picks a
// thing or an area, and what to do with it is under the map. An area's corner
// shows once it's picked, to drag its size. A host who can't edit sees the map
// as a picture and can still go through the times.

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";

import { AREA_KINDS, formatClock, sortSchedule, suppliesAt, type ChairSet, type EventPlan, type MapArea, type MapThing } from "@shared/event-planning";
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
} from "@shared/event-planning-map";

import { ChoiceSheet } from "@/components/choice-sheet";
import { HeaderMenu } from "@/components/header-menu";
import { useMotionSetting } from "@/components/invitation/scene";
import { SegmentedControl } from "@/components/segmented-control";
import { Button, haptic, hitSlopFor, Stepper, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

import { EmptyList, ListHeading, PlanChip, QuickAdd, SavedText } from "./controls";
import { ShapePicture, ThingIcon, VenueBoard, useMapColors, type MapHandlers, type MapPart } from "./map-board";
import { newId, usePlan } from "./plan-context";
import { ScheduleTop } from "./schedule-top";

/** Something that goes on the map: a supply, or a spot with a name of its own. */
type Placeable = { supplyId: string | null; label: string };

/** Part of the map being dragged, and how far, in the map's units. */
type Drag = MapPart & { dx: number; dy: number };

/** How long "Play the day" stays on each time. */
const PLAY_MS = 1700;

export function PlanMap({ title }: { title: string }) {
  const { plan, canEdit, update } = usePlan();
  return (
    <View style={{ gap: spacing.lg }}>
      <ScheduleTop view="map" />
      {plan.areas.length > 0 ? (
        <DayMap title={title} />
      ) : canEdit ? (
        <View style={{ gap: spacing.md }}>
          <Text variant="subhead" tone="tertiary">
            Pick the shape closest to your place. You can change it after.
          </Text>
          <Shapes onPick={(id) => update((p) => changeShape(p, id, newId))} />
        </View>
      ) : (
        <EmptyList text="No map yet." />
      )}
    </View>
  );
}

/** The ready-made shapes to start from: two across on a phone, four on a wider screen. */
function Shapes({ picked = null, onPick }: { picked?: string | null; onPick: (id: string) => void }) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const across = width >= 560 ? 4 : 2;
  const each = width > 0 ? (width - spacing.sm * (across - 1)) / across : 0;
  return (
    <View accessibilityLabel="Shapes" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {each > 0
        ? VENUE_SHAPES.map((shape) => {
            const on = shape.id === picked;
            return (
              <Pressable
                key={shape.id}
                accessibilityRole="button"
                accessibilityLabel={shape.label}
                accessibilityState={{ selected: on }}
                onPress={() => {
                  haptic();
                  onPick(shape.id);
                }}
                style={({ pressed }) => [
                  styles.shape,
                  { width: each, borderColor: on ? theme.tint : theme.border, borderWidth: on ? 2 : 1, backgroundColor: theme.surface, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <ShapePicture areas={shape.areas} />
                <Text variant="subhead" style={{ fontWeight: "500", textAlign: "center" }}>
                  {shape.label}
                </Text>
              </Pressable>
            );
          })
        : null}
    </View>
  );
}

function DayMap({ title }: { title: string }) {
  const theme = useTheme();
  const { plan, update, canEdit, askRemove, count, opened } = usePlan();
  // "Show on the map" on a time opens the map at it.
  const [time, setTime] = useState<string | null>(() => (opened && plan.schedule.some((r) => r.id === opened) ? opened : null));
  const [picked, setPicked] = useState<string | null>(null);
  // Something just put on the map is still finding its place, so moving it moves it for the whole day.
  const [settling, setSettling] = useState<string | null>(null);
  const [shapesOpen, setShapesOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [choosingArea, setChoosingArea] = useState(false);
  const history = useRef<((plan: EventPlan) => EventPlan)[]>([]);
  const [canUndo, setCanUndo] = useState(false);

  const times = useMemo(() => mapTimes(plan), [plan]);
  const index = times.length === 0 ? -1 : Math.max(times.indexOf(time ?? ""), 0);
  const rows = useMemo(() => sortSchedule(plan.schedule), [plan.schedule]);
  const now = index >= 0 ? rows[index] : undefined;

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
    const at = from(p, part.id);
    const thing = p.things.find((t) => t.id === part.id);
    const spot = thing && spotAt(thing, times, at);
    return spot ? dropAt(p, part.id, times, at, { x: spot.x + part.dx, y: spot.y + part.dy }) : p;
  };
  // A drag is drawn from the screen's own state, and saved once when it's let go.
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

  const handlers: MapHandlers = {
    onDrag: (part, dx, dy) => {
      setPlaying(false);
      setDrag({ ...part, dx, dy });
    },
    onDrop: (part, dx, dy) => {
      setDrag(null);
      change((p) => moved(p, { ...part, dx, dy }));
      if (part.id !== picked) pick(part.id);
    },
    onCancel: () => setDrag(null),
    onPick: (part) => {
      haptic();
      pick(part && part.id !== picked ? part.id : null);
    },
    onNudge: (part, dx, dy) => {
      if (part.id !== picked) pick(part.id);
      change((p) => moved(p, { ...part, dx, dy }));
    },
  };

  // ── Putting things on the map ──
  const put = (what: Placeable) => {
    const id = newId();
    const where = { to: null, areaId: pickedArea?.id ?? null };
    change((p) => (what.supplyId ? placeSupply(p, what.supplyId, id, times, index, where) : putOnMap(p, { supplyId: null, label: what.label, count: null, ...where }, id, times, index)) ?? p);
    setPicked(id);
    setSettling(id);
  };
  const type = (text: string) => {
    let last: string | null = null;
    change((p) => {
      const typed = placeTyped(p, text, newId, times, index, pickedArea?.id ?? null);
      last = typed.last;
      return typed.plan;
    });
    setPicked(last);
    setSettling(last);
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
  const area = now ? plan.areas.find((a) => a.id === now.areaId) : undefined;
  const inUse = useMemo(() => (now ? suppliesAt(now, plan).map((s) => s.id) : []), [now, plan]);

  return (
    <View style={{ gap: spacing.md }}>
      {times.length > 0 ? (
        <DayTimes rows={rows.map((row, i) => ({ id: row.id, time: formatClock(row.time), label: row.label, moves: moves[i].length }))} index={index} onPick={goTo} />
      ) : null}

      {now || seats > 0 ? (
        <View style={styles.wrap}>
          {now ? (
            <PlanChip
              label={area?.name ?? "Where it happens"}
              icon="location"
              on={Boolean(area)}
              accessibilityLabel={area ? `${now.label}: in ${area.name}. Change` : `${now.label}: where it happens`}
              onPress={() => setChoosingArea(true)}
            />
          ) : null}
          {seats > 0 ? (
            <Text variant="subhead" style={{ color: mostSeats < count.coming ? theme.onAccentSoft : theme.textTertiary, fontWeight: mostSeats < count.coming ? "600" : "400" }}>
              {seats} {seats === 1 ? "seat" : "seats"}
              {count.coming > 0 ? ` for ${count.coming} coming` : ""}
            </Text>
          ) : null}
        </View>
      ) : null}

      {times.length > 1 || canEdit ? (
        <View style={styles.wrap}>
          {times.length > 1 ? (
            <Button
              title={playing ? "Stop" : "Play the day"}
              variant="secondary"
              size="small"
              onPress={() => {
                pick(null);
                if (!playing && index === times.length - 1) setTime(times[0]);
                setPlaying(!playing);
              }}
            />
          ) : null}
          {canEdit ? (
            <>
              <Button title="Area" icon="add" variant="secondary" size="small" onPress={addArea} />
              <Button title="Shape" variant="secondary" size="small" onPress={() => setShapesOpen(!shapesOpen)} accessibilityLabel={shapesOpen ? "Hide the shapes" : "Shape"} />
              <Button title="Undo" icon="undo" variant="secondary" size="small" disabled={!canUndo} onPress={undo} />
            </>
          ) : null}
        </View>
      ) : null}
      {shapesOpen ? <Shapes picked={shapeOf(plan.areas)} onPick={reshape} /> : null}

      <VenueBoard
        plan={shown}
        times={times}
        index={index}
        picked={picked}
        here={here}
        inUse={inUse}
        still={drag !== null}
        handlers={canEdit ? handlers : undefined}
        label={`Map of ${title}`}
        overlay={index > 0 && !drag && !playing ? (unit) => <MovedFrom plan={plan} times={times} index={index} unit={unit} /> : undefined}
      />

      {canEdit ? (
        <>
          <View style={[styles.options, { borderColor: theme.border, backgroundColor: theme.surface }]}>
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
              <Text variant="subhead" tone="tertiary">
                {index > 0 && now ? `Drag something to where it goes from ${formatClock(now.time)} on.` : "Drag things to where they go. Tap one to change it."}
              </Text>
            )}
          </View>
          <ToPlace onPut={put} onType={type} />
        </>
      ) : null}

      {now ? <Moves first={index === 0} clock={formatClock(now.time)} label={now.label} moves={moves[index]} /> : null}

      <ChoiceSheet
        visible={choosingArea}
        onClose={() => setChoosingArea(false)}
        title="Where it happens"
        choices={plan.areas.map((a) => ({
          key: a.id,
          label: a.name,
          selected: a.id === now?.areaId,
          onPress: () => {
            if (!now) return;
            const areaId = a.id === now.areaId ? null : a.id;
            change((p) => ({ ...p, schedule: p.schedule.map((r) => (r.id === now.id ? { ...r, areaId } : r)) }));
          },
        }))}
      />
    </View>
  );
}

/** The day's times to pick from, in a row that scrolls sideways. */
function DayTimes({ rows, index, onPick }: { rows: { id: string; time: string; label: string; moves: number }[]; index: number; onPick: (id: string) => void }) {
  const theme = useTheme();
  const less = useMotionSetting();
  const list = useRef<ScrollViewInstance>(null);
  const places = useRef<number[]>([]);
  // The picked time stays in sight, such as while the day plays.
  useEffect(() => {
    const x = places.current[index];
    if (x !== undefined) list.current?.scrollTo({ x: Math.max(0, x - spacing.xl), animated: less === false });
  }, [index, less]);
  return (
    <ScrollView ref={list} horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Time" contentContainerStyle={{ gap: spacing.sm, paddingVertical: 2 }}>
      {rows.map((row, i) => {
        const on = i === index;
        return (
          <Pressable
            key={row.id}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={[row.time, row.label, i > 0 && row.moves > 0 && `${row.moves} to move`].filter(Boolean).join(", ")}
            onLayout={(e) => {
              places.current[i] = e.nativeEvent.layout.x;
            }}
            onPress={() => {
              haptic();
              onPick(row.id);
            }}
            style={({ pressed }) => [
              styles.time,
              {
                borderColor: on ? "#fac515" : theme.border,
                backgroundColor: on ? theme.accentSoft : theme.surface,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <Text variant="footnote" style={{ color: on ? theme.text : theme.textTertiary, fontVariant: ["tabular-nums"] }}>
              {row.time}
            </Text>
            <Text variant="subhead" numberOfLines={1} style={{ fontWeight: "600" }}>
              {row.label}
            </Text>
            {i > 0 && row.moves > 0 ? (
              <Text variant="caption" tone="tertiary">
                {row.moves} to move
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** A dashed line from where each thing was to where it is now. */
function MovedFrom({ plan, times, index, unit }: { plan: EventPlan; times: string[]; index: number; unit: number }) {
  const c = useMapColors();
  return plan.things.flatMap((thing) => {
    const [was, is] = [spotAt(thing, times, index - 1), spotAt(thing, times, index)];
    const far = was && is ? Math.hypot(is.x - was.x, is.y - was.y) : 0;
    if (!was || !is || far < 2) return [];
    // It stops short of the thing, so the arrow shows.
    const length = (far - 1.6) * unit;
    const angle = Math.atan2(is.y - was.y, is.x - was.x);
    const dashes = Math.max(1, Math.floor(length / unit));
    const ring = 1.1 * unit;
    return [
      <View key={thing.id} style={{ position: "absolute", left: was.x * unit, top: was.y * unit }}>
        <View style={{ position: "absolute", left: -ring / 2, top: -ring / 2, width: ring, height: ring, borderRadius: ring / 2, borderWidth: 1, borderStyle: "dashed", borderColor: c.line }} />
        {/* The line turns around where the thing was. */}
        <View style={{ position: "absolute", left: 0, top: 0, width: 0, height: 0, transform: [{ rotate: `${angle}rad` }] }}>
          <View style={{ position: "absolute", left: 0, top: -0.75, width: length, height: 1.5, flexDirection: "row", justifyContent: "space-between", opacity: 0.75 }}>
            {Array.from({ length: dashes }, (_, i) => (
              <View key={i} style={{ width: (length / dashes) * 0.6, height: 1.5, backgroundColor: c.line }} />
            ))}
          </View>
          <View
            style={{
              position: "absolute",
              left: length - 1,
              top: -4,
              width: 0,
              height: 0,
              borderTopWidth: 4,
              borderBottomWidth: 4,
              borderLeftWidth: 7,
              borderTopColor: "transparent",
              borderBottomColor: "transparent",
              borderLeftColor: c.line,
            }}
          />
        </View>
      </View>,
    ];
  });
}

/** What has to be somewhere else by this time. */
const Moves = memo(function Moves({ first, clock, label, moves }: { first: boolean; clock: string; label: string; moves: MapMove[] }) {
  return (
    <View accessibilityLabel="What to move" style={{ gap: spacing.sm }}>
      <Text variant="headline">{first ? `Out from ${clock}` : `Move by ${clock}, for "${label}"`}</Text>
      {moves.length === 0 ? (
        <Text variant="subhead" tone="tertiary">
          {first ? "Nothing is out yet." : "Nothing moves."}
        </Text>
      ) : (
        moves.map((move) => (
          <View key={move.key} style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
            <ThingIcon look={move.look} size={22} />
            <View style={{ flex: 1 }}>
              <Text variant="subhead" style={{ fontWeight: "600" }}>
                {move.what}
              </Text>
              <Text variant="subhead" tone="tertiary">
                {move.how}
              </Text>
            </View>
          </View>
        ))
      )}
    </View>
  );
});

function AreaOptions({ area, onPatch, onRemove }: { area: MapArea; onPatch: (patch: Partial<MapArea>) => void; onRemove: (() => void) | null }) {
  const theme = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <View style={[styles.nameBox, { borderColor: theme.border }]}>
          <SavedText label="Area's name" value={area.name} onSave={(name) => onPatch({ name })} required maxLength={40} bold />
        </View>
        {onRemove ? (
          <HeaderMenu
            accessibilityLabel={`More actions for ${area.name}`}
            title={area.name}
            size="small"
            color={theme.textSecondary}
            choices={[{ label: "Remove", icon: "trash", destructive: true, onPress: onRemove }]}
          />
        ) : null}
      </View>
      <SegmentedControl accessibilityLabel="Kind of area" options={AREA_KINDS} value={area.kind} onChange={(kind) => onPatch({ kind })} />
      <Text variant="footnote" tone="tertiary">
        Drag its name to move it, and its corner to change its size.
      </Text>
    </View>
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
  const theme = useTheme();
  const { plan } = usePlan();
  const [choosing, setChoosing] = useState(false);
  const { id } = thing;
  const name = thingName(thing, plan.supplies);
  const look = lookOf(name);
  const supply = plan.supplies.find((s) => s.id === thing.supplyId);
  const left = supply ? leftToPlace(supply, plan.things) : null;
  const chairs = look === "chairs";
  const when = index >= 0 && (index > 0 || !isAllDay(thing));
  const pickWhen = (make: (plan: EventPlan) => EventPlan) => () => onChange(make);
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <ThingIcon look={look} />
        <Text variant="body" numberOfLines={1} style={{ flex: 1, fontWeight: "600" }}>
          {name}
        </Text>
        <HeaderMenu
          accessibilityLabel={`More actions for ${name}`}
          title={name}
          size="small"
          color={theme.textSecondary}
          choices={[{ label: "Take off the map", icon: "trash", destructive: true, onPress: onRemove }]}
        />
      </View>
      {chairs && thing.count !== null ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Stepper
            label={`How many ${name}`}
            value={thing.count}
            max={left === null ? 200 : thing.count + left}
            onChange={(next) => onChange((p) => ({ ...p, things: p.things.map((t) => (t.id === id ? { ...t, count: next } : t)) }))}
          />
        </View>
      ) : null}
      {chairs ? (
        <SegmentedControl
          accessibilityLabel="How they stand"
          options={CHAIR_SETS}
          value={spotAt(thing, times, index)?.set ?? "row"}
          onChange={(set) => onChange((p, from) => setChairs(p, id, times, from, set))}
        />
      ) : null}
      <View style={styles.wrap}>
        <PlanChip label="Turn" icon="refresh" onPress={() => onChange((p, from) => turnThing(p, id, times, from))} />
        {when ? <PlanChip label="When it's out" icon="clock" accessibilityLabel={`${name}: when it's out`} onPress={() => setChoosing(true)} /> : null}
      </View>
      <ChoiceSheet
        visible={choosing}
        onClose={() => setChoosing(false)}
        title="When it's out"
        choices={[
          { key: "day", label: "Here all day", selected: isAllDay(thing), onPress: pickWhen((p) => keepAllDay(p, id, times, index)) },
          ...(index > 0
            ? [
                { key: "out", label: `Bring out at ${clock}`, selected: !spotAt(thing, times, index - 1), onPress: pickWhen((p) => bringOutAt(p, id, times, index)) },
                { key: "away", label: `Put away from ${clock}`, onPress: pickWhen((p) => putAwayFrom(p, id, times, index)) },
              ]
            : []),
        ]}
      />
    </View>
  );
}

/** What isn't on the map yet: the plan's supplies, spots most parties have, and a line for anything else. */
function ToPlace({ onPut, onType }: { onPut: (what: Placeable) => void; onType: (text: string) => void }) {
  const theme = useTheme();
  const { plan } = usePlan();
  const [all, setAll] = useState(false);
  const supplies = plan.supplies.map((s) => ({ ...s, left: leftToPlace(s, plan.things) })).filter((s) => s.left !== 0);
  // Things like tape and candles are rarely worth a spot, so they wait behind "Show more".
  const usual = supplies.filter((s) => lookOf(s.label) !== "box");
  const shown = all || usual.length === 0 ? supplies : usual;
  const spots = MAP_SPOTS.filter((label) => !plan.things.some((t) => !t.supplyId && t.label === label));
  const item = (what: Placeable, left: number | null) => (
    <Pressable
      key={what.supplyId ?? what.label}
      accessibilityRole="button"
      accessibilityLabel={`Put ${what.label} on the map`}
      onPress={() => {
        haptic();
        onPut(what);
      }}
      style={({ pressed }) => [styles.place, { borderColor: theme.border, backgroundColor: theme.surface, opacity: pressed ? 0.7 : 1 }]}
    >
      <ThingIcon look={lookOf(what.label)} size={22} />
      <Text variant="subhead" numberOfLines={1} style={{ flexShrink: 1 }}>
        {what.label}
      </Text>
      {left !== null && left > 1 ? (
        <Text variant="subhead" tone="tertiary" style={{ fontVariant: ["tabular-nums"] }}>
          {left}
        </Text>
      ) : null}
    </Pressable>
  );
  return (
    <View style={{ gap: spacing.lg }}>
      {shown.length > 0 ? (
        <View accessibilityLabel="Supplies to put on the map" style={{ gap: spacing.sm }}>
          <ListHeading title="Supplies" />
          <View style={styles.wrap}>
            {shown.map((s) => item({ supplyId: s.id, label: s.label }, s.left))}
            {supplies.length > shown.length ? (
              <Pressable
                accessibilityRole="button"
                hitSlop={hitSlopFor(80, 32)}
                onPress={() => {
                  haptic();
                  setAll(true);
                }}
              >
                <Text variant="subhead" tone="tint" style={{ fontWeight: "600" }}>
                  Show {supplies.length - shown.length} more
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
      <View accessibilityLabel="Other spots" style={{ gap: spacing.sm }}>
        <ListHeading title="Other spots" />
        {spots.length > 0 ? <View style={styles.wrap}>{spots.map((label) => item({ supplyId: null, label }, null))}</View> : null}
        <QuickAdd label="Add something else" hint="2 coolers" onAdd={(text) => onType(text)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm },
  shape: { gap: 6, padding: spacing.sm, borderRadius: radius.md },
  time: { minWidth: 96, maxWidth: 180, paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.sm, borderWidth: 1 },
  options: { minHeight: 52, justifyContent: "center", padding: spacing.md, borderRadius: radius.md, borderWidth: 1 },
  nameBox: { flex: 1, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: spacing.sm },
  place: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingLeft: 6, paddingRight: 12, borderRadius: radius.pill, borderWidth: 1, maxWidth: "100%" },
});
