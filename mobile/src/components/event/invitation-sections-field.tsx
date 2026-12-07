// The order of the sections under the invitation's band, in the event form:
// each row moves up or down with its arrows. Who's coming and the comments
// can be hidden here too. They're the same settings as the switches under
// RSVPs, so both places always agree. Opens from "Arrange sections", or
// shows open under "Order" in the invitation designer's Sections.
// The website's InvitationSectionsField (src/components/invitation-sections-field.tsx),
// with the same rules (@shared/event-design) and words.

import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { listedSections, moveSection, sectionLabel, type InvitationSectionId, type SectionContext } from "@shared/event-design";

import { Icon } from "@/components/icon";
import { haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

/** A round icon button in a row, dimmed when it can't be used. */
function RowButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: "arrowUp" | "arrowDown" | "eye" | "eyeSlash";
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [styles.button, { opacity: disabled ? 0.3 : pressed ? 0.5 : 1 }]}
    >
      <Icon name={icon} size={18} color={theme.textSecondary} />
    </Pressable>
  );
}

export function InvitationSectionsField({
  order,
  onOrderChange,
  context,
  showGuestList,
  onShowGuestListChange,
  allowComments,
  onAllowCommentsChange,
  alwaysOpen = false,
}: {
  /** Every section id, in the order saved (sectionOrder in src/lib/event-design.ts). */
  order: InvitationSectionId[];
  onOrderChange: (order: InvitationSectionId[]) => void;
  /** What decides which sections this event can show. */
  context: SectionContext;
  showGuestList: boolean;
  onShowGuestListChange: (on: boolean) => void;
  allowComments: boolean;
  onAllowCommentsChange: (on: boolean) => void;
  /** Show the list with an "Order" label, without the "Arrange sections" button that opens it. */
  alwaysOpen?: boolean;
}) {
  const theme = useTheme();
  const [opened, setOpen] = useState(false);
  const open = alwaysOpen || opened;
  const listed = listedSections(order, context);
  // Who's coming and the comments are the host's choice. The rest show
  // whenever they have something.
  const visibility = (id: InvitationSectionId) =>
    id === "guests"
      ? { on: showGuestList, set: onShowGuestListChange }
      : id === "comments"
        ? { on: allowComments, set: onAllowCommentsChange }
        : null;

  return (
    <View style={{ gap: spacing.sm }}>
      {alwaysOpen ? (
        <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
          Order
        </Text>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => {
            haptic();
            setOpen((was) => !was);
          }}
          style={styles.toggle}
        >
          <Text variant="callout" tone="tint" style={{ fontWeight: "600" }}>
            Arrange sections
          </Text>
          <Icon name={open ? "chevronUp" : "chevronDown"} size={14} color={theme.tint} />
        </Pressable>
      )}

      {open ? (
        <View accessibilityLabel="Order of the invitation's sections" style={{ gap: spacing.sm }}>
          {listed.map((id, index) => {
            const label = sectionLabel(id);
            const toggle = visibility(id);
            const hidden = toggle !== null && !toggle.on;
            return (
              <View key={id} style={[styles.row, { borderColor: theme.border, backgroundColor: theme.surface }]}>
                <Text
                  variant="callout"
                  numberOfLines={1}
                  style={{
                    flex: 1,
                    fontWeight: "500",
                    color: hidden ? theme.textTertiary : theme.text,
                    textDecorationLine: hidden ? "line-through" : "none",
                  }}
                >
                  {label}
                </Text>
                {toggle ? (
                  <RowButton
                    icon={toggle.on ? "eye" : "eyeSlash"}
                    label={toggle.on ? `Hide ${label}` : `Show ${label}`}
                    onPress={() => toggle.set(!toggle.on)}
                  />
                ) : null}
                <RowButton
                  icon="arrowUp"
                  label={`Move ${label} up`}
                  disabled={index === 0}
                  onPress={() => onOrderChange(moveSection(order, id, -1, listed))}
                />
                <RowButton
                  icon="arrowDown"
                  label={`Move ${label} down`}
                  disabled={index === listed.length - 1}
                  onPress={() => onOrderChange(moveSection(order, id, 1, listed))}
                />
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  toggle: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", minHeight: 44 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: spacing.md,
    paddingRight: 2,
  },
  button: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
