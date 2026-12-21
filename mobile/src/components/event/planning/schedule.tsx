// The day's schedule on the app's Planning tab: before the party, the party
// and after. Something that stays out, like a photo corner, is one row at the
// time it's put out, and the first time at or after it's put away says so.
// The website's is in src/components/event-planning/schedule.tsx. The map of
// the place is only on the website for now.
//
// "Share the day-of sheet" sends the sheet as text through the phone's share
// sheet, for whoever helps on the day. It has no money in it and no link
// (@shared/event-planning-sheet).

import { useState } from "react";
import { Pressable, Share, StyleSheet, View } from "react-native";

import {
  activitiesAt,
  dayRows,
  formatClock,
  lengthLabel,
  newActivity,
  newTime,
  runsTime,
  suppliesAt,
  timeForActivity,
  timesFor,
  untilLabel,
  USUAL_START,
  type DayRow,
  type ScheduleRow,
} from "@shared/event-planning";
import { daySheet, daySheetText } from "@shared/event-planning-sheet";
import { nextTime, notYet, readTime, TIME_SUGGESTIONS } from "@shared/plan-quick-add";

import { ChoiceSheet } from "@/components/choice-sheet";
import { Button, haptic, Text } from "@/components/ui";
import { spacing, useTheme } from "@/lib/theme";

import { EmptyList, ListHeading, OpenRow, PersonPicker, PlanChip, PlanDateField, QuickAdd, RowLine, RowList, SavedText, Suggestions, Things, useFilterWho, WhoseFilter } from "./controls";
import { newId, shownBy, useEmptyText, usePlan } from "./plan-context";
import { activityIcon, IconTile, supplyIcon, timeIcon } from "./plan-icons";
import { LinkChip, PickSheet, SupplyLinks } from "./supplies";

const PARTS: { id: DayRow<ScheduleRow>["part"]; label: string }[] = [
  { id: "before", label: "Before the party" },
  { id: "party", label: "The party" },
  { id: "after", label: "After" },
];

