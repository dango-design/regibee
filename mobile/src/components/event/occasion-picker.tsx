// The event's occasion, in its groups from the New screen (OCCASION_GROUPS).
// The website's version is src/components/occasion-field.tsx.
//
// OccasionChoices is a new event's first step: each group's occasions as
// chips. OccasionSheet is the edit form's: the "Occasion · Birthday ›" row
// opens it, and picking one closes it.

import { Fragment } from "react";
import { Pressable, View } from "react-native";

import { EVENT_TYPE_OPTIONS, type EventType } from "@shared/events";
import { OCCASION_GROUPS } from "@shared/occasions";

import { Icon } from "@/components/icon";
import { SheetFrame } from "@/components/public-list/sheet-frame";
import { Chip, Divider, haptic, Section, Text } from "@/components/ui";
import { spacing, useTheme } from "@/lib/theme";

/** The occasions in their groups, each with its label. */
function occasionGroups() {
  return OCCASION_GROUPS.map((group) => ({
    label: group.label,
    options: group.ids.flatMap((id) => EVENT_TYPE_OPTIONS.filter((o) => o.value === id)),
  }));
}

export function OccasionChoices({ value, onChoose }: { value: EventType; onChoose: (type: EventType) => void }) {
  return (
    <View accessibilityLabel="Occasion" style={{ gap: spacing.md }}>
      {occasionGroups().map((group) => (
        <View key={group.label} style={{ gap: spacing.sm }}>
          <Text variant="footnote" tone="tertiary" style={{ fontWeight: "600" }} accessibilityRole="header">
            {group.label}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {group.options.map((option) => (
              <Chip key={option.value} label={option.label} selected={value === option.value} onPress={() => onChoose(option.value)} />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

export function OccasionSheet({
  value,
  onChoose,
  onClose,
}: {
  value: EventType;
  onChoose: (type: EventType) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  return (
    <SheetFrame title="Occasion" onClose={onClose}>
      {occasionGroups().map((group) => (
        <Section key={group.label} title={group.label}>
          {group.options.map((option, index) => {
            const selected = option.value === value;
            return (
              <Fragment key={option.value}>
                {index > 0 ? <Divider inset={spacing.lg} /> : null}
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => {
                    haptic();
                    onChoose(option.value);
                    onClose();
                  }}
                  style={({ pressed }) => ({
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.md,
                    minHeight: 50,
                    paddingHorizontal: spacing.lg,
                    backgroundColor: pressed ? theme.surfaceAlt : "transparent",
                  })}
                >
                  <Text variant="callout" style={{ flex: 1, fontWeight: selected ? "600" : "400" }}>
                    {option.label}
                  </Text>
                  {selected ? <Icon name="check" size={18} color={theme.tint} weight="semibold" /> : null}
                </Pressable>
              </Fragment>
            );
          })}
        </Section>
      ))}
    </SheetFrame>
  );
}
