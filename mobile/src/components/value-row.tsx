// A setting people rarely change, shown as its value: "Send to   Everyone
// going · 12 ›". Tapping it opens a sheet to change it. Text people type stays
// a Field; a short choice they make often can be a SegmentedControl
// (src/components/segmented-control.tsx).

import { Pressable, StyleSheet, View } from "react-native";

import { Icon } from "@/components/icon";
import { haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

export function ValueRow({
  label,
  value,
  onPress,
  disabled = false,
}: {
  label: string;
  value: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      accessibilityHint="Opens the choices"
      disabled={disabled}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [
        styles.row,
        { borderColor: theme.border, backgroundColor: pressed ? theme.surfaceAlt : theme.surface, opacity: disabled ? 0.5 : 1 },
      ]}
    >
      <Text variant="callout" style={{ fontWeight: "500" }}>
        {label}
      </Text>
      <View style={styles.value}>
        <Text variant="callout" tone="secondary" numberOfLines={1} style={{ flexShrink: 1, textAlign: "right" }}>
          {value}
        </Text>
        <Icon name="chevronRight" size={14} color={theme.textTertiary} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  value: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: spacing.sm },
});
