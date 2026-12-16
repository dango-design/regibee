// The band at the top of an event's screen for its hosts, in the
// invitation's look, with the event's name and when and where: what's behind
// the invitation (a photo or the scene), or its color and pattern
// (./event-band.tsx). The website's EventHostBand
// (src/components/event-host-band.tsx) draws the same. The tabs sit under it
// (./host-tabs.tsx).
//
// The band reaches up behind the header and past the top when pulled down, so
// no strip of another color shows above it. The screen gives the header the
// same color while the band is in view. Over a picture, both keep the app's own.

import { StyleSheet, View } from "react-native";

import { formatEventDate, type EventDetails } from "@shared/events";

import type { EventBand } from "@/components/event/event-band";
import { Icon } from "@/components/icon";
import { Text } from "@/components/ui";
import { column } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";
import { titleFontStyle } from "@/lib/title-fonts";

export function EventHostBand({
  event,
  typeLabel,
  time,
  hosts,
  band,
  bleed,
  width,
}: {
  event: Pick<EventDetails, "title" | "event_date" | "location_name" | "title_font">;
  /** The occasion's name, like "Birthday party". */
  typeLabel: string;
  /** "2:00 – 5:00 PM PT", or null without a time. */
  time: string | null;
  /** Who hosts it, as the invitation says it, or the hosts' own names. */
  hosts?: string | null;
  /** The event's look (useEventBand). */
  band: EventBand;
  /** How far the band reaches up behind the header and status bar. */
  bleed: number;
  /** The page's column, as given to column(). */
  width?: number;
}) {
  const theme = useTheme();
  const { bar, fill, words } = band;
  const above = bar?.bg ?? theme.background;
  const line = (icon: "calendar" | "location" | "people", text: string) => (
    <View style={styles.meta}>
      <Icon name={icon} size={15} color={String(words.secondary.color)} />
      <Text variant="subhead" style={[{ flexShrink: 1 }, words.secondary]}>
        {text}
      </Text>
    </View>
  );
  return (
    <View style={{ backgroundColor: above }}>
      <View style={{ position: "absolute", left: 0, right: 0, top: -bleed, height: bleed, backgroundColor: above }} />
      <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>{fill}</View>
      {/* A picture starts under the screen's header, so the words need more room above them. */}
      <View style={[column(width), styles.inner, !bar && styles.onPicture]}>
        <Text variant="footnote" style={[styles.eyebrow, words.label]}>
          {typeLabel}
        </Text>
        <Text variant="display" accessibilityRole="header" style={[words.title, titleFontStyle(event.title_font)]}>
          {event.title}
        </Text>
        {line("calendar", event.event_date ? `${formatEventDate(event.event_date)}${time ? ` · ${time}` : ""}` : "No date yet")}
        {event.location_name ? line("location", event.location_name) : null}
        {hosts ? line("people", `Hosted by ${hosts}`) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  inner: { gap: spacing.xs, paddingTop: spacing.md, paddingBottom: spacing.xl },
  onPicture: { paddingTop: spacing.xl },
  eyebrow: { fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.6 },
  meta: { flexDirection: "row", alignItems: "center", gap: 6 },
});
