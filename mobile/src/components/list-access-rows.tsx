// Who can open a list, as three rows to pick from: Private, Anyone with the
// link and Public, each with its icon and what it means. The website's
// ListAccessField (src/components/list-access-field.tsx) asks the same, in
// the same words. New registry uses it to choose, and the list's Sharing
// screen to change it.

import { Pressable, StyleSheet, View } from "react-native";

import { LIST_ACCESS, LIST_VISIBILITIES, type ListVisibility } from "@shared/list-access";

import { Icon, type IconName } from "@/components/icon";
import { Divider, haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

/** Each choice's icon, also used on rows that show the choice. */
export const ACCESS_ICONS: Record<ListVisibility, IconName> = {
  private: "lock",
  link: "link",
  public: "public",
};

export function ListAccessRows({
  value,
  onChange,
  disabled = false,
}: {
  value: ListVisibility;
  onChange: (value: ListVisibility) => void;
  /** While a change saves. */
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Who can open it"
      style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.border }]}
    >
      {LIST_VISIBILITIES.map((choice, index) => {
        const selected = choice === value;
        return (
          <View key={choice}>
            {index > 0 ? <Divider inset={52} /> : null}
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled }}
              accessibilityLabel={`${LIST_ACCESS[choice].label}. ${LIST_ACCESS[choice].description}`}
              disabled={disabled}
              onPress={() => {
                if (selected) return;
                haptic();
                onChange(choice);
              }}
              style={({ pressed }) => [styles.row, { backgroundColor: pressed ? theme.surfaceAlt : "transparent" }]}
            >
              <Icon name={ACCESS_ICONS[choice]} size={20} color={selected ? theme.tint : theme.textTertiary} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="callout" style={selected ? { fontWeight: "600" } : undefined}>
                  {LIST_ACCESS[choice].label}
                </Text>
                <Text variant="footnote" tone="tertiary">
                  {LIST_ACCESS[choice].description}
                </Text>
              </View>
              {selected ? <Icon name="check" size={18} color={theme.tint} weight="semibold" /> : null}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 60,
  },
});
