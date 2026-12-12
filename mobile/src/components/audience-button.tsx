// The "who sees this" button: an icon in the top right of a section's
// header, or a row with the choice's icon and label. A tap opens a sheet with
// the choices, each with its icon, label and what it means, and a check on
// the current one. Picking one closes the sheet and runs onChange.
//
// The website's AudienceButton (src/components/audience-button.tsx) does the
// same with a dialog. The words are in src/lib/audience-icons.ts.

import { useCallback, useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";

import type { AudienceIcon, AudienceOption } from "@shared/audience-icons";

import { Icon, type IconName } from "@/components/icon";
import { Sheet } from "@/components/sheet";
import { Divider, haptic, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { radius, spacing, useTheme } from "@/lib/theme";

export const AUDIENCE_ICONS: Record<AudienceIcon, IconName> = {
  lock: "lock",
  users: "people",
  "user-check": "personCheck",
  globe: "public",
  message: "chat",
};

// iPhone can't open an alert while a sheet is still closing, so a pick runs
// once the sheet has slid away.
const AFTER_CLOSE_MS = Platform.OS === "ios" ? 350 : 0;

/** The choices, in a sheet. */
export function AudienceSheet<T extends string>({
  visible,
  onClose,
  title,
  options,
  value,
  note,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  options: AudienceOption<T>[];
  value: T;
  note?: string;
  onPick: (value: T) => void;
}) {
  const theme = useTheme();
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title}
      footer={
        note ? (
          <Text variant="footnote" tone="tertiary" style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
            {note}
          </Text>
        ) : null
      }
    >
      <View accessibilityRole="radiogroup">
        {options.map((option, index) => {
          const selected = option.value === value;
          return (
            <View key={option.value}>
              {index > 0 ? <Divider inset={spacing.lg + 36 + spacing.md} /> : null}
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: selected, disabled: option.disabled }}
                accessibilityLabel={`${option.label}. ${option.detail}`}
                disabled={option.disabled}
                onPress={() => {
                  haptic();
                  onClose();
                  setTimeout(() => onPick(option.value), AFTER_CLOSE_MS);
                }}
                style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
              >
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: selected ? theme.tintSoft : theme.surfaceAlt, opacity: option.disabled ? 0.5 : 1 },
                  ]}
                >
                  <Icon name={AUDIENCE_ICONS[option.icon]} size={18} color={selected ? theme.tint : theme.textSecondary} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="callout" style={{ fontWeight: "600", color: option.disabled ? theme.textTertiary : theme.text }}>
                    {option.label}
                  </Text>
                  <Text variant="footnote" tone="tertiary">
                    {option.detail}
                  </Text>
                </View>
                {selected ? <Icon name="check" size={18} color={theme.tint} weight="semibold" /> : null}
              </Pressable>
            </View>
          );
        })}
      </View>
    </Sheet>
  );
}

/**
 * What picking a choice does. Return a promise to save straight away: the
 * button shows "Saved" when it resolves, or the error it throws. Return
 * nothing when the choice is saved later, such as with a form's Save.
 */
export type AudienceChange<T extends string> = (value: T) => Promise<unknown> | void;

/** "Saved" with a check, for a moment after something saves. */
export function SavedNote({ show }: { show: boolean }) {
  const theme = useTheme();
  if (!show) return null;
  return (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", gap: 4, alignItems: "center" }}>
      <Icon name="check" size={14} color={theme.textTertiary} />
      <Text variant="footnote" tone="tertiary">
        Saved
      </Text>
    </View>
  );
}

/** Whether to show "Saved" now, and a function that shows it for two seconds. */
export function useSavedFlash(): [boolean, () => void] {
  const [saved, setSaved] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const flash = useCallback(() => {
    setSaved(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaved(false), 2000);
  }, []);
  return [saved, flash];
}

/**
 * The button and its sheet. `row` shows the choice's label too, with a
 * chevron, for a row that's about one list. `pill` is a small button with the
 * choice's icon and label, to sit beside a field's label. Without either, it's
 * a round icon button for a section's header.
 */
