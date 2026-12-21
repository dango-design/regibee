// Pieces of the ready-made plan's setup screen (ready-setup.tsx): the
// pictures, the tiles people pick from, the activity cards, and the lists of
// what's on the plan. The website's are in
// src/components/event-planning/ready-parts.tsx and pictures.tsx.

import { Image } from "expo-image";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { eventScene, sceneOnCard, scenePicture } from "@shared/event-scenes";
import type { ReadyActivity, ReadyTheme } from "@shared/ready-plan";

import { Icon } from "@/components/icon";
import { Sheet } from "@/components/sheet";
import { Button, haptic, hitSlopFor, Text } from "@/components/ui";
import { SITE_URL } from "@/lib/supabase";
import { radius, spacing, useTheme } from "@/lib/theme";

import { SheetBody } from "./controls";

// ── Pictures ─────────────────────────────────────────────────

// Keep in step with the website's (src/components/event-planning/pictures.tsx),
// so a picture drawn again loads fresh here too.
const PICTURES_VERSION = 1;

/** A small drawing from the website's public/planning. A label is always beside it, so screen readers skip it. */
export function PlanPicture({ name, style }: { name: string; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View style={[styles.picture, { backgroundColor: theme.surfaceAlt }, style]}>
      <Image
        source={{ uri: `${SITE_URL}/planning/${name}.webp?v=${PICTURES_VERSION}` }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        transition={100}
        cachePolicy="memory-disk"
        accessible={false}
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

/** A look's invitation picture, or its colors when it has none. */
export function LookPicture({ look, style }: { look: ReadyTheme; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const scene = eventScene(look.scene);
  if (!scene) {
    return (
      <View style={[styles.picture, { flexDirection: "row" }, style]}>
        {look.colors.map((color, i) => (
          <View key={`${color}-${i}`} style={{ flex: 1, backgroundColor: color }} />
        ))}
      </View>
    );
  }
  return (
    <View style={[styles.picture, { backgroundColor: theme.surfaceAlt }, style]}>
      <Image
        source={{ uri: `${SITE_URL}${scenePicture(scene.id, "small")}` }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition={sceneOnCard(scene)}
        transition={100}
        cachePolicy="memory-disk"
        accessible={false}
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

/** A look's colors as small dots. */
export function ColorDots({ colors, size = 18 }: { colors: string[]; size?: number }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 4 }} accessible={false}>
      {colors.map((color, i) => (
        <View key={`${color}-${i}`} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border }} />
      ))}
    </View>
  );
}

// ── Picking ──────────────────────────────────────────────────

/** A square to tick. */
export function Box({ on }: { on: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.box, { borderColor: on ? theme.solid : theme.textTertiary, backgroundColor: on ? theme.solid : "transparent" }]}>
      {on ? <Icon name="check" size={13} color={theme.onSolid} weight="bold" /> : null}
    </View>
  );
}

/** The ring around a tile, brighter when it's picked. */
export function tileStyle(on: boolean, theme: ReturnType<typeof useTheme>, pressed = false): ViewStyle {
  return {
    borderRadius: radius.lg,
    borderWidth: on ? 2 : 1,
    borderColor: on ? theme.tint : theme.border,
    backgroundColor: theme.surface,
    overflow: "hidden",
    opacity: pressed ? 0.85 : 1,
  };
}

