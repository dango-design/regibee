// The day-of sheet on the app's Planning tab: one page for whoever helps on
// the day, who may be no host and have no account. It opens from the Schedule
// and from "The day" on the Summary. A host picks which notes go on it, then
// sends it through the phone's share sheet as text. What's on it is worked out
// in the shared daySheet (@shared/event-planning-sheet): no money and no link,
// since guests must never see the plan. The website's is in
// src/components/event-planning/day-sheet.tsx, which can also print it.

import { useMemo } from "react";
import { Share, StyleSheet, View } from "react-native";

import { formatEventDate, formatEventTime, type EventDetails } from "@shared/events";
import { daySheet, daySheetText, LIST_DOT } from "@shared/event-planning-sheet";
import { mapTimes } from "@shared/event-planning-map";

import { Button, haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

import { EmptyList, FilterChip } from "./controls";
import { VenueBoard } from "./map-board";
import { usePlan } from "./plan-context";

export function PlanDaySheet({ event }: { event: Pick<EventDetails, "title" | "event_date" | "start_time" | "end_time" | "time_zone"> }) {
  const theme = useTheme();
  const { plan, update, hosts, nameOf, eventDate, endTime, eventPlace, signupRows, canEdit, go, setFilter } = usePlan();
  // As the website's sheet says it (eventWhen in src/components/event-planning.tsx).
  const when = event.event_date ? [formatEventDate(event.event_date), formatEventTime(event)].filter(Boolean).join(" · ") : null;
  const sheet = useMemo(
    () => daySheet({ plan, title: event.title, when, eventDate, endTime, eventPlace, signupRows, nameOf }),
    [plan, event.title, when, eventDate, endTime, eventPlace, signupRows, nameOf],
  );
  const empty = sheet.times.length === 0 && sheet.people.length === 0 && sheet.maps.length === 0;
  const times = mapTimes(plan);

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.sm }}>
        <Text variant="title" accessibilityRole="header">
          Day-of sheet
        </Text>
        {!empty ? (
          <Button
            title="Share"
            icon="share"
            variant="secondary"
            size="small"
            style={{ alignSelf: "flex-start" }}
            onPress={() => {
              haptic();
              void Share.share({ title: sheet.title, message: daySheetText(sheet) });
            }}
          />
        ) : null}
      </View>

      {canEdit && !empty && plan.notes.length > 0 ? (
        <View accessibilityLabel="Notes on the sheet" style={{ gap: spacing.xs }}>
          <Text variant="footnote" tone="tertiary">
            Notes on the sheet
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {plan.notes.map((note) => (
              <FilterChip
                key={note.id}
                on={note.onSheet}
                label={note.title}
                onPress={() => update((p) => ({ ...p, notes: p.notes.map((n) => (n.id === note.id ? { ...n, onSheet: !note.onSheet } : n)) }))}
              />
            ))}
          </View>
        </View>
      ) : null}

      {sheet.leftOut > 0 && !empty ? (
        <Text variant="subhead" tone="tertiary">
          {sheet.leftOut === 1 ? "1 supply has no one yet, so it isn't here." : `${sheet.leftOut} supplies have no one yet, so they aren't here.`}{" "}
          <Text
            variant="subhead"
            tone="tint"
            accessibilityRole="link"
            style={{ fontWeight: "600" }}
            onPress={() => {
              // A host planning alone has no filter to turn off again.
              if (hosts.length > 1) setFilter("open");
              go("supplies");
            }}
          >
            See supplies
          </Text>
        </Text>
      ) : null}

      {empty ? (
        <EmptyList text="Nothing on the schedule yet." />
      ) : (
        <View accessibilityLabel={`Day-of sheet for ${sheet.title}`} style={[styles.page, { borderColor: theme.border, backgroundColor: theme.surface }]}>
          <View style={{ gap: 4 }}>
            <Text variant="title">{sheet.title}</Text>
            {sheet.when ? <Text variant="subhead">{sheet.when}</Text> : null}
            {sheet.place ? (
              <Text variant="subhead">
                <Text variant="subhead" style={{ fontWeight: "600" }}>
                  {sheet.place.name}
                </Text>
                {sheet.place.address.length > 0 ? <Text variant="subhead" tone="secondary">{` · ${sheet.place.address.join(", ")}`}</Text> : null}
              </Text>
            ) : null}
          </View>

          {sheet.times.length > 0 ? (
            <View style={{ gap: spacing.xs }}>
              <Text variant="headline">Schedule</Text>
              {sheet.times.map((row) => (
                <View key={row.id} style={[styles.time, { borderColor: theme.border }]}>
                  <Text variant="subhead" style={styles.clock}>
                    {row.time}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text variant="subhead">
                      {row.label}
                      {row.until ? <Text variant="subhead" tone="secondary">{`, ${row.until}`}</Text> : null}
                      {row.plays.length > 0 ? <Text variant="subhead" tone="secondary">{`: ${row.plays.join(", ")}`}</Text> : null}
                      {row.where ? <Text variant="subhead" tone="secondary">{` · ${row.where}`}</Text> : null}
                    </Text>
                    {row.who ? (
                      <Text variant="footnote" tone="secondary">
                        {row.who}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          {sheet.people.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              <Text variant="headline">Who does what</Text>
              {sheet.people.map((person) => (
                <View key={person.name}>
                  <Text variant="subhead" style={{ fontWeight: "600" }}>
                    {person.name}
                  </Text>
                  {person.brings.length > 0 ? (
                    <Text variant="subhead" tone="secondary">
                      Brings: {person.brings.join(LIST_DOT)}
                    </Text>
                  ) : null}
                  {person.does.length > 0 ? (
                    <Text variant="subhead" tone="secondary">
                      To do: {person.does.join(LIST_DOT)}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}

          {sheet.notes.length > 0 ? (
            <View style={{ gap: spacing.sm }}>
              {sheet.notes.map((note) => (
                <View key={note.id}>
                  <Text variant="subhead" style={{ fontWeight: "600" }}>
                    {note.title}
                  </Text>
                  {note.body ? (
                    <Text variant="subhead" tone="secondary">
                      {note.body}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}

          {sheet.maps.length > 0 ? (
            <View style={{ gap: spacing.md }}>
              <Text variant="headline">What goes where</Text>
              {sheet.maps.map((map) => (
                <View key={map.index} style={{ gap: spacing.xs }}>
                  {map.index >= 0 ? (
                    <Text variant="subhead" style={{ fontWeight: "600" }}>
                      {map.heading}
                    </Text>
                  ) : null}
                  {/* The list under it says the same in words. */}
                  <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                    <VenueBoard plan={plan} times={times} index={map.index} />
                  </View>
                  {map.moves.map((move) => (
                    <Text key={move.key} variant="footnote" tone="secondary">
                      <Text variant="footnote" style={{ fontWeight: "600" }}>
                        {move.what}:
                      </Text>{" "}
                      {move.how}
                    </Text>
                  ))}
                </View>
              ))}
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { borderRadius: radius.xl, borderWidth: 1, padding: spacing.lg, gap: spacing.lg },
  time: { flexDirection: "row", gap: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 6 },
  clock: { width: 72, textAlign: "right", fontWeight: "600", fontVariant: ["tabular-nums"] },
});
