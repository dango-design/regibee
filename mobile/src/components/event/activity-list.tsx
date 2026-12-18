// What guests did with their invitation, newest first (@shared/guest-activity):
// the website's GuestActivity (src/components/guest-activity.tsx), in its
// words. The Guests tab shows the latest few, and "See all activity" opens the
// rest on their own screen (src/app/event-activity.tsx), since a long guest
// list comes first on the tab.

import { Pressable, StyleSheet, View } from "react-native";

import { RSVP_LABELS, type RsvpStatus } from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";
import { activityLabel, activityTime, guestActivity, type GuestActivity, type GuestActivityKind } from "@shared/guest-activity";

import { Icon, type IconName } from "@/components/icon";
import { haptic, Pill, Text } from "@/components/ui";
import { spacing, useTheme } from "@/lib/theme";

const ICONS: Record<GuestActivityKind, IconName> = {
  replied: "undo",
  // A host did this one, not the guest.
  changed: "edit",
  viewed: "eye",
  opened_email: "mail",
  commented: "chat",
};

/** How an answer's pill looks, on the Overview too. */
export const STATUS_TONE = {
  yes: "success",
  maybe: "accent",
  no: "neutral",
  pending: "tint",
  waitlist: "accent",
  requested: "tint",
  declined: "neutral",
} as const;

/** Everything guests did on this event. */
export function eventActivity(data: EventPageData): GuestActivity[] {
  return guestActivity(data.guests, data.comments?.comments);
}

export function ActivityList({
  activity,
  timeZone,
  onOpenGuest,
}: {
  activity: GuestActivity[];
  timeZone: string | null;
  /** Opens a guest's details. Left out for a co-host who can only view. */
  onOpenGuest?: (guestId: string) => void;
}) {
  const theme = useTheme();
  return (
    <View>
      {activity.map((item, index) => {
        const guestId = item.guestId;
        const status = item.status as RsvpStatus | undefined;
        return (
          <Pressable
            key={item.id}
            accessibilityRole={guestId && onOpenGuest ? "button" : undefined}
            disabled={!guestId || !onOpenGuest}
            onPress={() => {
              haptic();
              if (guestId) onOpenGuest?.(guestId);
            }}
            style={({ pressed }) => [
              styles.row,
              index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.border },
              pressed && { backgroundColor: theme.surfaceAlt },
            ]}
          >
            <View style={{ paddingTop: 2 }}>
              <Icon name={ICONS[item.kind]} size={15} color={theme.textTertiary} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.line}>
                <Text variant="subhead" tone="secondary" style={{ flexShrink: 1 }}>
                  <Text variant="subhead" style={{ fontWeight: "600" }}>
                    {item.name}
                  </Text>{" "}
                  {activityLabel(item)}
                </Text>
                {status ? (
                  <Pill
                    tone={STATUS_TONE[status]}
                    label={`${RSVP_LABELS[status]}${status !== "no" && (item.partySize ?? 1) > 1 ? ` · ${item.partySize}` : ""}`}
                  />
                ) : null}
              </View>
              {item.text ? (
                <Text variant="footnote" tone="secondary" numberOfLines={2}>
                  {item.text}
                </Text>
              ) : null}
              <Text variant="caption" tone="tertiary">
                {activityTime(item.at, timeZone)}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
});