export function AudienceButton<T extends string>({
  value,
  options,
  title,
  accessibilityLabel,
  note,
  onChange,
  row,
  pill,
  disabled,
}: {
  value: T;
  options: AudienceOption<T>[];
  /** The sheet's title, such as "Who can see your birthday?". */
  title: string;
  /** Such as "Who sees your birthday: Followers". */
  accessibilityLabel: string;
  note?: string;
  onChange: AudienceChange<T>;
  /** A row with a label on the left, such as the list's name or "On your profile". */
  row?: { label: string; detail?: string };
  pill?: boolean;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [saved, flashSaved] = useSavedFlash();

  const shown = pending ?? value;
  const current = options.find((option) => option.value === shown) ?? options[0];
  const icon = AUDIENCE_ICONS[current?.icon ?? "lock"];

  async function pick(next: T) {
    if (next === value) return;
    setError("");
    const result = onChange(next);
    if (!(result instanceof Promise)) return;
    setPending(next);
    try {
      await result;
      haptic("success");
      flashSaved();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(null);
    }
  }

  const sheet = (
    <AudienceSheet
      visible={open}
      onClose={() => setOpen(false)}
      title={title}
      options={options}
      value={shown}
      note={note}
      onPick={pick}
    />
  );

  if (row) {
    return (
      <View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityHint="Opens the choices"
          disabled={disabled || pending !== null}
          onPress={() => {
            haptic();
            setOpen(true);
          }}
          style={({ pressed }) => [styles.listRow, { backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="callout" numberOfLines={2}>
              {row.label}
            </Text>
            {row.detail ? (
              <Text variant="footnote" tone="tertiary" numberOfLines={1}>
                {row.detail}
              </Text>
            ) : null}
          </View>
          {saved ? <SavedNote show /> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name={icon} size={16} color={theme.textSecondary} />
            <Text variant="subhead" tone="secondary">
              {current?.label}
            </Text>
          </View>
          <Icon name="chevronRight" size={14} color={theme.textTertiary} />
        </Pressable>
        {error ? (
          <Text variant="footnote" tone="danger" style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
            {error}
          </Text>
        ) : null}
        {sheet}
      </View>
    );
  }

  if (pill) {
    return (
      <View style={{ alignItems: "flex-end", gap: 2 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityHint="Opens the choices"
          disabled={disabled || pending !== null}
          hitSlop={8}
          onPress={() => {
            haptic();
            setOpen(true);
          }}
          style={({ pressed }) => [
            styles.pill,
            { borderColor: theme.border, backgroundColor: pressed ? theme.surfaceAlt : theme.surface },
          ]}
        >
          <Icon name={icon} size={14} color={theme.textSecondary} />
          <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
            {current?.label}
          </Text>
          <Icon name="chevronDown" size={12} color={theme.textTertiary} />
        </Pressable>
        {sheet}
      </View>
    );
  }

  return (
    <View style={{ alignItems: "flex-end", gap: 2 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <SavedNote show={saved} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityHint="Opens the choices"
          disabled={disabled || pending !== null}
          hitSlop={6}
          onPress={() => {
            haptic();
            setOpen(true);
          }}
          style={({ pressed }) => [
            styles.iconButton,
            { backgroundColor: pressed ? theme.border : theme.surfaceAlt, opacity: pending !== null ? 0.6 : 1 },
          ]}
        >
          <Icon name={icon} size={17} color={theme.textSecondary} />
        </Pressable>
      </View>
      {error ? (
        <Text variant="footnote" tone="danger">
          {error}
        </Text>
      ) : null}
      {sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, minHeight: 60 },
  iconCircle: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  iconButton: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, height: 28, paddingHorizontal: spacing.sm, borderRadius: radius.sm, borderWidth: StyleSheet.hairlineWidth },
  listRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, minHeight: 56 },
});
