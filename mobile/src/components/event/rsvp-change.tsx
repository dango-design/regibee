// An RSVP on a host's form that stays as it is until the host opens its
// row, so it can't be changed by accident: the website's RsvpChange
// (src/components/guest-details-dialog.tsx). Closing the row keeps the answer.

import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { RSVP_LABELS, type RsvpStatus } from "@shared/events";

import { Icon } from "@/components/icon";
import { SegmentedControl } from "@/components/segmented-control";
import { haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

export function RsvpChange({
  label,
  summary,
  spoken,
  note,
  open,
  onOpen,
  onKeep,
  value,
  onChange,
  options,
  hint,
}: {
  /** "RSVP", or "Everyone's RSVP" for a family. */
  label: string;
  /** The answer as it is now. */
  summary: ReactNode;
  /** The same, for a screen reader. */
  spoken: string;
  /** Under the answer, such as the guest's note. */
  note?: ReactNode;
  open: boolean;
  onOpen: () => void;
  onKeep: () => void;
  /** Null until the host picks one for a whole family. */
  value: RsvpStatus | null;
  onChange: (value: RsvpStatus) => void;
  options: RsvpStatus[];
  hint: string;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${label}, ${spoken}`}
        onPress={() => {
          haptic();
          if (open) onKeep();
          else onOpen();
        }}
        style={({ pressed }) => [styles.top, pressed ? { opacity: 0.6 } : null]}
      >
        <Text variant="callout" style={{ fontWeight: "500" }}>
          {label}
        </Text>
        <View style={styles.summary}>{summary}</View>
        <Icon name={open ? "chevronUp" : "chevronDown"} size={14} color={theme.textTertiary} />
      </Pressable>
      {note}
      {open ? (
        <View style={{ gap: spacing.sm }}>
          <SegmentedControl
            accessibilityLabel="RSVP"
            options={options.map((status) => ({ value: status, label: RSVP_LABELS[status] }))}
            value={value}
            onChange={onChange}
          />
          <Text variant="footnote" tone="tertiary">
            {hint}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 28 },
  summary: { flex: 1, flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end", gap: spacing.sm },
});
