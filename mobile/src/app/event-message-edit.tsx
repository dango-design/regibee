// New words for a message or an automatic update on the invitation, opened
// with Edit on the Messages tab. The emails stay as they were sent. Params:
// `eventId` and `messageId`.

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { canManageGuests } from "@shared/event-host-roles";
import {
  MAX_MESSAGE_BODY_LENGTH,
  MAX_MESSAGE_SUBJECT_LENGTH,
  editUpdateText,
  updateNoun,
  type EventMessage,
} from "@shared/event-updates";
import type { EventPageData } from "@shared/events-page-types";

import { EventEditScreen } from "@/components/event/edit-screen";
import { KeyboardScrollView } from "@/components/keyboard";
import { showToast } from "@/components/toast";
import { Button, EmptyState, Field, haptic, Text } from "@/components/ui";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { errorMessage } from "@/lib/data";
import { messageReach } from "@/lib/event-sends-data";
import { useRunEventAction } from "@/lib/events-data";
import { pageContent } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";

export default function EventMessageEditScreen() {
  const { messageId } = useLocalSearchParams<{ messageId: string }>();
  return (
    <EventEditScreen can={canManageGuests}>
      {(data) => {
        const message = data.messages.find((m) => m.id === messageId);
        return message ? (
          <WordsForm data={data} message={message} />
        ) : (
          <EmptyState icon="error" title="This message is gone" message="It may have been deleted on another device." />
        );
      }}
    </EventEditScreen>
  );
}

function WordsForm({ data, message }: { data: EventPageData; message: EventMessage }) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const own = message.kind === "message";
  const noun = updateNoun(message.kind);
  // What it opened with, kept while the page loads the saved words again.
  const [before] = useState({ subject: message.subject, body: message.body ?? "" });
  const [subject, setSubject] = useState(before.subject);
  const [body, setBody] = useState(before.body);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const leave = useUnsavedChangesWarning(subject !== before.subject || body !== before.body);
  const reach = messageReach(message, data);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await run("eventMessages.editEventUpdate", data.event.id, message.id, own ? { subject, body } : { body });
      haptic("success");
      showToast(noun === "message" ? "Message saved" : "Update saved");
      leave();
      router.back();
    } catch (e) {
      setError(errorMessage(e));
      setSaving(false);
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: `Edit ${noun}`,
          headerRight: () => (
            <Button title="Save" size="small" loading={saving} disabled={!body.trim() || (own && !subject.trim())} onPress={save} />
          ),
        }}
      />
      <KeyboardScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.md, paddingBottom: 80 })}
      >
        {reach ? (
          <Text variant="footnote" tone="secondary">
            {editUpdateText(message, reach)}
          </Text>
        ) : null}
        {error ? (
          <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        {own ? <Field label="Subject" value={subject} onChangeText={setSubject} maxLength={MAX_MESSAGE_SUBJECT_LENGTH} /> : null}
        <Field
          label={own ? "Message" : "What changed"}
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={MAX_MESSAGE_BODY_LENGTH}
        />
      </KeyboardScrollView>
    </>
  );
}
