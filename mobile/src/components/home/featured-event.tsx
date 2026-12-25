// The large card at the top of Home for an event on now, today or tomorrow that the
// person hosts or is going to (featuredEvent in src/lib/home-feed.ts). Under
// its invitation's picture, it shows when it is, the title, and for a host how the RSVPs stand. The whole
// card opens the event, the same way its row in Coming up does.

import { Pressable, StyleSheet, View } from "react-native";

import type { DashboardEvent } from "@shared/dashboard-page-types";
import { comingUpStatus } from "@shared/events";
import { occasionFor } from "@shared/occasions";

import { EventPicture } from "@/components/event/event-picture";
import { openEvent } from "@/components/home/coming-up";
import { useTintColors } from "@/components/invitation/colors";
import { Button, Text } from "@/components/ui";
import { fonts, radius, spacing, useTheme } from "@/lib/theme";

/** "12 going · 3 maybe · 5 no answer" for a host, or the guest's own reply. */
function statusText(event: DashboardEvent): string {
  const summary = event.summary;
  if (!summary) return comingUpStatus(event);
  if (summary.guests === 0) return "No guests yet";
  return [
    `${summary.attending} going`,
    summary.maybe > 0 ? `${summary.maybe} maybe` : null,
    summary.pending > 0 ? `${summary.pending} no answer` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function FeaturedEvent({ event, when }: { event: DashboardEvent; when: "Now" | "Today" | "Tomorrow" }) {
  const theme = useTheme();
  const colors = useTintColors(occasionFor(event.eventType).tint);
  const eyebrow = [when, event.time].filter(Boolean).join(" · ");
  const status = statusText(event);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${event.title}. ${eyebrow}. ${status}. Open event`}
      onPress={() => openEvent(event)}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.fill, opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.99 : 1 }] },
      ]}
    >
      <EventPicture event={event} large style={styles.picture} />
      <View style={styles.body}>
        <Text variant="caption" style={{ color: colors.ink, fontWeight: "700", letterSpacing: 0.8 }}>
          {eyebrow.toUpperCase()}
        </Text>
        <Text numberOfLines={3} style={{ fontFamily: fonts.display, fontSize: 28, lineHeight: 33, color: theme.text }}>
          {event.title}
        </Text>
        <Text variant="subhead" style={{ color: theme.text }}>
          {status}
        </Text>
        <View style={{ marginTop: spacing.sm }}>
          <Button title="Open event" size="medium" onPress={() => openEvent(event)} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl - 2, overflow: "hidden" },
  picture: { height: 144 },
  body: { padding: spacing.xl, gap: spacing.sm },
});
