// The reminder Regibee sends everyone going the day before, opened with Edit
// on the Messages tab: the website's DayBeforeDialog
// (src/components/day-before-dialog.tsx). Its words are set, so each guest
// gets the event as it is that day and what they signed up for. The host can
// add a note, and sees the email under it as they type.

import { router, Stack } from "expo-router";
import { useState } from "react";

import { addDays, MAX_DAY_BEFORE_NOTE_LENGTH } from "@shared/event-updates";
import { formatShortEventDate } from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";

import { EventEditScreen } from "@/components/event/edit-screen";
import { ActionEmailPreview } from "@/components/event/email-preview";
import { KeyboardScrollView } from "@/components/keyboard";
import { showToast } from "@/components/toast";
import { Button, Field, haptic, Text } from "@/components/ui";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { pageContent } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";

export default function EventDayBeforeScreen() {
  return <EventEditScreen>{(data) => <NoteForm data={data} />}</EventEditScreen>;
}

function NoteForm({ data }: { data: EventPageData }) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const { event } = data;
  const [saved] = useState(event.day_before_note ?? "");
  const [note, setNote] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const leave = useUnsavedChangesWarning(note !== saved);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await run("eventSends.saveDayBeforeReminder", event.id, { note });
      haptic("success");
      showToast("Reminder saved");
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
          title: "Day-before reminder",
          headerRight: () => <Button title="Save" size="small" loading={saving} disabled={note === saved} onPress={save} />,
        }}
      />
      <KeyboardScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.md, paddingBottom: 80 })}
      >
        {event.event_date ? (
          <Text variant="footnote" tone="secondary">
            Everyone going gets it on {formatShortEventDate(addDays(event.event_date, -1))}.
          </Text>
        ) : null}
        {error ? (
          <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        <Field
          label="Your note"
          value={note}
          onChangeText={setNote}
          multiline
          autoFocus
          maxLength={MAX_DAY_BEFORE_NOTE_LENGTH}
          placeholder="Parking is behind the building."
        />
        <ActionEmailPreview action="emailPreviews.previewDayBeforeReminder" args={[event.id, { note }]} showSubject hideIfMissing />
      </KeyboardScrollView>
    </>
  );
}
