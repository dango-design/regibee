// An email on an event's Messages tab: a send (`sendId`), or a message that
// isn't one (`messageId`), as a guest got it, with who it's from, who got it
// and how it went for each. The website
// shows it in a dialog (src/components/sent-email-dialog.tsx). Params:
// `eventId`, and `sendId` or `messageId`. With `guestId`, from a guest's
// timeline, it's that guest's copy alone.

import { router, Stack, useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";

import { canManageGuests, pageRole } from "@shared/event-host-roles";
import { defaultSendSubject, sendFromName, sendKindLabel, type EventSendSummary } from "@shared/event-sends";
import type { EventMessage } from "@shared/event-updates";
import type { EventPageData } from "@shared/events-page-types";
import { recipientsLine, sendRecipients } from "@shared/recipients";

import { ActionEmailPreview, EmailPreview, SentEmailCopy, useSentEmail } from "@/components/event/email-preview";
import { KeyboardScrollView } from "@/components/keyboard";
import { Card, EmptyState, ErrorState, IconButton, LoadingState, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import {
  MESSAGE_KIND_LABELS,
  allSends,
  audienceLabel,
  formatDay,
  groupLabel,
  groupNow,
  messageNotes,
  messageTo,
  sendWhen,
} from "@/lib/event-sends-data";
import { useEventPage } from "@/lib/events-data";
import { pageContent } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";

export default function EventEmailScreen() {
  const { eventId, sendId, messageId, guestId } = useLocalSearchParams<{
    eventId: string;
    sendId?: string;
    messageId?: string;
    guestId?: string;
  }>();
  const theme = useTheme();
  const page = useEventPage(eventId);
  const data = page.data;
  const send = sendId ? data && allSends(data).find((s) => s.id === sendId) : undefined;
  const message = messageId ? data?.messages.find((m) => m.id === messageId) : undefined;

  let body;
  if (!data) {
    body = page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  } else if (send) {
    body = <SendEmail data={data} send={send} only={guestId} />;
  } else if (message) {
    body = <MessageEmail data={data} message={message} only={guestId} />;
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

function SendEmail({ data, send, only }: { data: EventPageData; send: EventSendSummary; only?: string }) {
  // A group's guests are worked out when it goes, so before that these are the ones in it now.
  const group = send.to && send.status !== "sent" ? groupNow(send.to, data) : null;
  const everyone = group
    ? group.map((g) => ({ id: g.id, name: g.name, result: null, bad: false }))
    : sendRecipients(send, data.guests);
  const recipients = only ? everyone.filter((r) => r.id === only) : everyone;
  const reached = everyone.filter((r) => r.result !== "Skipped").length;
  const gone = !only && send.status === "sent" && everyone.length > 0 ? send.sentCount - reached : 0;
  // A message a host wrote also shows on the invitation.
  const message = data.messages.find((m) => m.send_id === send.id);
  const sender = send.senderName ?? data.sendSetup?.hostName;
  const shownId = recipients.find((r) => r.result !== "Skipped")?.id ?? null;
  const went = send.status === "sent";
  const kept = useSentEmail(data.event.id, went ? { sendId: send.id, guestId: shownId } : null);
  return (
    <Details
      subject={(typeof kept === "object" && kept.subject) || send.content.subject || defaultSendSubject(send.kind, data.event.title)}
      line={`${sendKindLabel(send.kind)} · ${sendWhen(send, true)}`}
      from={typeof kept === "object" ? kept.from : sender ? `${sendFromName(send.content, sender)} via Regibee` : null}
      to={only ? null : send.to ? groupLabel(send.to, data) : recipients.length === 0 ? recipientsLine([], send.sentCount) : null}
      recipients={recipients}
      notes={[
        group ? "Anyone who joins or leaves this group before then is counted too." : "",
        gone > 0 ? (gone === 1 ? "1 more isn't on the guest list anymore." : `${gone} more aren't on the guest list anymore.`) : "",
        ...(message ? messageNotes(message, data) : []),
        (!only && send.error) || "",
      ].filter(Boolean)}
    >
      <SentEmailCopy email={kept}>
        <EmailPreview eventId={data.event.id} kind={send.kind} content={send.content} guestId={shownId} sendId={send.id} />
        {went && typeof kept === "string" ? <RedrawnNote failed={kept === "failed"} /> : null}
      </SentEmailCopy>
    </Details>
  );
}

/** Under an email with no copy, which the website drew from the event as it is now. */
function RedrawnNote({ failed }: { failed: boolean }) {
  return (
    <Text variant="footnote" tone="tertiary">
      {failed
        ? "The email as it was sent didn't load. This one shows the event's details as they are now."
        : "Sent before Regibee kept copies of emails, so it shows the event's details as they are now."}
    </Text>
  );
}

function MessageEmail({ data, message, only }: { data: EventPageData; message: EventMessage; only?: string }) {
  const { event } = data;
  const ids = message.guest_ids ?? (message.guest_id ? [message.guest_id] : []);
  const recipients = data.guests
    .filter((g) => (only ? g.id === only : ids.includes(g.id)))
    .map((g) => ({ id: g.id, name: g.name, result: null, bad: false }));
  const audience = audienceLabel(message);
  const sender = message.sender_name ?? data.sendSetup?.hostName;
  const kept = useSentEmail(
    event.id,
    message.recipients > 0 ? { messageId: message.id, guestId: only ?? recipients[0]?.id ?? null } : null,
  );
  // Only a host's own message can be drawn again. Only a host who can send messages can ask the server for it.
  const redrawn =
    message.kind === "message" && canManageGuests(pageRole(data)) ? (
      <ActionEmailPreview
        action="emailPreviews.previewEventMessage"
        args={[event.id, { subject: message.subject, body: message.body ?? "", messageId: message.id }]}
      />
    ) : message.body?.trim() ? (
      <Card>
        <Text variant="callout">{message.body}</Text>
      </Card>
    ) : null;
  return (
    <Details
      subject={typeof kept === "object" ? kept.subject : message.subject}
      line={`${MESSAGE_KIND_LABELS[message.kind]} · Sent ${formatDay(message.created_at)}`}
      from={typeof kept === "object" ? kept.from : sender ? `${sender} via Regibee` : null}
      to={
        only
          ? null
          : recipients.length === 0
            ? messageTo(message, data.guests).replace(/^nobody/, "Nobody")
            : audience && `${audience} · ${recipientsLine([], message.recipients)}`
      }
      recipients={recipients}
      notes={[
        ...messageNotes(message, data),
        message.kind === "change"
          ? "Regibee wrote this when the details changed. Only guests who replied before the change see it on their invitation."
          : "",
      ].filter(Boolean)}
    >
      <SentEmailCopy email={kept}>{redrawn}</SentEmailCopy>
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
