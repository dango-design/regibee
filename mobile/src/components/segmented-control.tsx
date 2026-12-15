// A row of two to five choices, one of them picked, like iOS's segmented
// control: the Saved tab's "For me" and "Gift ideas" switch, made to take any
// choices. Use it for a short set of choices people pick often, such as a
// guest's RSVP. A long set, or one people rarely change, goes in a ValueRow
// that opens a sheet (src/components/value-row.tsx).
//
// The website's SegmentedControl (src/components/segmented-control.tsx) looks
// and reads the same.

import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { haptic, Text } from "@/components/ui";
import { radius, useTheme } from "@/lib/theme";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  /** The choice most people want, such as the invitation: wider than the rest, and in the brand's color. */
  main?: boolean;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  role = "radio",
  disabled = false,
  style,
}: {
  options: SegmentOption<T>[];
  /** Null when nothing is picked yet. */
  value: T | null;
  onChange: (value: T) => void;
  /** Read out for the whole row, such as "RSVP". */
  accessibilityLabel: string;
  /**
   * "radio" for a choice in a form, which is most uses. "tab" when the choice
   * switches what the screen shows, as on the Saved tab.
   */
  role?: "radio" | "tab";
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole={role === "tab" ? "tablist" : "radiogroup"}
      accessibilityLabel={accessibilityLabel}
      style={[styles.segments, { backgroundColor: theme.surfaceAlt, opacity: disabled ? 0.5 : 1 }, style]}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole={role}
            accessibilityState={role === "tab" ? { selected, disabled } : { checked: selected, disabled }}
            disabled={disabled}
            onPress={() => {
              if (selected) return;
              haptic();
              onChange(option.value);
            }}
            style={[
              styles.segment,
              option.main && { flex: 1.3 },
              selected && [styles.selected, { backgroundColor: option.main ? theme.tint : theme.surface, shadowColor: theme.text }],
            ]}
          >
            <Text
              variant="subhead"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={{
                fontWeight: selected || option.main ? "600" : "500",
                color: option.main ? (selected ? theme.onTint : theme.tint) : selected ? theme.text : theme.textSecondary,
              }}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  segments: { flexDirection: "row", borderRadius: radius.md, padding: 3 },
  segment: {
    flex: 1,
    minHeight: 36,
    paddingHorizontal: 4,
    borderRadius: radius.sm + 1,
    alignItems: "center",
    justifyContent: "center",
  },
  selected: { shadowOpacity: 0.08, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
});
