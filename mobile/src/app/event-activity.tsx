// Everything an event's guests did with their invitation, newest first: the
// Activity list on the website's Guests tab. Opened from "See all activity" on
// the Overview and the Guests tab. Param: `eventId`.

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Platform, View } from "react-native";

import { canManageGuests, pageRole } from "@shared/event-host-roles";

import { ActivityList, eventActivity } from "@/components/event/activity-list";
import { KeyboardScrollView } from "@/components/keyboard";
import { Card, Chip, EmptyState, ErrorState, IconButton, LoadingState } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useEventPage } from "@/lib/events-data";
import { pageContent } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";

export default function EventActivityScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const theme = useTheme();
  const page = useEventPage(eventId);
  const data = page.data;
  const [repliesOnly, setRepliesOnly] = useState(false);

  let body;
  if (!data) {
    body = page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  } else {
    const activity = eventActivity(data);
    const replies = activity.filter((item) => item.kind === "replied");
    body =
      activity.length === 0 ? (
        <EmptyState icon="clock" title="Nothing yet" message="Replies and opened invitations show here." />
      ) : (
        <KeyboardScrollView
          contentInsetAdjustmentBehavior="automatic"
          style={{ backgroundColor: theme.background }}
          contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.md, paddingBottom: 80 })}
        >
          {replies.length > 0 && replies.length < activity.length ? (
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <Chip label="Everything" selected={!repliesOnly} onPress={() => setRepliesOnly(false)} />
              <Chip label="Replies" selected={repliesOnly} onPress={() => setRepliesOnly(true)} />
            </View>
          ) : null}
          <Card style={{ padding: 0, gap: 0, overflow: "hidden" }}>
            <ActivityList
              activity={repliesOnly ? replies : activity}
              timeZone={data.event.time_zone}
              onOpenGuest={
                canManageGuests(pageRole(data))
                  ? (guestId) => router.push({ pathname: "/event-guest", params: { eventId, guestId } })
                  : undefined
              }
            />
          </Card>
        </KeyboardScrollView>
      );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: "Activity",
          headerLeft:
            Platform.OS === "ios"
              ? () => <IconButton icon="close" accessibilityLabel="Close" onPress={() => router.back()} />
              : undefined,
          headerStyle: { backgroundColor: theme.background },
        }}
      />
      {body}
    </>
  );
}