/** A picture with its name under it, to pick. `wide` puts the picture beside the name. */
export function PictureTile({
  picture,
  label,
  sub,
  flag,
  on,
  onPress,
  wide = false,
  style,
}: {
  picture: ReactNode;
  label: string;
  sub?: string;
  flag?: string;
  on: boolean;
  onPress: () => void;
  wide?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={[label, sub, flag].filter(Boolean).join(", ")}
      accessibilityState={{ checked: on }}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [tileStyle(on, theme, pressed), wide && { flexDirection: "row", alignItems: "center" }, style]}
    >
      <View style={wide ? { width: 120 } : undefined}>
        {picture}
        {flag ? (
          <View style={styles.flag}>
            <Text variant="caption" style={{ color: "#231B18" }}>
              {flag}
            </Text>
          </View>
        ) : null}
        {on ? (
          <View style={[styles.picked, { backgroundColor: theme.solid }]}>
            <Icon name="check" size={14} color={theme.onSolid} weight="bold" />
          </View>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm, flex: wide ? 1 : undefined }}>
        <Text variant="subhead" style={{ fontWeight: "600" }} numberOfLines={2}>
          {label}
        </Text>
        {sub ? (
          <Text variant="footnote" tone="tertiary">
            {sub}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** A picture beside its name, where more than one can be picked. */
export function PictureCheck({ picture, label, on, onPress }: { picture: string; label: string; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [tileStyle(on, theme, pressed), { flexDirection: "row", alignItems: "center" }]}
    >
      <PlanPicture name={picture} style={{ width: 104 }} />
      <Text variant="subhead" style={{ flex: 1, fontWeight: "600", paddingHorizontal: spacing.md }}>
        {label}
      </Text>
      <View style={{ marginRight: spacing.md }}>
        <Box on={on} />
      </View>
    </Pressable>
  );
}

// ── Activities ───────────────────────────────────────────────

/** "15 min", or "all party". */
export const activityLength = (activity: ReadyActivity) => (activity.minutes > 0 ? `${activity.minutes} min` : "all party");
export const activityMeta = (activity: ReadyActivity) => `${activity.minutes > 0 ? `${activity.minutes} min` : "All party"} · ${activity.kind === "game" ? "Game" : "Easygoing"}`;

/** One activity: its picture, what it is, and a button to add it or take it off. A tap on the rest says how it goes. */
export function ActivityCard({ activity, added, onToggle, onOpen }: { activity: ReadyActivity; added: boolean; onToggle: () => void; onOpen: () => void }) {
  const theme = useTheme();
  return (
    <View style={[tileStyle(added, theme), { flexDirection: "row" }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`How ${activity.name} works`}
        onPress={() => {
          haptic();
          onOpen();
        }}
        style={({ pressed }) => ({ flex: 1, flexDirection: "row", opacity: pressed ? 0.7 : 1 })}
      >
        <PlanPicture name={activity.picture} style={{ width: 96, aspectRatio: undefined, alignSelf: "stretch", minHeight: 96 }} />
        <View style={{ flex: 1, paddingLeft: spacing.md, paddingRight: 52, paddingVertical: spacing.sm, gap: 2 }}>
          <Text variant="subhead" style={{ fontWeight: "600" }}>
            {activity.name}
          </Text>
          <Text variant="footnote" tone="tertiary">
            {activityMeta(activity)}
          </Text>
          <Text variant="footnote" tone="secondary" numberOfLines={3}>
            {activity.about}
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={added ? `Take off ${activity.name}` : `Add ${activity.name}`}
        accessibilityState={{ selected: added }}
        hitSlop={hitSlopFor(36)}
        onPress={() => {
          haptic(added ? "tap" : "success");
          onToggle();
        }}
        style={({ pressed }) => [
          styles.add,
          added ? { backgroundColor: theme.solid } : { backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border },
          { opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <Icon name={added ? "check" : "add"} size={17} color={added ? theme.onSolid : theme.text} weight="bold" />
      </Pressable>
    </View>
  );
}

/** How an activity goes, and what it takes for this many people. */
export function HowItGoes({ activity, people }: { activity: ReadyActivity; people: number }) {
  const theme = useTheme();
  const needs = activity.needs(people);
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.sm }}>
        {activity.how.map((step, i) => (
          <View key={step} style={{ flexDirection: "row", gap: spacing.md }}>
            <View style={[styles.number, { backgroundColor: theme.surfaceAlt }]}>
              <Text variant="footnote" style={{ fontWeight: "600" }}>
                {i + 1}
              </Text>
            </View>
            <Text variant="subhead" tone="secondary" style={{ flex: 1 }}>
              {step}
            </Text>
          </View>
        ))}
      </View>
      {needs.length > 0 ? (
        <View style={{ gap: 2 }}>
          <Text variant="subhead" style={{ fontWeight: "600" }}>
            You&apos;ll need
          </Text>
          {needs.map((need) => (
            <Text key={need.label} variant="subhead" tone="secondary">
              {need.label}
              {need.quantity !== null && need.quantity > 1 ? <Text variant="subhead" tone="tertiary">{` × ${need.quantity}`}</Text> : null}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** The last value that wasn't null, so a sheet keeps its words while it slides away. */
export function useLast<T>(value: T | null): T | null {
  const [last, setLast] = useState(value);
  if (value !== null && value !== last) setLast(value);
  return value ?? last;
}

/** An activity's picture, what it is and how it goes, with a button to add it or take it off. */
export function ActivitySheet({ activity: picked, people, added, onToggle, onClose }: { activity: ReadyActivity | null; people: number; added: boolean; onToggle: () => void; onClose: () => void }) {
  const activity = useLast(picked);
  return (
    <Sheet visible={picked !== null} onClose={onClose} title={activity?.name ?? ""}>
      {activity ? (
        <SheetBody>
          <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
            <Text variant="footnote" tone="tertiary">
              {activityMeta(activity)}
              {activity.prize ? " · Has a winner" : ""}
            </Text>
            <PlanPicture name={activity.picture} style={{ borderRadius: radius.md }} />
            <Text variant="subhead" tone="secondary">
              {activity.about}
            </Text>
            <HowItGoes activity={activity} people={people} />
            <Button
              title={added ? "Take it off" : "Add it"}
              variant={added ? "secondary" : "primary"}
              onPress={() => {
                onToggle();
                onClose();
              }}
            />
          </View>
        </SheetBody>
      ) : null}
    </Sheet>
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
export function KeepList({ rows, off, onKeep }: { rows: PlanLine[]; off: string[]; onKeep: (key: string, on: boolean) => void }) {
  return (
    <View>
      {rows.map((row) => {
        const on = !off.includes(row.key);
        return (
          <Pressable
            key={row.key}
            accessibilityRole="checkbox"
            accessibilityLabel={row.extra ? `${row.label}, ${row.extra}` : row.label}
            accessibilityState={{ checked: on }}
            onPress={() => {
              haptic();
              onKeep(row.key, !on);
            }}
            style={({ pressed }) => [styles.keep, { opacity: pressed ? 0.6 : 1 }]}
          >
            <View style={{ paddingTop: 1 }}>
              <Box on={on} />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="subhead" tone={on ? "primary" : "tertiary"} style={on ? undefined : { textDecorationLine: "line-through" }}>
                {row.label}
              </Text>
              {on && row.note ? (
                <Text variant="footnote" tone="tertiary">
                  {row.note}
                </Text>
              ) : null}
            </View>
            {row.extra ? (
              <Text variant="footnote" tone="tertiary" style={{ fontVariant: ["tabular-nums"] }}>
                {row.extra}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** A heading that opens what's under it. */
export function Fold({ title, sub, start = false, children }: { title: string; sub?: string; start?: boolean; children: ReactNode }) {
  const theme = useTheme();
  const [open, setOpen] = useState(start);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => {
          haptic();
          setOpen(!open);
        }}
        style={({ pressed }) => [styles.fold, { opacity: pressed ? 0.6 : 1 }]}
      >
        <Icon name={open ? "chevronDown" : "chevronRight"} size={14} color={theme.textTertiary} />
        <Text variant="subhead" style={{ flex: 1, fontWeight: "600" }}>
          {title}
        </Text>
        {sub ? (
          <Text variant="footnote" tone="tertiary">
            {sub}
          </Text>
        ) : null}
      </Pressable>
      {open ? <View style={{ paddingLeft: 22, paddingBottom: spacing.sm }}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  picture: { width: "100%", aspectRatio: 8 / 5, overflow: "hidden" },
  box: { width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  flag: { position: "absolute", top: 6, left: 6, backgroundColor: "#FFFFFF", borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  picked: { position: "absolute", top: 6, right: 6, width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  add: { position: "absolute", top: 8, right: 8, width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  number: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  keep: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md, minHeight: 44, paddingVertical: spacing.sm },
  fold: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 },
});
