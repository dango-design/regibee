// The games and activities on the app's Planning tab. An activity says how it
// works, how long it takes, who runs it and what it needs. A time on the
// schedule names it, so nothing is written twice. The website's are in
// src/components/event-planning/activities.tsx.

import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import {
  ACTIVITY_GROUP,
  formatClock,
  goesWithActivity,
  lengthLabel,
  newActivity,
  newTodo,
  sortSchedule,
  timeForActivity,
  timesFor,
  USUAL_START,
  withActivity,
  withoutActivity,
  type Activity,
} from "@shared/event-planning";
import { ACTIVITY_SUGGESTIONS, nextTime, notYet, readActivity } from "@shared/plan-quick-add";
import { activitiesOn, activityPlan, ideaOf, withReadyPlan } from "@shared/ready-plan";

import { ChoiceSheet } from "@/components/choice-sheet";
import { Icon } from "@/components/icon";
import { Sheet } from "@/components/sheet";
import { Button, haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

import { EmptyList, OpenRow, PersonPicker, PlanChip, PlanDateField, QuickAdd, RowLine, RowList, SavedText, SheetBody, Suggestions, Things, useFilterWho, WhoseFilter } from "./controls";
import { newId, shownBy, useEmptyText, usePlan } from "./plan-context";
import { activityIcon, IconTile, supplyIcon, timeIcon } from "./plan-icons";
import { LinkChip, SupplyLinks } from "./supplies";

/** Changes to one activity. */
function useActivities() {
  const { plan, update, askRemove, ready, go } = usePlan();
  return {
    patch: (id: string, change: Partial<Activity>) => update((p) => withActivity(p, id, change)),
    addTodo: (activity: Activity) => {
      const todo = { ...newTodo(`Get ready for ${activity.label}`.slice(0, 140), newId()), supplyIds: activity.supplyIds };
      update((p) => ({ ...p, todos: [...p.todos, todo] }));
      go("todos", todo.id);
    },
    remove: (activity: Activity) => {
      const { supplies } = goesWithActivity(plan, activity.id);
      const scheduled = timesFor(activity.id, plan.schedule).length > 0;
      const also = [scheduled && "its time on the schedule", supplies.length > 0 && (supplies.length === 1 ? "1 supply only it needs" : `${supplies.length} supplies only it needs`)].filter(Boolean);
      askRemove({
        title: `Remove "${activity.label}"?`,
        description: also.length > 0 ? `This also removes ${also.join(" and ")}.` : "It comes off the plan.",
        onConfirm: () => {
          // On a ready-made plan, shared things like pens and prizes are counted again without it.
          const idea = ideaOf(activity.key);
          const choices = ready?.choices;
          if (choices && idea && choices.activities.includes(idea)) ready.use({ ...choices, activities: choices.activities.filter((id) => id !== idea) });
          update((p) => withoutActivity(p, activity.id));
        },
      });
    },
  };
}

type ActivityActions = ReturnType<typeof useActivities>;

export function PlanActivities() {
  const { plan, update, filter, canEdit, ready, opened } = usePlan();
  const actions = useActivities();
  const who = useFilterWho();
  const emptyText = useEmptyText("No games or activities yet.");
  const [open, setOpen] = useState<string | null>(opened);
  const [ideas, setIdeas] = useState(false);
  const shown = plan.activities.filter((a) => shownBy(filter, a.who ? [a.who] : [], a.who === null));

  const add = (label: string, minutes: number | null) =>
    update((p) => ({ ...p, activities: [...p.activities, { ...newActivity(label, newId()), minutes, who }] }));

  return (
    <View style={{ gap: spacing.lg }}>
      {ready && canEdit ? <Button title="Ideas" icon="sparkles" variant="secondary" size="small" style={{ alignSelf: "flex-start" }} onPress={() => setIdeas(true)} /> : null}
      {plan.activities.length > 0 ? <WhoseFilter /> : null}

      {shown.length === 0 ? (
        <EmptyList text={emptyText}>
          {plan.activities.length === 0 && !ready ? (
            <Suggestions
              kind="activity"
              items={notYet(ACTIVITY_SUGGESTIONS, plan.activities).map((s) => s.label)}
              onAdd={(item) => add(item, ACTIVITY_SUGGESTIONS.find((s) => s.label === item)!.minutes)}
            />
          ) : null}
        </EmptyList>
      ) : (
        <RowList>
          {shown.map((activity, i) => (
            <View key={activity.id}>
              {i > 0 ? <RowLine /> : null}
              {open === activity.id ? (
                <OpenActivity activity={activity} actions={actions} onClose={() => setOpen(null)} />
              ) : (
                <ActivityRow activity={activity} actions={actions} onOpen={() => setOpen(activity.id)} />
              )}
            </View>
          ))}
        </RowList>
      )}
      {filter !== "open" ? (
        <QuickAdd
          label="Add a game or activity"
          hint="Trivia 20 min"
          read={(text) => {
            const length = lengthLabel(readActivity(text).minutes);
            return length ? [{ key: "minutes", text: length }] : [];
          }}
          onAdd={(text, plain) => {
            const typed = plain ? { label: text, minutes: null } : readActivity(text);
            add(typed.label, typed.minutes);
          }}
        />
      ) : null}
      {ready ? <ActivityIdeas visible={ideas} onClose={() => setIdeas(false)} /> : null}
    </View>
  );
}

function ActivityRow({ activity, actions, onOpen }: { activity: Activity; actions: ActivityActions; onOpen: () => void }) {
  const { plan, hosts } = usePlan();
  const times = timesFor(activity.id, plan.schedule);
  const supplies = plan.supplies.filter((s) => activity.supplyIds.includes(s.id));
  const got = supplies.filter((s) => s.got).length;
  const facts = [times.length > 0 && times.map((row) => formatClock(row.time)).join(", "), lengthLabel(activity.minutes), supplies.length > 0 && got === supplies.length && "Got everything"].filter(Boolean);
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens it"
        onPress={() => {
          haptic();
          onOpen();
        }}
        style={({ pressed }) => [styles.rowMain, { opacity: pressed ? 0.6 : 1 }]}
      >
        <IconTile icon={activityIcon(activity)} size={36} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="body" style={{ fontWeight: "500" }}>
            {activity.label}
          </Text>
          {facts.length > 0 ? (
            <Text variant="footnote" tone="tertiary">
              {facts.join(" · ")}
            </Text>
          ) : null}
          <Things label="Needs" things={supplies.map((s) => ({ id: s.id, label: s.label, icon: supplyIcon(s) }))} />
        </View>
      </Pressable>
      {activity.who || hosts.length > 1 ? (
        <PersonPicker
          action="Who runs it"
          what={activity.label}
          value={activity.who ? [activity.who] : []}
          onChange={(who) => actions.patch(activity.id, { who: who[0] ?? null })}
          compact
        />
      ) : null}
    </View>
  );
}

