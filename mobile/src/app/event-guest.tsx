// A guest's details, opened from their row in an event's guest list. It only
// shows and copies; a guest in a family opens the whole family. See
// src/components/event/guest-details.tsx. Edit, in the header, opens the form.

import { router, Stack } from "expo-router";
import { ScrollView } from "react-native";

import type { EventGuest } from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";
import { familyOf } from "@shared/households";

import { FamilyLook, GuestLook } from "@/components/event/guest-details";
import { GuestScreen } from "@/components/event/guest-screen";
import { Button } from "@/components/ui";
import { pageContent } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";

export default function EventGuestScreen() {
  return <GuestScreen>{(data, guest) => <GuestDetails data={data} guest={guest} />}</GuestScreen>;
}

function GuestDetails({ data, guest }: { data: EventPageData; guest: EventGuest }) {
  const theme = useTheme();
  const family = guest.household_id ? familyOf(guest, data.guests) : [guest];
  const inFamily = family.length >= 2;
  return (
    <>
      <Stack.Screen
        options={{
          title: inFamily ? "Family" : "Guest",
          headerRight: () => (
            <Button
              title={inFamily ? "Edit family" : "Edit"}
              size="small"
              variant="ghost"
              onPress={() =>
                router.push({
                  pathname: inFamily ? "/event-family-edit" : "/event-guest-edit",
                  params: { eventId: data.event.id, guestId: guest.id },
                })
              }
            />
          ),
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: 80 })}
      >
        {inFamily ? <FamilyLook data={data} guest={guest} family={family} /> : <GuestLook data={data} guest={guest} />}
      </ScrollView>
    </>
  );
}