export function PlanSchedule({ title, when, place }: { title: string; when: string | null; place: { name: string | null; address: string | null } }) {
  const { plan, update, askRemove, startTime, endTime, canEdit, filter, opened, eventDate, signupRows, nameOf } = usePlan();
  const emptyText = useEmptyText("Nothing on the schedule yet.");
  const who = useFilterWho();
  const [open, setOpen] = useState<string | null>(opened);
  const runs = (row: ScheduleRow) => runsTime(row, plan);
  const shown = plan.schedule.filter((row) => shownBy(filter, [runs(row)].filter((key) => key !== null), runs(row) === null));
  const day = dayRows(shown, startTime, endTime);
  const waiting = plan.activities.filter((a) => timesFor(a.id, plan.schedule).length === 0);
  const patch = (id: string, change: Partial<ScheduleRow>) => update((p) => ({ ...p, schedule: p.schedule.map((r) => (r.id === id ? { ...r, ...change } : r)) }));
  const read = (text: string) => {
    const typed = readTime(text, startTime);
    return { label: typed.label, time: typed.time ?? nextTime(plan.schedule.map((r) => r.time), startTime) };
  };

  const shareSheet = () => {
    haptic();
    const sheet = daySheet({ plan, title, when, eventDate, endTime, eventPlace: place, signupRows, nameOf });
    void Share.share({ message: daySheetText(sheet) });
  };

  return (
    <View style={{ gap: spacing.lg }}>
      {plan.schedule.length > 0 ? (
        <Button title="Share the day-of sheet" icon="share" variant="secondary" size="small" style={{ alignSelf: "flex-start" }} onPress={shareSheet} />
      ) : null}
      {plan.schedule.length > 0 ? <WhoseFilter /> : null}

      {shown.length === 0 ? (
        <EmptyList text={emptyText}>
          {plan.schedule.length === 0 ? (
            <Suggestions
              kind="time"
              items={notYet(TIME_SUGGESTIONS, plan.schedule).map((s) => s.label)}
              onAdd={(item) => {
                const { fromStart } = TIME_SUGGESTIONS.find((s) => s.label === item)!;
                // Its time follows the party's start until a host sets one.
                update((p) => ({ ...p, schedule: [...p.schedule, { ...newTime(startTime ?? USUAL_START, item, newId()), fromStart }] }));
              }}
            />
          ) : null}
        </EmptyList>
      ) : null}

      {PARTS.map(({ id: part, label }) => {
        const rows = day.filter((item) => item.part === part);
        if (rows.length === 0) return null;
        return (
          <View key={part} style={{ gap: spacing.sm }}>
            {/* With no start time, the day has no parts. */}
            {startTime ? <ListHeading title={label} /> : null}
            <RowList>
              {rows.map((item, i) => (
                <View key={item.row.id}>
                  {i > 0 ? <RowLine /> : null}
                  {open === item.row.id ? (
                    <OpenTime
                      row={item.row}
                      onPatch={(change) => patch(item.row.id, change)}
                      onClose={() => setOpen(null)}
                      onRemove={() =>
                        askRemove({
                          title: `Remove "${item.row.label}"?`,
                          description: "It comes off the schedule.",
                          onConfirm: () => update((p) => ({ ...p, schedule: p.schedule.filter((r) => r.id !== item.row.id) })),
                        })
                      }
                    />
                  ) : (
                    <TimeRow
                      item={item}
                      // Things put out together say the time once.
                      again={i > 0 && rows[i - 1].row.time === item.row.time && open !== rows[i - 1].row.id}
                      onPatch={(change) => patch(item.row.id, change)}
                      onOpen={() => setOpen(item.row.id)}
                    />
                  )}
                </View>
              ))}
            </RowList>
          </View>
        );
      })}

      <QuickAdd
        label="Add a time"
        hint="3:30 Cake"
        read={(text) => [{ key: "time", text: formatClock(read(text).time) }]}
        onAdd={(text, plain) => {
          const typed = read(text);
          const label = plain ? text : typed.label;
          // Typing an activity's name puts that activity on the schedule.
          const activity = plan.activities.find((a) => a.label.toLowerCase() === label.toLowerCase());
          const row = activity ? timeForActivity(activity, typed.time, newId()) : newTime(typed.time, label, newId());
          update((p) => ({ ...p, schedule: [...p.schedule, { ...row, who }] }));
        }}
      />

      {canEdit && waiting.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <ListHeading title="Not on the schedule yet" />
          <Suggestions
            kind="activity"
            items={waiting.map((a) => a.label)}
            onAdd={(item) => {
              const activity = waiting.find((a) => a.label === item)!;
              const id = newId();
              // One that runs all party is put out as guests arrive.
              const time = activity.minutes === 0 ? (startTime ?? USUAL_START) : nextTime(plan.schedule.map((r) => r.time), startTime);
              update((p) => ({ ...p, schedule: [...p.schedule, timeForActivity(activity, time, id)] }));
              // Its time is a guess, so it opens to be set.
              setOpen(id);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

function TimeRow({ item, again, onPatch, onOpen }: { item: DayRow<ScheduleRow>; again: boolean; onPatch: (change: Partial<ScheduleRow>) => void; onOpen: () => void }) {
  const theme = useTheme();
  const { plan, hosts, endTime } = usePlan();
  const { row, above, away } = item;
  const activities = activitiesAt(row, plan);
  // What the time is named after isn't said twice.
  const unsaid = (thing: { label: string }) => !row.label.toLowerCase().includes(thing.label.toLowerCase());
  const minutes = activities.reduce((sum, a) => sum + (a.minutes ?? 0), 0);
  const length = untilLabel(row, endTime) ?? (minutes > 0 ? lengthLabel(minutes) : null);
  const uses = [
    ...activities.filter(unsaid).map((a) => ({ id: a.id, label: a.label, icon: activityIcon(a) })),
    ...suppliesAt(row, plan)
      .filter(unsaid)
      .map((s) => ({ id: s.id, label: s.label, icon: supplyIcon(s) })),
  ];
  const putAway = away.map((out) => ({ id: out.id, label: out.label, icon: timeIcon(out, plan) }));
  const where = plan.areas.find((a) => a.id === row.areaId);
  // A picked person, or whoever runs its one activity.
  const runner = runsTime(row, plan);
  const facts = [length, where?.name].filter(Boolean);
  return (
    <View style={styles.row}>
      {/* Something that's out runs a green line down the side until it's put away. */}
      {above > 0 || row.until !== null ? <View style={[styles.rail, { backgroundColor: theme.success }]} /> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[formatClock(row.time), row.label, ...facts, uses.length > 0 && `Uses ${uses.map((u) => u.label).join(", ")}`, putAway.length > 0 && `Put away ${putAway.map((u) => u.label).join(", ")}`].filter(Boolean).join(", ")}
        accessibilityHint="Opens it"
        onPress={() => {
          haptic();
          onOpen();
        }}
        style={({ pressed }) => [styles.rowMain, { opacity: pressed ? 0.6 : 1 }]}
      >
        <Text variant="footnote" tone="tertiary" style={{ width: 64, fontVariant: ["tabular-nums"] }}>
          {again ? "" : formatClock(row.time)}
        </Text>
        <IconTile icon={timeIcon(row, plan)} size={36} round />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="body" style={{ fontWeight: "500" }}>
            {row.label}
          </Text>
          {facts.length > 0 ? (
            <Text variant="footnote" tone="tertiary">
              {facts.join(" · ")}
            </Text>
          ) : null}
          {uses.length > 0 || putAway.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
              <Things label="Uses" things={uses} />
              {putAway.length > 0 ? (
                <>
                  <Text variant="footnote" tone="success">
                    Put away
                  </Text>
                  <Things label="Put away" things={putAway} />
                </>
              ) : null}
            </View>
          ) : null}
        </View>
      </Pressable>
      {runner || hosts.length > 1 ? (
        <PersonPicker action="Who runs it" what={row.label} value={runner ? [runner] : []} onChange={(who) => onPatch({ who: who[0] ?? null })} compact />
      ) : null}
    </View>
  );
}

function OpenTime({ row, onPatch, onClose, onRemove }: { row: ScheduleRow; onPatch: (change: Partial<ScheduleRow>) => void; onClose: () => void; onRemove: () => void }) {
  const { plan, update, go, endTime } = usePlan();
  const [choosing, setChoosing] = useState<"until" | "activities" | "untilTime" | null>(null);
  const activities = activitiesAt(row, plan);
  const supplies = suppliesAt(row, plan).filter((s) => !row.supplyIds.includes(s.id));
  const until = untilLabel(row, endTime);
  return (
    <OpenRow label={row.label} onClose={onClose} actions={[{ label: "Remove", icon: "trash", destructive: true, onPress: onRemove }]}>
      <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "flex-start" }}>
        <IconTile icon={timeIcon(row, plan)} size={36} round />
        <View style={{ flex: 1 }}>
          <SavedText label="What happens" value={row.label} onSave={(label) => onPatch({ label })} onSubmit={onClose} required maxLength={100} size={18} bold />
        </View>
      </View>
      {/* A time a host sets stays put. Otherwise it follows the party's start. */}
      <PlanDateField label="Time" mode="time" value={row.time} clearable={false} onChange={(time) => time && time !== row.time && onPatch({ time, fromStart: null })} />
      {choosing === "untilTime" ? (
        <PlanDateField
          label="Put away at"
          mode="time"
          value={row.until && row.until !== "end" ? row.until : null}
          clearable={false}
          onChange={(time) => {
            if (time) onPatch({ until: time });
            setChoosing(null);
          }}
        />
      ) : null}
      <View style={styles.chips}>
        <PersonPicker action="Who runs it" what={row.label} value={row.who ? [row.who] : []} onChange={(who) => onPatch({ who: who[0] ?? null })} />
        <PlanChip label={until ?? "Stays out"} icon="hourglass" on={until !== null} onPress={() => setChoosing("until")} />
        <PlanChip
          label={activities.length === 0 ? "Activities" : `${activities.length} ${activities.length === 1 ? "activity" : "activities"}`}
          icon="games"
          on={activities.length > 0}
          onPress={() => setChoosing("activities")}
        />
      </View>
      <SupplyLinks what={row.label} value={row.supplyIds} onChange={(supplyIds) => onPatch({ supplyIds })} />
      {activities.length + supplies.length > 0 ? (
        <View style={styles.chips}>
          {activities.map((a) => (
            <LinkChip key={a.id} label={a.label} icon={activityIcon(a)} onPress={() => go("activities", a.id)} />
          ))}
          {/* What its activities need. */}
          {supplies.map((s) => (
            <LinkChip key={s.id} label={s.label} icon={supplyIcon(s)} done={s.got} onPress={() => go("supplies", s.id)} />
          ))}
        </View>
      ) : null}

      <ChoiceSheet
        visible={choosing === "until"}
        onClose={() => setChoosing(null)}
        title="Stays out"
        choices={[
          { key: "end", label: "Until the party ends", selected: row.until === "end", onPress: () => onPatch({ until: row.until === "end" ? null : "end" }) },
          {
            key: "time",
            label: "Until a time",
            detail: row.until && row.until !== "end" ? formatClock(row.until) : undefined,
            selected: row.until !== null && row.until !== "end",
            onPress: () => setTimeout(() => setChoosing("untilTime"), 0),
          },
          ...(row.until !== null ? [{ key: "off", label: "It doesn't stay out", onPress: () => onPatch({ until: null }) }] : []),
        ]}
      />
      <PickSheet
        visible={choosing === "activities"}
        onClose={() => setChoosing(null)}
        title="Activities"
        find="Find or add an activity"
        items={plan.activities.map((a) => ({ id: a.id, label: a.label, icon: activityIcon(a) }))}
        value={row.activityIds}
        onChange={(activityIds) => onPatch({ activityIds })}
        onCreate={(label) => {
          const id = newId();
          update((p) => ({ ...p, activities: [...p.activities, newActivity(label, id)] }));
          return id;
        }}
      />
    </OpenRow>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, minHeight: 60 },
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  rail: { position: "absolute", left: 0, top: 0, bottom: 0, width: 3 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, alignItems: "center" },
});
