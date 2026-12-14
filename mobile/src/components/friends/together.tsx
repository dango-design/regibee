// "Coming up together" on the Friends tab: the next event the person and each
// friend are both going to, as on the website (ComingUpTogether in
// src/components/friends-feed.tsx). Several are in one row that scrolls
// sideways, so they don't push the feed down. Each opens the person's own
// part in the event. The rules are in src/lib/shared-events.ts.

import { router } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";

import { eventDateParts, formatShortEventDate } from "@shared/events";
import { TOGETHER_FACES, togetherLine } from "@shared/friends-feed";
import { displayName } from "@shared/profile-link";
import type { EventWithFriends } from "@shared/shared-events";

import { HomeSection } from "@/components/home/home-section";
import { ProfileAvatar } from "@/components/profile-avatar";
import { Card, Text } from "@/components/ui";
import { fonts, spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";

const CARD_WIDTH = 310;
const FACE = 24;

export function ComingUpTogether({ events }: { events: EventWithFriends[] }) {
  if (events.length === 0) return null;
  return (
    <HomeSection title="Coming up together">
      {events.length === 1 ? (
        <TogetherCard event={events[0]} />
      ) : (
        // To the screen's edges, past the page's padding. Each card stops at the left edge.
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={CARD_WIDTH + spacing.md}
          decelerationRate="fast"
          style={{ marginHorizontal: -spacing.lg }}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.md }}
        >
          {events.map((event) => (
            <TogetherCard key={event.id} event={event} width={CARD_WIDTH} />
          ))}
        </ScrollView>
      )}
    </HomeSection>
  );
}

function TogetherCard({ event, width }: { event: EventWithFriends; width?: number }) {
  const theme = useTheme();
  const { month, day } = eventDateParts(event.eventDate);
  const line = togetherLine(event.friends);
  // The person hosts it when it opens the event's own page, which is a screen
  // here. Anyone else's opens the invitation, on their own guest link.
  const open = () =>
    event.href.startsWith("/e/")
      ? openSite(event.href)
      : router.push({ pathname: "/events/[eventId]", params: { eventId: event.id } });
  return (
    <Card
      accessibilityRole="link"
      accessibilityLabel={`${event.title}. ${formatShortEventDate(event.eventDate)}. ${line}`}
      onPress={open}
      style={[styles.card, width ? { width } : null]}
    >
      <View style={styles.date}>
        <Text variant="caption" style={{ color: theme.tint, fontWeight: "700", letterSpacing: 0.8, fontSize: 11 }}>
          {month}
        </Text>
        <Text style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: 29, color: theme.text }}>{day}</Text>
      </View>
      <View style={styles.body}>
        <Text variant="callout" numberOfLines={2} style={{ fontWeight: "600" }}>
          {event.title}
        </Text>
        <View style={styles.friends}>
          <View style={styles.faces}>
            {event.friends.slice(0, TOGETHER_FACES).map((friend, index) => (
              <View
                key={friend.public_id}
                style={[styles.face, { borderColor: theme.surface, marginLeft: index === 0 ? 0 : -8 }]}
              >
                <ProfileAvatar name={displayName(friend)} photoUrl={friend.photoUrl} size={FACE} />
              </View>
            ))}
          </View>
          <Text variant="footnote" tone="secondary" style={{ flex: 1 }}>
            {line}
          </Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  date: { width: 40, alignItems: "center" },
  body: { flex: 1, minWidth: 0, gap: 6 },
  friends: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  faces: { flexDirection: "row" },
  face: { borderWidth: 2, borderRadius: 999 },
});