/** How long an activity can take, one tap each. */
const LENGTHS = [0, 10, 15, 20, 30, 45, 60];

function OpenActivity({ activity, actions, onClose }: { activity: Activity; actions: ActivityActions; onClose: () => void }) {
  const { plan, update, go, startTime } = usePlan();
  const [choosing, setChoosing] = useState<"length" | "time" | null>(null);
  const [newTime, setNewTime] = useState(false);
  const set = (change: Partial<Activity>) => actions.patch(activity.id, change);
  const times = timesFor(activity.id, plan.schedule);
  const length = lengthLabel(activity.minutes);
  // One that runs all party is put out as guests arrive.
  const usual = activity.minutes === 0 ? (startTime ?? USUAL_START) : nextTime(plan.schedule.map((row) => row.time), startTime);
  return (
    <OpenRow
      label={activity.label}
      onClose={onClose}
      actions={[
        { label: "Add a to-do for this", icon: "checklist", onPress: () => actions.addTodo(activity) },
        { label: "Remove", icon: "trash", destructive: true, onPress: () => actions.remove(activity) },
      ]}
    >
      <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "flex-start" }}>
        <IconTile icon={activityIcon(activity)} size={36} />
        <View style={{ flex: 1 }}>
          <SavedText label="Activity" value={activity.label} onSave={(label) => set({ label })} onSubmit={onClose} required maxLength={100} size={18} bold />
          <SavedText label="How it works" value={activity.about ?? ""} onSave={(about) => set({ about: about || null })} placeholder="How it works" maxLength={1000} size={15} multiline />
        </View>
      </View>
      <View style={styles.chips}>
        <PlanChip label={times.length > 0 ? times.map((row) => formatClock(row.time)).join(", ") : "When"} icon="clock" on={times.length > 0} onPress={() => setChoosing("time")} />
        <PlanChip label={length ?? "How long"} icon="hourglass" on={length !== null} onPress={() => setChoosing("length")} />
        <PersonPicker action="Who runs it" what={activity.label} value={activity.who ? [activity.who] : []} onChange={(who) => set({ who: who[0] ?? null })} />
      </View>
      {newTime ? (
        <PlanDateField
          label="A time of its own"
          mode="time"
          value={null}
          placeholder={formatClock(usual)}
          clearable={false}
          onChange={(time) => {
            if (time) update((p) => ({ ...p, schedule: [...p.schedule, timeForActivity(activity, time, newId())] }));
            setNewTime(false);
          }}
        />
      ) : null}
      <SupplyLinks what={activity.label} value={activity.supplyIds} onChange={(supplyIds) => set({ supplyIds })} group={ACTIVITY_GROUP} />
      {times.length > 0 ? (
        <View style={styles.chips}>
          {times.map((row) => (
            <LinkChip
              key={row.id}
              label={row.label === activity.label ? formatClock(row.time) : `${formatClock(row.time)} ${row.label}`}
              icon={timeIcon(row, plan)}
              onPress={() => go("schedule", row.id)}
            />
          ))}
        </View>
      ) : null}

      <ChoiceSheet
        visible={choosing === "length"}
        onClose={() => setChoosing(null)}
        title="How long"
        choices={LENGTHS.map((choice) => ({
          label: lengthLabel(choice)!,
          selected: choice === activity.minutes,
          onPress: () => set({ minutes: choice === activity.minutes ? null : choice }),
        }))}
      />
      <ChoiceSheet
        visible={choosing === "time"}
        onClose={() => setChoosing(null)}
        title="When"
        message="Add it to a time on the schedule, or give it one of its own."
        choices={[
          { key: "own", label: "A time of its own", detail: formatClock(usual), onPress: () => setNewTime(true) },
          ...sortSchedule(plan.schedule).map((row) => {
            const on = row.activityIds.includes(activity.id);
            return {
              key: row.id,
              label: row.label,
              detail: formatClock(row.time),
              selected: on,
              onPress: () =>
                update((p) => ({
                  ...p,
                  schedule: p.schedule.map((r) => (r.id === row.id ? { ...r, activityIds: on ? r.activityIds.filter((id) => id !== activity.id) : [...r.activityIds, activity.id] } : r)),
                })),
            };
          }),
        ]}
      />
    </OpenRow>
  );
}

