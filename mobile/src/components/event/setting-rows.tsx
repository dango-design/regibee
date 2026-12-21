// The rows of settings on an event's screen for its hosts, like the website's
// (src/components/setting-rows.tsx there). A switch saves as soon as it
// changes, and so does a choice, which opens the app's sheet of choices.
// Anything typed opens the event form with only that part on it
// (src/lib/event-form-parts.ts). The choices that depend on a row are set in
// under it.

import { Children, isValidElement, useState, type ReactNode } from "react";
import { Platform, Pressable, StyleSheet, Switch, View } from "react-native";

import type { EventSettings } from "@shared/event-setting-fields";

import { ChoiceSheet } from "@/components/choice-sheet";
import { Icon } from "@/components/icon";
import { GroupHeading, haptic, Text } from "@/components/ui";
import { form } from "@/lib/api";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { radius, spacing, useTheme } from "@/lib/theme";

interface RowProps {
  label: string;
  hint?: string;
  /** Depends on the row above, so it's set in under it. */
  sub?: boolean;
}

/**
 * A value that shows its change at once and goes back if the save fails. The
 * save ends once the event has been loaded again, so the page's own value
 * takes over with no flash of the old one.
 */
function useSavedValue(eventId: string, value: string, settings: (next: string) => EventSettings) {
  const { run } = useRunEventAction();
  return useSaved(value, (next) => run("events.updateEventSettings", eventId, form(settings(next))));
}

/** The same, saved some other way than the event's settings. */
function useSaved(value: string, save: (next: string) => Promise<unknown>) {
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const change = async (next: string) => {
    setPending(next);
    setError(null);
    try {
      await save(next);
    } catch (e) {
      haptic("warning");
      setError(errorMessage(e));
    } finally {
      setPending(null);
    }
  };
  return { shown: pending ?? value, change, error, saving: pending !== null };
}

/** Rows that belong together. Leave `title` out where the screen already says what they are. */
export function SettingGroup({ title, children }: { title?: string; children: ReactNode }) {
  const theme = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={{ gap: spacing.sm }}>
      {/* A group heading, as the app's other grouped rows have, not a small grey label. */}
      {title ? <GroupHeading style={{ marginLeft: 4 }}>{title}</GroupHeading> : null}
      <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        {rows.map((row, index) => {
          const sub = isSub(row);
          return (
            <View key={index} style={index > 0 && !sub ? { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.border } : undefined}>
              {sub ? (
                <>
                  <View style={[styles.elbow, { borderColor: theme.border }]} />
                  {isSub(rows[index + 1]) ? <View style={[styles.rail, { borderColor: theme.border }]} /> : null}
                </>
              ) : null}
              {row}
            </View>
          );
        })}
      </View>
    </View>
  );
}

function isSub(row: ReactNode): boolean {
  return isValidElement<{ sub?: boolean }>(row) && Boolean(row.props.sub);
}

function RowText({ label, hint }: Pick<RowProps, "label" | "hint">) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text variant="callout">{label}</Text>
      {hint ? (
        <Text variant="footnote" tone="tertiary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

function RowError({ children }: { children: string | null }) {
  if (!children) return null;
  return (
    <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite" style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
      {children}
    </Text>
  );
}

/** A row with its value and nothing to tap, for a co-host who can only view. */
function PlainRow({ label, hint, sub, value }: RowProps & { value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={[styles.row, sub && styles.sub]}>
      <RowText label={label} hint={hint} />
      <Text variant="callout" tone="tertiary" numberOfLines={2} style={styles.value}>
        {value}
      </Text>
    </View>
  );
}

/** On or off. It saves when it's switched. */
export function SettingSwitch({
  eventId,
  viewOnly,
  label,
  hint,
  sub,
  value,
  settings,
}: RowProps & { eventId: string; viewOnly: boolean; value: boolean; settings: (on: boolean) => EventSettings }) {
  const saved = useSavedValue(eventId, String(value), (next) => settings(next === "true"));
  return <SwitchRow viewOnly={viewOnly} label={label} hint={hint} sub={sub} saved={saved} />;
}

/**
 * On or off, saved by an action of its own rather than with the event's
 * settings, like the Planning tab's switch (eventPlanning.showPlanningTab).
 * `hint` can say something else once it's on.
 */
export function ActionSwitch({
  viewOnly,
  label,
  hint,
  sub,
  value,
  save,
}: Omit<RowProps, "hint"> & { viewOnly: boolean; value: boolean; hint: (on: boolean) => string; save: (on: boolean) => Promise<unknown> }) {
  const saved = useSaved(String(value), (next) => save(next === "true"));
  return <SwitchRow viewOnly={viewOnly} label={label} hint={hint(saved.shown === "true")} sub={sub} saved={saved} />;
}

function SwitchRow({ viewOnly, label, hint, sub, saved }: RowProps & { viewOnly: boolean; saved: ReturnType<typeof useSaved> }) {
  const theme = useTheme();
  const { shown, change, error, saving } = saved;
  const on = shown === "true";
  if (viewOnly) return <PlainRow label={label} hint={hint} sub={sub} value={on ? "On" : "Off"} />;
  const toggle = () => {
    // A second tap while the first is saving would race it.
    if (saving) return;
    haptic();
    void change(String(!on));
  };
  return (
    <>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ checked: on, busy: saving }}
        onPress={toggle}
        style={[styles.row, sub && styles.sub]}
      >
        <RowText label={label} hint={hint} />
        <Switch
          value={on}
          onValueChange={toggle}
          trackColor={{ true: theme.tint, false: theme.border }}
          thumbColor={Platform.OS === "android" ? theme.surface : undefined}
        />
      </Pressable>
      <RowError>{error}</RowError>
    </>
  );
}

