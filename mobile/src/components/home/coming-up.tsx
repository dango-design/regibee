// "Coming up" on Home: the next few events, one row per event with its
// invitation's picture at the left, as on the website's Home
// (src/components/upcoming-events.tsx). An event Home shows in its large card
// at the top (featured-event.tsx) is left out here, and so is an invitation to
// answer, which is in "Needs you" (rsvp-requests.tsx).
//
// An event the user hosts opens its own screen. Someone else's opens its
// invitation, on the user's own guest link when they're invited, so they can
// change their reply.

import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";

import type { DashboardEvent } from "@shared/dashboard-page-types";
import { comingUpStatus, daysLeftText, formatShortEventDate } from "@shared/events";
import { countdownLabel, daysUntil } from "@shared/occasions";

import { EventPicture } from "@/components/event/event-picture";
import { HomeSection } from "@/components/home/home-section";
import { Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";

/** Opens an event the way its row does: the host's screen, or the invitation. */
export function openEvent(event: DashboardEvent) {
  if (event.role === "host") {
    router.push({ pathname: "/events/[eventId]", params: { eventId: event.id } });
    return;
  }
  const guestLink = event.role === "guest" && event.guestToken ? `?g=${encodeURIComponent(event.guestToken)}` : "";
  openSite(`/e/${event.slug}${guestLink}`);
}

export function ComingUp({ events, today }: { events: DashboardEvent[]; today: string }) {
  const theme = useTheme();
  if (events.length === 0) return null;

  return (
    <HomeSection title="Coming up" more={{ title: "All events", href: "/events" }}>
      <View>
        {events.map((event, index) => {
          const details = [event.time, comingUpStatus(event)].filter(Boolean).join(" · ");
          const date = formatShortEventDate(event.eventDate);
          const days = event.onNow ? "Now" : daysLeftText(daysUntil(event.eventDate, today));
          const countdown = event.onNow ? "Now" : countdownLabel(event.eventDate, today, "personal");
          // The next event stands out.
          const next = index === 0;
          return (
            <Pressable
              key={event.id}
              accessibilityRole="button"
              accessibilityLabel={`${event.title}. ${countdown}. ${date}. ${details}`}
              onPress={() => openEvent(event)}
              style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}
            >
              <EventPicture event={event} style={styles.picture} />
              <View style={styles.body}>
                <View style={styles.top}>
                  <Text variant="caption" style={{ color: theme.tint, fontWeight: "600" }}>
                    {date}
                  </Text>
                  {next ? (
                    <View style={[styles.countdown, { backgroundColor: theme.tintSoft }]}>
                      <Text variant="caption" style={{ color: theme.tint, fontWeight: "700" }}>
                        {days}
                      </Text>
                    </View>
                  ) : (
                    <Text variant="caption" tone="tertiary" style={{ fontWeight: "600" }}>
                      {days}
                    </Text>
                  )}
                </View>
                <Text variant="callout" numberOfLines={2} style={{ fontWeight: "600" }}>
                  {event.title}
                </Text>
                <Text variant="footnote" tone="tertiary" numberOfLines={2}>
                  {details}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </HomeSection>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.xs },
  picture: { width: 72, height: 72, borderRadius: radius.md },
  body: { flex: 1, minWidth: 0, gap: 2 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  countdown: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
});
