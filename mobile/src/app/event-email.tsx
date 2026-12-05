// "See the email" on an event's Messages tab: a sent invitation, save the
// date or reminder as a guest got it, with the line the list shows under it.
// The website shows it in a dialog (EventOutbox in
// src/components/event-outbox.tsx). Params: `eventId` and `sendId`.

import { router, Stack, useLocalSearchParams } from "expo-router";
import { Platform } from "react-native";

import { defaultSendSubject, sendKindLabel } from "@shared/event-sends";

import { EmailPreview } from "@/components/event/email-preview";
import { KeyboardScrollView } from "@/components/keyboard";
import { EmptyState, ErrorState, IconButton, LoadingState, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { sendLine } from "@/lib/event-sends-data";
import { useEventPage } from "@/lib/events-data";
import { pageContent } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";

export default function EventEmailScreen() {
  const { eventId, sendId } = useLocalSearchParams<{ eventId: string; sendId: string }>();
  const theme = useTheme();
  const page = useEventPage(eventId);
  const data = page.data;
  const send = data?.sends?.find((s) => s.id === sendId);

  let body;
  if (!data) {
    body = page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  } else if (!send) {
    body = <EmptyState icon="error" title="This email is gone" message="It may have been deleted on another device." />;
  } else {
    body = (
      <KeyboardScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.md, paddingBottom: 80 })}
      >
        <Text variant="headline">{send.content.subject || defaultSendSubject(send.kind, data.event.title)}</Text>
        <Text variant="footnote" tone="tertiary">
          {sendKindLabel(send.kind)} · {sendLine(send)}
        </Text>
        <EmailPreview eventId={data.event.id} kind={send.kind} content={send.content} />
      </KeyboardScrollView>
    );
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: "The email",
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