/** One of a few choices. It saves when one is picked. */
export function SettingChoice({
  eventId,
  viewOnly,
  label,
  hint,
  sub,
  title = label,
  value,
  options,
  settings,
}: RowProps & {
  eventId: string;
  viewOnly: boolean;
  /** The sheet's title, when the row's label needs more words there. */
  title?: string;
  value: string;
  options: { value: string; label: string }[];
  settings: (value: string) => EventSettings;
}) {
  const [open, setOpen] = useState(false);
  const { shown, change, error, saving } = useSavedValue(eventId, value, settings);
  const chosen = options.find((option) => option.value === shown)?.label ?? "";
  if (viewOnly) return <PlainRow label={label} hint={hint} sub={sub} value={chosen} />;
  return (
    <>
      <TapRow label={label} hint={hint} sub={sub} value={chosen} icon="chevronDown" accessibilityHint="Opens the choices" disabled={saving} onPress={() => setOpen(true)} />
      <RowError>{error}</RowError>
      <ChoiceSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={title}
        choices={options.map((option) => ({
          key: option.value,
          label: option.label,
          selected: option.value === shown,
          onPress: () => {
            if (option.value !== shown) void change(option.value);
          },
        }))}
      />
    </>
  );
}

/** A value someone types, which opens a screen of its own. */
export function SettingLink({ viewOnly, label, hint, sub, value, onPress }: RowProps & { viewOnly: boolean; value: string; onPress: () => void }) {
  if (viewOnly) return <PlainRow label={label} hint={hint} sub={sub} value={value} />;
  return <TapRow label={label} hint={hint} sub={sub} value={value} icon="chevronRight" onPress={onPress} />;
}

function TapRow({
  label,
  hint,
  sub,
  value,
  icon,
  accessibilityHint,
  disabled = false,
  onPress,
}: RowProps & {
  value: string;
  icon: "chevronDown" | "chevronRight";
  accessibilityHint?: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ busy: disabled }}
      disabled={disabled}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [styles.row, sub && styles.sub, { backgroundColor: pressed && !sub ? theme.surfaceAlt : "transparent", opacity: pressed && sub ? 0.6 : 1 }]}
    >
      <RowText label={label} hint={hint} />
      <Text variant="callout" tone="tertiary" numberOfLines={2} style={styles.value}>
        {value}
      </Text>
      <Icon name={icon} size={14} color={theme.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  sub: { paddingLeft: spacing.lg + 28 },
  value: { flexShrink: 1, maxWidth: "55%", textAlign: "right" },
  // The line down the side of the set-in rows, with a turn to each.
  elbow: { position: "absolute", left: spacing.lg + 4, top: -8, width: 14, height: 34, borderLeftWidth: 1, borderBottomWidth: 1, borderBottomLeftRadius: 8 },
  rail: { position: "absolute", left: spacing.lg + 4, top: 0, bottom: 0, borderLeftWidth: 1 },
});
