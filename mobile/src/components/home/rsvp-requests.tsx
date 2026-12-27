// The invitations the person hasn't answered, first in "Needs you" on Home, as
// on the website (src/components/rsvp-requests.tsx): the invitation's picture,
// when it is, who's hosting, and an RSVP button. Both the card and the button
// open the invitation on the person's own guest link, where they reply.

import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";

import type { DashboardRsvpRequest } from "@shared/dashboard-page-types";
import { formatShortEventDate } from "@shared/events";
import { RSVP_REQUESTS_SHOWN } from "@shared/home-feed";
import { countdownLabel } from "@shared/occasions";

import { EventPicture } from "@/components/event/event-picture";
import { Button, Card, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";
import { openSite } from "@/lib/web";

export function RsvpRequests({
  requests,
  today,
  onOpen,
}: {
  requests: DashboardRsvpRequest[];
  today: string;
  /** Runs when an invitation opens, so Home can reload once the person is back. */
  onOpen: () => void;
}) {
  const theme = useTheme();
  const shown = requests.slice(0, RSVP_REQUESTS_SHOWN);
  return (
    <>
      {shown.map((request) => {
        const open = () => {
          onOpen();
          openSite(`/e/${request.slug}?g=${encodeURIComponent(request.guestToken)}`);
        };
        const when = request.eventDate
          ? [formatShortEventDate(request.eventDate), request.time].filter(Boolean).join(" · ")
          : "No date yet";
        return (
          <Card key={request.id} onPress={open} accessibilityRole="link">
            <View style={styles.row}>
              <EventPicture event={request} style={styles.picture} />
              <View style={styles.body}>
                {request.eventDate ? (
                  <Text variant="caption" style={{ color: theme.tint, fontWeight: "600" }}>
                    {request.onNow ? "Now" : countdownLabel(request.eventDate, today, "personal")}
                  </Text>
                ) : null}
                <Text variant="headline" numberOfLines={2}>
                  {request.title}
                </Text>
                <Text variant="footnote" tone="secondary">
                  {when}
                </Text>
                {request.hostedBy ? (
                  <Text variant="footnote" tone="tertiary">
                    Hosted by {request.hostedBy}
                  </Text>
                ) : null}
                {request.replyBy ? (
                  <Text variant="footnote" tone="tertiary">
                    Reply by {formatShortEventDate(request.replyBy)}
                  </Text>
                ) : null}
              </View>
            </View>
            <Button title="RSVP" size="medium" accessibilityLabel={`RSVP to ${request.title}`} onPress={open} />
          </Card>
        );
      })}
      {requests.length > shown.length ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push("/events")}
          style={({ pressed }) => [styles.seeAll, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Text variant="subhead" tone="tint" style={{ fontWeight: "600" }}>
            See all {requests.length} invitations
          </Text>
        </Pressable>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  picture: { width: 80, height: 80, borderRadius: radius.md },
  body: { flex: 1, minWidth: 0, gap: 2 },
  seeAll: { minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.xs },
});
