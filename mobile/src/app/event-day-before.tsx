// The reminder Regibee sends guests the day before, opened with Edit
// on the Messages tab: the website's DayBeforeDialog
// (src/components/day-before-dialog.tsx). Its words are set, so each guest
// gets the event as it is that day and what they signed up for. The host can
// add a note, leave guests out, or turn it off, and sees the email under it as
// they type.

import { router, Stack } from "expo-router";
import { useState } from "react";

import { addDays, MAX_DAY_BEFORE_NOTE_LENGTH } from "@shared/event-updates";
import { formatShortEventDate } from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";
import { automaticGuests, dayBeforeGroup, skippedIds } from "@shared/message-timeline";

import { AutomaticGuests, sameSkip } from "@/components/event/automatic-guests";
import { EventEditScreen } from "@/components/event/edit-screen";
import { ActionEmailPreview } from "@/components/event/email-preview";
import { KeyboardScrollView } from "@/components/keyboard";
import { showToast } from "@/components/toast";
import { Button, Field, haptic, SwitchRow, Text } from "@/components/ui";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { errorMessage } from "@/lib/data";
import { canLeaveOutGuests } from "@/lib/event-sends-data";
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
  // As it was when the screen opened. Saving loads the event again.
  const [saved] = useState(() => ({
    on: event.remind_day_before !== false,
    note: event.day_before_note ?? "",
    skip: new Set(skippedIds("day_before", event)) as ReadonlySet<string>,
  }));
  const [on, setOn] = useState(saved.on);
  const [note, setNote] = useState(saved.note);
  const [skip, setSkip] = useState(saved.skip);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changes = {
    ...(on !== saved.on && { on }),
    ...(note !== saved.note && { note }),
    ...(!sameSkip(skip, saved.skip) && { skip: [...skip] }),
  };
  const changed = Object.keys(changes).length > 0;
  const leave = useUnsavedChangesWarning(changed);
  const date = event.event_date ? addDays(event.event_date, -1) : null;
  const list = date ? automaticGuests("day_before", data.guests, skip, date, event) : null;
  const first = list?.emailed.find((g) => !g.off);
  const leavesOut = canLeaveOutGuests(data);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await run("eventSends.saveDayBeforeReminder", event.id, changes);
      haptic("success");
      showToast(on ? "Reminder saved" : "Reminder turned off");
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
          headerRight: () => <Button title="Save" size="small" loading={saving} disabled={!changed} onPress={save} />,
        }}
      />
      <KeyboardScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.md, paddingBottom: 80 })}
      >
        <SwitchRow
          label="Send this reminder"
          description={date ? `${formatShortEventDate(date)}, the day before` : undefined}
          value={on}
          onValueChange={setOn}
        />
        {error ? (
          <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        {list && date ? (
          <AutomaticGuests group={dayBeforeGroup(event, date)} guests={list} skip={skip} onChange={leavesOut ? setSkip : undefined} />
        ) : null}
        <Field
          label="Your note"
          value={note}
          onChangeText={setNote}
          multiline
          maxLength={MAX_DAY_BEFORE_NOTE_LENGTH}
          placeholder="Parking is behind the building."
        />
        <ActionEmailPreview
          action="emailPreviews.previewDayBeforeReminder"
          args={[event.id, { note, guestIds: first?.covers ?? [], readerId: first?.id }]}
          showSubject
          hideIfMissing
        />
      </KeyboardScrollView>
    </>
  );
}
