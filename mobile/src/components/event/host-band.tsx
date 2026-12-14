// The band at the top of an event's screen for its hosts, in the
// invitation's color and pattern, with the event's name and when and where.
// The website's EventHostBand (src/components/event-host-band.tsx) draws the
// same. The tabs sit under it (./host-tabs.tsx).
//
// The band reaches up behind the header and past the top when pulled down, so
// no strip of another color shows above it. The screen gives the header the
// same fill while the band is in view.

import { StyleSheet, View } from "react-native";

import { eventPattern } from "@shared/event-design";
import { formatEventDate, type EventDetails } from "@shared/events";

import { BandPattern } from "@/components/band-pattern";
import { Icon } from "@/components/icon";
import { Text } from "@/components/ui";
import { column } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";

export function EventHostBand({
  event,
  typeLabel,
  time,
  hosts,
  fill,
  ink,
  bleed,
  width,
}: {
  event: Pick<EventDetails, "title" | "event_date" | "location_name" | "header_pattern">;
  /** The occasion's name, like "Birthday party". */
  typeLabel: string;
  /** "2:00 – 5:00 PM PT", or null without a time. */
  time: string | null;
  /** Who hosts it, as the invitation says it, or the hosts' own names. */
  hosts?: string | null;
  /** The invitation's colors in the current mode (useInvitationColors). */
  fill: string;
  ink: string;
  /** How far the band reaches up behind the header and status bar. */
  bleed: number;
  /** The page's column, as given to column(). */
  width?: number;
}) {
  const theme = useTheme();
  const patternId = eventPattern(event.header_pattern).id;
  return (
    <View style={{ backgroundColor: fill }}>
      <View style={{ position: "absolute", left: 0, right: 0, top: -bleed, height: bleed, backgroundColor: fill }} />
      {patternId === "plain" ? null : (
        // White over the color, faint in dark mode, as on the invitation's band.
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: theme.dark ? 0.1 : 0.7 }]}>
          <BandPattern patternId={patternId} color="#FFFFFF" />
        </View>
      )}
      <View style={[column(width), styles.inner]}>
        <Text variant="footnote" style={[styles.eyebrow, { color: ink }]}>
          {typeLabel}
        </Text>
        <Text variant="display" accessibilityRole="header">
          {event.title}
        </Text>
        <View style={styles.meta}>
          <Icon name="calendar" size={15} color={theme.textSecondary} />
          <Text variant="subhead" tone="secondary" style={{ flexShrink: 1 }}>
            {event.event_date ? `${formatEventDate(event.event_date)}${time ? ` · ${time}` : ""}` : "No date yet"}
          </Text>
        </View>
        {event.location_name ? (
          <View style={styles.meta}>
            <Icon name="location" size={15} color={theme.textSecondary} />
            <Text variant="subhead" tone="secondary" style={{ flexShrink: 1 }}>
              {event.location_name}
            </Text>
          </View>
        ) : null}
        {hosts ? (
          <View style={styles.meta}>
            <Icon name="people" size={15} color={theme.textSecondary} />
            <Text variant="subhead" tone="secondary" style={{ flexShrink: 1 }}>
              Hosted by {hosts}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  inner: { gap: spacing.xs, paddingTop: spacing.md, paddingBottom: spacing.xl },
  eyebrow: { fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.6 },
  meta: { flexDirection: "row", alignItems: "center", gap: 6 },
});
