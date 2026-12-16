// An email on an event's Messages tab: an invitation, save the date or
// reminder (`sendId`), or a message to guests (`messageId`), as a guest got
// it, with who it's from, who got it and how it went for each. The website
// shows it in a dialog (src/components/sent-email-dialog.tsx). Params:
// `eventId`, and `sendId` or `messageId`.

import { router, Stack, useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";

import { canManageGuests, pageRole } from "@shared/event-host-roles";
import { joinMode } from "@shared/event-rsvp-rules";
import { defaultSendSubject, sendFromName, sendKindLabel, type EventSendSummary } from "@shared/event-sends";
import { updateReach, updateReachText, type EventMessage } from "@shared/event-updates";
import type { EventPageData } from "@shared/events-page-types";
import { recipientsLine, sendRecipients } from "@shared/recipients";

import { ActionEmailPreview, EmailPreview } from "@/components/event/email-preview";
import { KeyboardScrollView } from "@/components/keyboard";
import { Card, EmptyState, ErrorState, IconButton, LoadingState, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { MESSAGE_KIND_LABELS, audienceLabel, formatDay, messageTo, sendWhen } from "@/lib/event-sends-data";
import { useEventPage } from "@/lib/events-data";
import { pageContent } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";

export default function EventEmailScreen() {
  const { eventId, sendId, messageId } = useLocalSearchParams<{ eventId: string; sendId?: string; messageId?: string }>();
  const theme = useTheme();
  const page = useEventPage(eventId);
  const data = page.data;
  const send = sendId ? data?.sends?.find((s) => s.id === sendId) : undefined;
  const message = messageId ? data?.messages.find((m) => m.id === messageId) : undefined;

  let body;
  if (!data) {
    body = page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  } else if (send) {
    body = <SendEmail data={data} send={send} />;
  } else if (message) {
    body = <MessageEmail data={data} message={message} />;
  } else {
    body = <EmptyState icon="error" title="This email is gone" message="It may have been deleted on another device." />;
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

function SendEmail({ data, send }: { data: EventPageData; send: EventSendSummary }) {
  const recipients = sendRecipients(send, data.guests);
  return (
    <Details
      subject={send.content.subject || defaultSendSubject(send.kind, data.event.title)}
      line={`${sendKindLabel(send.kind)} · ${sendWhen(send, true)}`}
      from={data.sendSetup ? `${sendFromName(send.content, data.sendSetup.hostName)} via Regibee` : null}
      to={recipients.length === 0 ? recipientsLine([], send.sentCount) : null}
      recipients={recipients}
      notes={send.error ? [send.error] : []}
    >
      <EmailPreview eventId={data.event.id} kind={send.kind} content={send.content} guestId={recipients[0]?.id ?? null} />
    </Details>
  );
}

function MessageEmail({ data, message }: { data: EventPageData; message: EventMessage }) {
  const { event } = data;
  const reach = updateReach(message, data.guests, { guestsOnly: joinMode(event) === "ask" || Boolean(event.hide_address) });
  const ids = message.guest_ids ?? (message.guest_id ? [message.guest_id] : []);
  const recipients = data.guests
    .filter((g) => ids.includes(g.id))
    .map((g) => ({ id: g.id, name: g.name, result: null, bad: false }));
  const audience = audienceLabel(message);
  return (
    <Details
      subject={message.subject}
      line={`${MESSAGE_KIND_LABELS[message.kind]} · Sent ${formatDay(message.created_at)}`}
      from={data.sendSetup ? `${data.sendSetup.hostName} via Regibee` : null}
      to={
        recipients.length === 0
          ? messageTo(message, data.guests).replace(/^nobody/, "Nobody")
          : audience && `${audience} · ${recipientsLine([], message.recipients)}`
      }
      recipients={recipients}
      notes={[
        reach ? `${updateReachText(reach)}.` : "",
        message.kind === "change"
          ? "Regibee wrote this when the details changed. Only guests who replied before the change see it on their invitation."
          : "",
        message.edited_at && message.recipients > 0
          ? `Edited ${formatDay(message.edited_at)}. The email guests got has the earlier words.`
          : "",
      ].filter(Boolean)}
    >
      {/* Only a host's own message can be drawn again. Only a host who can send messages can ask the server for it. */}
      {message.kind === "message" && canManageGuests(pageRole(data)) ? (
        <ActionEmailPreview
          action="emailPreviews.previewEventMessage"
          args={[event.id, { subject: message.subject, body: message.body ?? "" }]}
        />
      ) : message.body?.trim() ? (
        <Card>
          <Text variant="callout">{message.body}</Text>
        </Card>
      ) : null}
    </Details>
  );
}

function Details({
  subject,
  line,
  from,
  to,
  recipients,
  notes,
  children,
}: {
  subject: string;
  line: string;
  from: string | null;
  /** Who it went to, when there are no names, or above them. */
  to: string | null;
  recipients: { id: string; name: string; result: string | null; bad: boolean }[];
  notes: string[];
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <KeyboardScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.md, paddingBottom: 80 })}
    >
      <View style={{ gap: 2 }}>
        <Text variant="headline">{subject}</Text>
        <Text variant="footnote" tone="tertiary">
          {line}
        </Text>
      </View>
      <Card style={{ gap: spacing.sm }}>
        {from ? (
          <View style={styles.row}>
            <Text variant="subhead" tone="tertiary">
              From
            </Text>
            <Text variant="subhead" style={styles.value}>
              {from}
            </Text>
          </View>
        ) : null}
        <View style={styles.row}>
          <Text variant="subhead" tone="tertiary">
            To
          </Text>
          {to ? (
            <Text variant="subhead" style={styles.value}>
              {to}
            </Text>
          ) : null}
        </View>
        {recipients.map((person) => (
          <View key={person.id} style={styles.row}>
            <Text variant="subhead" style={{ flex: 1, fontWeight: "600" }}>
              {person.name}
            </Text>
            {person.result ? (
              <Text variant="footnote" tone={person.bad ? "danger" : "tertiary"}>
                {person.result}
              </Text>
            ) : null}
          </View>
        ))}
        {notes.map((note) => (
          <Text key={note} variant="footnote" tone="tertiary">
            {note}
          </Text>
        ))}
      </Card>
      {children}
    </KeyboardScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: spacing.md },
  value: { flexShrink: 1, textAlign: "right" },
});
