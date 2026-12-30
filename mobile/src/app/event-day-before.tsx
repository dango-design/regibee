// The reminder Regibee sends guests before the event, opened with Edit
// on the Messages tab: the website's DayBeforeDialog
// (src/components/day-before-dialog.tsx). Its words are set, so each guest
// gets the event as it is that day and what they signed up for. The host can
// add a note, pick the day it goes, leave guests out, or turn it off, and sees the email under it as
// they type.

import { router, Stack } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { addDays, dateIn, dayBeforeDays, MAX_DAY_BEFORE_NOTE_LENGTH } from "@shared/event-updates";
import { formatShortEventDate } from "@shared/events";
import type { EventPageData } from "@shared/events-page-types";
import { automaticGuests, dayBeforeChoices, dayBeforeGroup, skippedIds } from "@shared/message-timeline";

import { ChoiceSheet } from "@/components/choice-sheet";
import { AutomaticGuests, sameSkip } from "@/components/event/automatic-guests";
import { EventEditScreen } from "@/components/event/edit-screen";
import { ActionEmailPreview } from "@/components/event/email-preview";
import { KeyboardScrollView } from "@/components/keyboard";
import { showToast } from "@/components/toast";
import { Button, Field, haptic, SwitchRow, Text } from "@/components/ui";
import { useUnsavedChangesWarning } from "@/components/unsaved-changes-warning";
import { ValueRow } from "@/components/value-row";
import { errorMessage } from "@/lib/data";
import { canLeaveOutGuests } from "@/lib/event-sends-data";
import { useRunEventAction } from "@/lib/events-data";
import { pageContent } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";

export default function EventDayBeforeScreen() {
  return <EventEditScreen>{(data) => <NoteForm data={data} />}</EventEditScreen>;
}

const dayLabel = (days: number) => `${days === 1 ? "The day" : `${days} days`} before the event`;

function NoteForm({ data }: { data: EventPageData }) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const { event } = data;
  // As it was when the screen opened. Saving loads the event again.
  const [saved] = useState(() => ({
    on: event.remind_day_before !== false,
    today: dateIn(event.time_zone, new Date()),
    days: dayBeforeDays(event, dateIn(event.time_zone, new Date())),
    note: event.day_before_note ?? "",
    skip: new Set(skippedIds("day_before", event)) as ReadonlySet<string>,
  }));
  const [on, setOn] = useState(saved.on);
  const [days, setDays] = useState(saved.days);
  const [choosing, setChoosing] = useState(false);
  const [note, setNote] = useState(saved.note);
  const [skip, setSkip] = useState(saved.skip);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changes = {
    ...(on !== saved.on && { on }),
    ...(days !== saved.days && { days }),
    ...(note !== saved.note && { note }),
    ...(!sameSkip(skip, saved.skip) && { skip: [...skip] }),
  };
  const changed = Object.keys(changes).length > 0;
  const leave = useUnsavedChangesWarning(changed);
  const date = event.event_date ? addDays(event.event_date, -days) : null;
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
          title: "Event reminder",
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
          value={on}
          onValueChange={setOn}
        />
        {date ? (
          <View style={{ gap: spacing.sm }}>
            <ValueRow label="When" value={formatShortEventDate(date)} onPress={() => setChoosing(true)} />
            <Text variant="footnote" tone="tertiary">
              {dayLabel(days)}.
            </Text>
          </View>
        ) : null}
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
          args={[event.id, { note, days, guestIds: first?.covers ?? [], readerId: first?.id }]}
          showSubject
          hideIfMissing
        />
      </KeyboardScrollView>
      {event.event_date ? (
        <ChoiceSheet
          visible={choosing}
          onClose={() => setChoosing(false)}
          title="When"
          choices={dayBeforeChoices({ eventDate: event.event_date, today: saved.today, days: saved.days }).map((choice) => ({
            key: String(choice.days),
            label: formatShortEventDate(choice.date),
            detail: dayLabel(choice.days),
            selected: choice.days === days,
            onPress: () => setDays(choice.days),
          }))}
        />
      ) : null}
    </>
  );
}