// ── Ideas, for an event with a ready-made plan ───────────────

/** The ready-made plan's activities, to add one at a time. Adding one puts what it takes on the supplies. */
function ActivityIdeas({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const theme = useTheme();
  const { plan, ready, update, today, count } = usePlan();
  const [how, setHow] = useState<string | null>(null);
  if (!ready) return null;
  const { kind, choices } = ready;
  const ideas = kind.activitiesFor(ready.start);
  const added = activitiesOn(plan);
  const people = choices ? kind.players(choices) : Math.max(count.coming, 1);
  const add = (id: string) => {
    haptic("success");
    if (choices) return ready.use({ ...choices, activities: [...choices.activities.filter((a) => a !== id), id] });
    // They go one after another, 45 minutes in.
    const taken = plan.schedule.filter((row) => row.key?.startsWith("time.activity.")).length * 15;
    update((p) => withReadyPlan(p, activityPlan(kind.activities.find((a) => a.id === id), people, 45 + taken), null, { newId, today, starter: p.starter }));
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Activity ideas">
      <SheetBody>
        <Text variant="footnote" tone="tertiary">
          Adding one puts what it takes on your supplies, counted for {people} {people === 1 ? "person" : "people"}.
        </Text>
        {ideas.map((idea) => {
          const isAdded = added.includes(idea.id);
          const showing = how === idea.id;
          return (
            <View key={idea.id} style={[styles.idea, { borderColor: theme.border }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: showing }}
                onPress={() => setHow(showing ? null : idea.id)}
                style={{ flexDirection: "row", gap: spacing.md, alignItems: "center", flex: 1 }}
              >
                <IconTile icon={activityIcon({ label: idea.name })} size={36} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="body" style={{ fontWeight: "600" }}>
                    {idea.name}
                  </Text>
                  <Text variant="footnote" tone="tertiary">
                    {[lengthLabel(idea.minutes), idea.about].filter(Boolean).join(" · ")}
                  </Text>
                  {showing
                    ? idea.how.map((step, i) => (
                        <Text key={i} variant="footnote" tone="secondary">
                          {i + 1}. {step}
                        </Text>
                      ))
                    : null}
                </View>
              </Pressable>
              {isAdded ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Icon name="check" size={14} color={theme.success} />
                  <Text variant="footnote" tone="success">
                    Added
                  </Text>
                </View>
              ) : (
                <Button title="Add" size="small" variant="secondary" accessibilityLabel={`Add ${idea.name}`} onPress={() => add(idea.id)} />
              )}
            </View>
          );
        })}
      </SheetBody>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, minHeight: 60 },
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, alignItems: "center" },
  idea: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.md, borderWidth: 1, padding: spacing.md, marginBottom: spacing.sm },
});
