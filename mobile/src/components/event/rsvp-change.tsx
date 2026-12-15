// An RSVP on a host's form that stays as it is until the host taps Change, so
// it can't be changed by accident: the website's RsvpChange
// (src/components/guest-details-dialog.tsx). "Keep" closes it again.

import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { RSVP_LABELS, type RsvpStatus } from "@shared/events";

import { SegmentedControl } from "@/components/segmented-control";
import { Button, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

export function RsvpChange({
  label,
  summary,
  note,
  open,
  onOpen,
  onKeep,
  value,
  onChange,
  options,
  hint,
}: {
  /** The button's words: "Change", or "Change all" for a family. */
  label: string;
  /** The answer as it is now. */
  summary: ReactNode;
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
      <View style={styles.top}>
        <Text variant="callout" style={{ fontWeight: "500" }}>
          RSVP
        </Text>
        <View style={styles.summary}>{summary}</View>
        {open ? (
          <Button title="Keep" size="small" variant="ghost" accessibilityLabel="Keep the RSVP as it is" onPress={onKeep} />
        ) : (
          <Button title={label} size="small" variant="secondary" accessibilityLabel={`${label}, RSVP`} onPress={onOpen} />
        )}
      </View>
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
  top: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 36 },
  summary: { flex: 1, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm },
});
