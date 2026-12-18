// What the small forms opened from an event's Messages tab share: the note in
// the day-before reminder (src/app/event-day-before.tsx) and the words of a
// message on the invitation (src/app/event-message-edit.tsx). It loads the
// event from the `eventId` param, and says so when the host's role can't change
// it. Each screen sets its own title and Save button with Stack.Screen.

import { router, Stack, useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { Platform } from "react-native";

import { canEditEvent, pageRole, type EventHostRole } from "@shared/event-host-roles";
import type { EventPageData } from "@shared/events-page-types";

import { EmptyState, ErrorState, IconButton, LoadingState } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useEventPage } from "@/lib/events-data";
import { useTheme } from "@/lib/theme";

export function EventEditScreen({
  can = canEditEvent,
  children,
}: {
  /** Which roles may open it. A message on the invitation takes one who can manage guests. */
  can?: (role: EventHostRole) => boolean;
  children: (data: EventPageData) => ReactNode;
}) {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const theme = useTheme();
  const page = useEventPage(eventId);
  const data = page.data;

  let body;
  if (!data) {
    body = page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  } else if (!can(pageRole(data))) {
    body = <EmptyState icon="lock" title="You can't change this" message="Ask the event's owner if you need to." />;
  } else {
    body = children(data);
  }

  return (
    <>
      <Stack.Screen
        options={{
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
