import { Pressable, StyleSheet, View } from "react-native";

import { setupCount, type SetupStep, type SetupStepId } from "@shared/list-setup";

import { Icon } from "@/components/icon";
import { Divider, haptic, IconButton, Text } from "@/components/ui";
import { spacing, useTheme } from "@/lib/theme";

/**
 * "Finish setting up", under the list's summary card: a few things most lists
 * need that are easy to miss, as on the website (ListSetupCard). A step that
 * isn't done opens what does it. Each ticks itself once the list shows it's
 * done, and the × hides the card for every manager.
 */
export function ListSetupCard({
  steps,
  actions,
  onDismiss,
}: {
  steps: SetupStep[];
  /** What a step that isn't done opens. A step without one is only a line. */
  actions: Partial<Record<SetupStepId, () => void>>;
  onDismiss: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={styles.header}>
        <Text variant="subhead" style={{ flex: 1, fontWeight: "600" }} accessibilityRole="header">
          Finish setting up
          <Text variant="footnote" tone="tertiary" style={{ fontVariant: ["tabular-nums"] }}>{`  ${setupCount(steps)}`}</Text>
        </Text>
        <IconButton icon="close" accessibilityLabel="Hide “Finish setting up”" onPress={onDismiss} />
      </View>
      {steps.map((step) => {
        const action = step.done ? undefined : actions[step.id];
        const row = (
          <>
            <View
              style={[
                styles.dot,
                step.done ? { backgroundColor: theme.success, borderColor: theme.success } : { borderColor: theme.border },
              ]}
            >
              {step.done ? <Icon name="check" size={11} color={theme.surface} weight="bold" /> : null}
            </View>
            <Text
              variant="subhead"
              tone={step.done ? "tertiary" : undefined}
              style={[{ flex: 1, paddingVertical: spacing.sm }, step.done ? { textDecorationLine: "line-through" } : null]}
            >
              {step.label}
            </Text>
            {action ? <Icon name="chevronRight" size={14} color={theme.textTertiary} /> : null}
          </>
        );
        return (
          <View key={step.id}>
            <Divider />
            {action ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={step.label}
                onPress={() => {
                  haptic();
                  action();
                }}
                style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
              >
                {row}
              </Pressable>
            ) : (
              <View accessible accessibilityLabel={`${step.label}${step.done ? ", done" : ""}`} style={styles.row}>
                {row}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  header: { flexDirection: "row", alignItems: "center", paddingLeft: spacing.lg, paddingRight: spacing.xs, minHeight: 48 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingLeft: spacing.lg, paddingRight: spacing.md, minHeight: 48 },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
});
