// An email to one guest, opened with Message in their details
// (src/app/event-guest.tsx): the website's message dialog for one guest.

import { router, Stack } from "expo-router";
import { useState } from "react";

import type { EventGuest } from "@shared/events";
import { canManageGuests } from "@shared/event-host-roles";
import type { EventPageData } from "@shared/events-page-types";
import { MAX_MESSAGE_BODY_LENGTH, MAX_MESSAGE_SUBJECT_LENGTH } from "@shared/event-updates";
import { messageConfirm } from "@shared/send-confirm";

import { PreviewEmailToggle } from "@/components/event/email-preview";
import { GuestScreen } from "@/components/event/guest-screen";
import { KeyboardScrollView } from "@/components/keyboard";
import { Button, Field, haptic, Text } from "@/components/ui";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { errorMessage } from "@/lib/data";
import { askToSend, startHeldSend } from "@/lib/event-sends-data";
import { useRunEventAction } from "@/lib/events-data";
import { pageContent } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";

export default function EventGuestMessageScreen() {
  return <GuestScreen can={canManageGuests}>{(data, guest) => <MessageForm data={data} guest={guest} />}</GuestScreen>;
}

function MessageForm({ data, guest }: { data: EventPageData; guest: EventGuest }) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const [subject, setSubject] = useState(`About ${data.event.title}`.slice(0, MAX_MESSAGE_SUBJECT_LENGTH));
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const leave = useUnsavedChangesWarning(body.trim() !== "");

  async function send() {
    setSending(true);
    setError(null);
    const input = { audience: "going", guestId: guest.id, subject, body };
    try {
      // The last look: who it goes to, then it waits for Undo.
      const check = await run<{ names: string[]; emails: number }>("eventMessages.checkEventMessage", data.event.id, input);
      const yes = await askToSend(
        messageConfirm({ names: check.names, emails: check.emails, subject, guest: guest.name, everyone: false }),
      );
      if (!yes) return;
      const held = await run<{ heldId: string; emails: number }>("eventMessages.holdEventMessage", data.event.id, input);
      haptic("success");
      startHeldSend({
        eventId: data.event.id,
        heldId: held.heldId,
        emails: held.emails,
        guest: guest.name,
        sentLine: () => `Sent to ${guest.name}`,
      });
      leave();
      router.back();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: `Message ${guest.name}`,
          headerRight: () => <Button title="Send" size="small" loading={sending} disabled={!body.trim()} onPress={send} />,
        }}
      />
      <KeyboardScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.md, paddingBottom: 80 })}
      >
        <Text variant="footnote" tone="secondary">
          They get this by email, and see it on their invitation under “Updates from the host”.
        </Text>
        {error ? (
          <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        <Field label="Subject" value={subject} onChangeText={setSubject} maxLength={MAX_MESSAGE_SUBJECT_LENGTH} />
        <Field
          label="Message"
          value={body}
          onChangeText={setBody}
          multiline
          autoFocus
          maxLength={MAX_MESSAGE_BODY_LENGTH}
          placeholder="Hope you can make it! Let me know if you can come."
        />
        <PreviewEmailToggle action="emailPreviews.previewEventMessage" args={[data.event.id, { subject, body }]} />
      </KeyboardScrollView>
    </>
  );
}
