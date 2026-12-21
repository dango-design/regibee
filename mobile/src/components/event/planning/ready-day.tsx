// The day on the ready-made plan's setup screen: each part as a block down a
// line. A longer part is taller, but not to scale: its height goes by the
// square root of its minutes, so a four-hour one doesn't leave a screen of
// nothing. A tap on a block opens it where it is, to change how long it takes,
// move it or take it off. The strip is the same day in one row, for the bar
// at the bottom and the whole-plan view. The website's is
// src/components/event-planning/ready-day.tsx.
//
// On a phone a part moves with Earlier and Later, as on the website, not by
// dragging: the blocks are of very different heights, and a drag inside the
// event's scrolling screen fights the scroll.

import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { addMinutes, formatClock, USUAL_START } from "@shared/event-planning";
import {
  canMovePart,
  dayParts,
  isSpare,
  withLength,
  withMove,
  withPartAfter,
  withRow,
  type DayPart,
  type ReadyActivity,
  type ReadyChoices,
  type ReadyPlan,
  type ReadyPlanKind,
} from "@shared/ready-plan";

import { Icon, type IconName } from "@/components/icon";
import { Sheet } from "@/components/sheet";
import { Button, haptic, hitSlopFor, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

import { SheetBody } from "./controls";
import { ActivityCard, ActivitySheet, Fold, HowItGoes, PlanPicture, useLast } from "./ready-parts";

const ACTIVITY = "time.activity.";

/** How tall a part is, in points: 30 minutes is about 80, and four hours about 225. The website's partHeight. */
export const partHeight = (minutes: number) => Math.max(54, Math.round(14.5 * Math.sqrt(minutes)));

type Tone = "people" | "food" | "game" | "easy" | "cake" | "gifts" | "spare";
/** The bar's color and the block's, light. In dark mode the block is the bar's color, faint. */
const TONES: Record<Tone, { bar: string; block: string }> = {
  people: { bar: "#cdbfae", block: "#f8f4ef" },
  food: { bar: "#f2a66f", block: "#fff1e5" },
  game: { bar: "#5bbfa6", block: "#e7f7f2" },
  easy: { bar: "#a58bd6", block: "#f4effc" },
  cake: { bar: "#e6c33f", block: "#fdf7da" },
  gifts: { bar: "#ea8f98", block: "#fdeeef" },
  spare: { bar: "#d8cfc6", block: "#fdfaf6" },
};
const blockColor = (tone: Tone, dark: boolean) => (dark ? `${TONES[tone].bar}26` : TONES[tone].block);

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

export const inWords = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} hr${minutes % 60 ? ` ${minutes % 60} min` : ""}`);
/** "2:20 PM". */
const at = (startTime: string | null, minutes: number) => formatClock(addMinutes(startTime ?? USUAL_START, minutes));
/** "2:20", since the whole party is in one half of the day or close to it. */
const short = (time: string) => time.slice(0, -3);

/** The day in one row. Wider is longer, by the same scale. */
export function DayStrip({ kind, choices, plan, style }: { kind: ReadyPlanKind; choices: ReadyChoices; plan: Pick<ReadyPlan, "schedule">; style?: StyleProp<ViewStyle> }) {
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={[{ flexDirection: "row", gap: 2, height: 12 }, style]}>
      {dayParts(plan).map((part) => (
        <View key={part.key} style={{ flexGrow: Math.sqrt(Math.max(part.minutes, 1)), flexBasis: 0, minWidth: 0, borderRadius: 3, backgroundColor: TONES[looksOf(part, kind, choices).tone].bar }} />
      ))}
    </View>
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
  const theme = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const [addAfter, setAddAfter] = useState<string | null>(null);
  const [how, setHow] = useState<ReadyActivity | null>(null);
  const [peek, setPeek] = useState<string | null>(null);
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
  const firstMovable = parts.findIndex((p) => canMovePart(p.key));
  const lastMovable = parts.findLastIndex((p) => canMovePart(p.key));

  return (
    <View style={{ gap: spacing.sm }}>
      {before.length > 0 ? (
        <Fold title="Getting ready" sub={`From ${at(startTime, before[0].fromStart)}`}>
          <View style={{ gap: 4 }}>
            {before.map((row) => (
              <View key={row.key} style={{ flexDirection: "row", gap: spacing.md }}>
                <Text variant="footnote" tone="tertiary" style={{ width: 72, fontVariant: ["tabular-nums"] }}>
                  {at(startTime, row.fromStart)}
                </Text>
                <Text variant="footnote" tone="secondary" style={{ flex: 1 }}>
                  {row.label}
                </Text>
              </View>
            ))}
          </View>
        </Fold>
      ) : null}

      {plan.over > 0 ? (
        <View accessibilityLiveRegion="polite" style={[styles.over, { backgroundColor: theme.accentSoft }]}>
          <Text variant="subhead" style={{ color: theme.onAccentSoft, fontWeight: "500" }}>
            This runs {inWords(plan.over)} over. Shorten something, or take one off.
          </Text>
        </View>
      ) : null}

      {allParty.length > 0 ? (
        <View style={[styles.allParty, { backgroundColor: blockColor("easy", theme.dark) }]}>
          <Text variant="footnote" style={{ fontWeight: "600" }}>
            All party
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            {allParty.map((activity) => (
              <Pressable
                key={activity.id}
                accessibilityRole="button"
                accessibilityLabel={`How ${activity.name} works`}
                onPress={() => {
                  haptic();
                  setHow(activity);
                }}
                style={({ pressed }) => ({ width: 88, gap: 4, opacity: pressed ? 0.7 : 1 })}
              >
                <PlanPicture name={activity.picture} style={{ borderRadius: radius.sm }} />
                <Text variant="caption" tone="secondary" numberOfLines={2}>
                  {activity.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View accessibilityLabel="The day">
        {parts.map((part, i) => {
          const { tone, picture, activity } = looksOf(part, kind, choices);
          const isOpen = open === part.key;
          const canAdd = toAdd.length > 0 && i > 0 && i < parts.length - 1 && !isSpare(part.key);
          return (
            <View key={part.key} style={[styles.part, { minHeight: partHeight(part.minutes) }]}>
              <View style={styles.timeColumn}>
                <Text variant="footnote" tone="tertiary" style={{ fontVariant: ["tabular-nums"], paddingTop: spacing.md }}>
                  {short(at(startTime, part.start))}
                </Text>
                {canAdd ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Add something after ${part.label}`}
                    hitSlop={hitSlopFor(26)}
                    onPress={() => {
                      haptic();
                      setAddAfter(part.key);
                    }}
                    style={({ pressed }) => [styles.addAfter, { backgroundColor: theme.solid, opacity: pressed ? 0.7 : 1 }]}
                  >
                    <Icon name="add" size={13} color={theme.onSolid} weight="bold" />
                  </Pressable>
                ) : null}
              </View>
              <View style={[styles.bar, { backgroundColor: TONES[tone].bar }]} />
              <View style={[styles.block, { backgroundColor: blockColor(tone, theme.dark), borderColor: isOpen ? theme.tint : "transparent" }]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${part.label}, ${inWords(part.minutes)}`}
                  accessibilityState={{ expanded: isOpen }}
                  onPress={() => {
                    haptic();
                    setOpen(isOpen ? null : part.key);
                  }}
                  style={({ pressed }) => [styles.blockHead, !isOpen && { flex: 1 }, { opacity: pressed ? 0.7 : 1 }]}
                >
                  {picture ? <PlanPicture name={picture} style={{ width: 48, borderRadius: 6 }} /> : null}
                  <Text variant="subhead" style={{ flex: 1, fontWeight: "600", paddingTop: 2 }}>
                    {part.label}
                  </Text>
                  <Text variant="footnote" tone="secondary" style={{ paddingTop: 3 }}>
                    {inWords(part.minutes)}
                  </Text>
                </Pressable>
                {isOpen ? (
                  <OpenPart
                    part={part}
                    startTime={startTime}
                    activity={activity}
                    people={people}
                    onLength={(minutes) => setChoices((now) => withLength(now, part.key, minutes))}
                    onMove={(by) => setChoices((now) => withMove(now, parts, part.key, by))}
                    first={firstMovable === i}
                    last={lastMovable === i}
                    change={part.key === "time.food" ? { label: "Change the food", go: () => openStep("food") } : part.key === "time.gifts" ? { label: "Open them later, or skip them", go: () => openStep("gifts") } : null}
                    onRemove={activity ? () => toggle(activity) : part.key === "time.cake" ? () => setChoices((now) => withRow(now, part.key, false)) : null}
                  />
                ) : null}
              </View>
            </View>
          );
        })}
        <View style={[styles.part, { minHeight: 0 }]}>
          <View style={styles.timeColumn}>
            <Text variant="footnote" tone="tertiary" style={{ fontVariant: ["tabular-nums"], paddingTop: 2 }}>
              {short(at(startTime, end))}
            </Text>
          </View>
          <View style={[styles.bar, { height: 12, marginTop: 4, backgroundColor: TONES.people.bar }]} />
          <Text variant="footnote" tone="tertiary" style={{ flex: 1, paddingTop: 2 }}>
            {plan.schedule.find((row) => row.key === "time.cleanup")?.label ?? "Clean up"}
          </Text>
        </View>
      </View>

      <ActivitySheet activity={how} people={people} added={how !== null && choices.activities.includes(how.id)} onToggle={() => how && toggle(how)} onClose={() => setHow(null)} />
      {/* One sheet at a time, so how an idea goes opens under its card here. */}
      <Sheet visible={addAfter !== null} onClose={() => setAddAfter(null)} title={`Add something after ${parts.find((part) => part.key === after)?.label.toLowerCase() ?? ""}`}>
        <SheetBody>
          <View style={{ gap: spacing.sm, paddingBottom: spacing.lg }}>
            {toAdd.map((activity) => (
              <View key={activity.id} style={{ gap: spacing.sm }}>
                <ActivityCard activity={activity} added={false} onToggle={() => addHere(activity)} onOpen={() => setPeek(peek === activity.id ? null : activity.id)} />
                {peek === activity.id ? (
                  <View style={{ paddingHorizontal: spacing.sm, paddingBottom: spacing.sm }}>
                    <HowItGoes activity={activity} people={people} />
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        </SheetBody>
      </Sheet>
    </View>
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
  const theme = useTheme();
  if (isSpare(part.key)) {
    return (
      <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.md }}>
        Any time left over goes here.
      </Text>
    );
  }
  return (
    <View style={{ gap: spacing.md, paddingHorizontal: spacing.md, paddingBottom: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <View style={[styles.length, { borderColor: theme.border, backgroundColor: theme.surface }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="5 minutes less"
            accessibilityState={{ disabled: part.minutes <= 5 }}
            disabled={part.minutes <= 5}
            onPress={() => {
              haptic();
              onLength(part.minutes - 5);
            }}
            style={styles.round}
          >
            <Icon name="minus" size={15} color={part.minutes <= 5 ? theme.placeholder : theme.tint} weight="bold" />
          </Pressable>
          <Text variant="subhead" accessibilityLabel={`How long, ${inWords(part.minutes)}`} style={{ minWidth: 64, textAlign: "center", fontWeight: "600", fontVariant: ["tabular-nums"] }}>
            {inWords(part.minutes)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="5 minutes more"
            onPress={() => {
              haptic();
              onLength(part.minutes + 5);
            }}
            style={styles.round}
          >
            <Icon name="add" size={15} color={theme.tint} weight="bold" />
          </Pressable>
        </View>
        <Text variant="footnote" tone="tertiary" style={{ flex: 1, fontVariant: ["tabular-nums"] }}>
          {short(at(startTime, part.start))} to {at(startTime, part.start + part.minutes)}
        </Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {canMovePart(part.key) ? (
          <>
            <SmallButton icon="arrowUp" label="Earlier" disabled={first} onPress={() => onMove(-1)} />
            <SmallButton icon="arrowDown" label="Later" disabled={last} onPress={() => onMove(1)} />
          </>
        ) : null}
        {onRemove ? <SmallButton icon="close" label="Take it off" onPress={onRemove} /> : null}
      </View>
      {change ? <Button title={change.label} variant="secondary" size="small" style={{ alignSelf: "flex-start" }} onPress={change.go} /> : null}
      {activity ? (
        <>
          <Text variant="subhead" tone="secondary">
            {activity.about}
          </Text>
          <HowItGoes activity={activity} people={people} />
        </>
      ) : null}
    </View>
  );
}

function SmallButton({ icon, label, disabled = false, onPress }: { icon: IconName; label: string; disabled?: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={{ top: 4, bottom: 4 }}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [styles.small, { borderColor: theme.border, backgroundColor: theme.surface, opacity: disabled ? 0.45 : pressed ? 0.7 : 1 }]}
    >
      <Icon name={icon} size={14} color={theme.textSecondary} />
      <Text variant="subhead" tone="secondary">
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  over: { borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  allParty: { borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  part: { flexDirection: "row", gap: spacing.sm, paddingBottom: 6 },
  timeColumn: { width: 44, alignItems: "flex-end", justifyContent: "space-between" },
  bar: { width: 6, borderRadius: 3 },
  block: { flex: 1, borderRadius: radius.md, borderWidth: 2 },
  blockHead: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, paddingHorizontal: spacing.sm, paddingVertical: 6 },
  addAfter: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", marginBottom: 2 },
  length: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: radius.pill },
  round: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  small: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36, paddingHorizontal: spacing.md, borderRadius: radius.pill, borderWidth: 1 },
});
