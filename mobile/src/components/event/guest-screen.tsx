// What the screens about one guest share: the guest's details
// (src/app/event-guest.tsx), their form (event-guest-edit.tsx), their
// family's form (event-family-edit.tsx) and a message to them
// (event-guest-message.tsx). It loads the event, finds the guest from the
// `eventId` and `guestId` params, and says so when they can't be shown. Each
// screen sets its own title and buttons with Stack.Screen.

import { router, Stack, useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { Platform } from "react-native";

import { canChangeGuest, pageRole, type EventHostRole } from "@shared/event-host-roles";
import type { EventGuest } from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";

import { EmptyState, ErrorState, IconButton, LoadingState } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useEventPage } from "@/lib/events-data";
import { SITE_URL } from "@/lib/supabase";
import { useTheme } from "@/lib/theme";

/** A guest's own invitation link. */
export function guestLink(data: EventPageData, guest: EventGuest): string {
  return `${SITE_URL}/e/${data.event.slug}?g=${encodeURIComponent(guest.token)}`;
}

/** "Dec 5". */
export function shortDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function GuestScreen({
  removing = false,
  can = canChangeGuest,
  children,
}: {
  /** The guest is being removed here, so their going isn't news. */
  removing?: boolean;
  /** Whether a host with this role may use the screen for this guest. Changing the guest, unless it says otherwise. */
  can?: (role: EventHostRole, guest: EventGuest) => boolean;
  children: (data: EventPageData, guest: EventGuest) => ReactNode;
}) {
  const { eventId, guestId } = useLocalSearchParams<{ eventId: string; guestId: string }>();
  const theme = useTheme();
  const page = useEventPage(eventId);
  const data = page.data;
  const guest = data?.guests.find((g) => g.id === guestId);

  let body;
  if (!data) {
    body = page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  } else if (!guest) {
    body = removing ? <LoadingState /> : <EmptyState icon="error" title="This guest is gone" message="They may have been removed on another device." />;
  } else if (!can(pageRole(data), guest)) {
    body = <EmptyState icon="lock" title="You can't change this guest" message="Ask the event's owner if you need to edit." />;
  } else {
    body = children(data, guest);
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
