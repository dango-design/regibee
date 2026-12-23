// The first thing on the app's Planning tab: the countdown, the place, the
// guests, the theme and the costs, each opening its own part, then what to do
// next, the day, what's left to get, ready to tick right here, and who's
// helping, to send each person their part. The hosts' notes are folded away
// until someone opens one. The website's is in
// src/components/event-planning/summary.tsx.

import { useMemo, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Share, StyleSheet, View } from "react-native";
import { Image } from "expo-image";

import { costLines, dayRows, daysBetween, formatClock, formatDollars, formatPlanDate, likelyTotal, runsTime, shortName, sortByDue, splitCosts, venueFit, type PlanNote } from "@shared/event-planning";
import { handOut, helperLine, helperText, planHelpers, type Helper, type HelperInput } from "@shared/event-planning-helper";
import { sceneForTheme } from "@shared/event-plan-scene";
import { eventScene, scenePicture } from "@shared/event-scenes";
import type { EventTab } from "@shared/event-tabs";
import { iconFor, timeIcon, type PlanIcon } from "@shared/plan-icons";

import { Icon } from "@/components/icon";
import { Button, haptic, ProgressBar, Text } from "@/components/ui";
import { SITE_URL } from "@/lib/supabase";
import { radius, spacing, useTheme } from "@/lib/theme";

import { roughly } from "./costs";
import { EmptyList, Face, OpenRow, QuickAdd, RowLine, RowList, SavedText, WhoseFilter } from "./controls";
import { HeadcountNotice } from "./headcount";
import { filterPerson, newId, shownBy, useEmptyText, usePlan, type PlanSection } from "./plan-context";
import { IconTile } from "./plan-icons";
import { SupplyTile, useShownSupplies, useSupplies } from "./supplies";
import { ThemeColors } from "./theme";
import { TodoList, TodoSuggestions, useAddTodo, useShownTodos, useTodos } from "./todos";

/** How many to-dos and supplies show before "See all". */
const FEW_TODOS = 5;
const FEW_SUPPLIES = 6;

export function PlanSummary({ onOpenTab, place }: { onOpenTab: (tab: EventTab) => void; place: { name: string | null } }) {
  const { canEdit } = usePlan();
  return (
    <View style={{ gap: spacing.xl }}>
      <View style={{ gap: spacing.md }}>
        <Countdown />
        <Glance onOpenTab={onOpenTab} placeName={place.name} />
      </View>
      <WhoseFilter />
      {canEdit ? <HeadcountNotice /> : null}
      <NextUp onOpenTab={onOpenTab} />
      <TheDay />
      <StillToGet />
      <Helpers />
      <Notes />
    </View>
  );
}

/**
 * How many days are left and how much is done, over the theme's picture: the
 * invitation scene named like the theme, or the invitation's own.
 */
function Countdown() {
  const theme = useTheme();
  const { plan, canEdit, go, ready, eventDate, today, sceneInUse } = usePlan();
  const done = plan.todos.filter((t) => t.status === "done").length;
  const left = eventDate ? daysBetween(today, eventDate) : null;
  const days = left !== null && left >= 0 ? left : null;
  const change = canEdit && ready !== null;
  if (days === null && plan.todos.length === 0 && !change) return null;
  const scene = sceneForTheme(plan.theme.name) ?? eventScene(sceneInUse);
  return (
    <View style={[styles.hero, { backgroundColor: theme.tintSoft }, scene ? styles.heroPicture : null]}>
      {scene ? (
        <Image
          source={{ uri: `${SITE_URL}${scenePicture(scene.id, "wide")}` }}
          contentFit="cover"
          contentPosition="bottom"
          style={StyleSheet.absoluteFill}
          accessible={false}
        />
      ) : null}
      {days !== null || plan.todos.length > 0 ? (
        <View style={[{ gap: spacing.sm }, scene ? [styles.heroCard, { backgroundColor: theme.surface }] : null]}>
          <Text variant="display" style={{ fontSize: 28, lineHeight: 34 }}>
            {days === null ? "To-dos done" : days === 0 ? "It's today" : days === 1 ? "1 day to go" : `${days} days to go`}
          </Text>
          {/* What the ready-made plan was made for. */}
          {ready?.choices ? (
            <Text variant="subhead" tone="secondary">
              {ready.kind.line(ready.choices)}
            </Text>
          ) : null}
          {plan.todos.length > 0 ? (
            <View
              accessible
              accessibilityLabel={done === plan.todos.length ? "Every to-do is done" : `${done} of ${plan.todos.length} to-dos done`}
              style={{ gap: 6 }}
            >
              <ProgressBar value={done / plan.todos.length} color={theme.success} />
              <Text variant="footnote" tone="secondary">
                {done} of {plan.todos.length} to-dos done
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}
      {change ? (
        <Button
          title={ready.choices ? "Change the plan" : "Ready-made plan"}
          icon="sparkles"
          variant="secondary"
          size="small"
          style={{ alignSelf: scene ? "center" : "flex-start" }}
          onPress={() => go("setup")}
        />
      ) : null}
    </View>
  );
}

/** A heading with a link to the whole list. */
function Block({ title, all, to, aside, children }: { title: string; all?: string; to: PlanSection; aside?: ReactNode; children: ReactNode }) {
  const { go } = usePlan();
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md }}>
        <Text variant="headline" accessibilityRole="header">
          {title}
        </Text>
        <View style={{ flexDirection: "row", gap: spacing.lg }}>
          {aside}
          {all ? (
            <Text
              variant="subhead"
              tone="tint"
              accessibilityRole="link"
              onPress={() => {
                haptic();
                go(to);
              }}
              style={{ fontWeight: "600" }}
            >
              {all}
            </Text>
          ) : null}
        </View>
      </View>
      {children}
    </View>
  );
}

function NextUp({ onOpenTab }: { onOpenTab: (tab: EventTab) => void }) {
  const { plan } = usePlan();
  const emptyText = useEmptyText("Every to-do is done.");
  const actions = useTodos();
  const { add, parts } = useAddTodo();
  const [open, setOpen] = useState<string | null>(null);
  // One that was just ticked stays for a moment, then the next one takes its place.
  const left = sortByDue(useShownTodos().filter((todo) => todo.status !== "done" || actions.settling[todo.id]));
  const few = left.filter((todo, i) => i < FEW_TODOS || todo.id === open);
  return (
    <Block title="Next up" to="todos" all={plan.todos.length > 0 ? (left.length > few.length ? `See all ${left.length}` : "See all") : undefined}>
      {few.length > 0 ? (
        <TodoList todos={few} actions={actions} open={open} setOpen={setOpen} onOpenTab={onOpenTab} />
      ) : plan.todos.length === 0 ? (
        <EmptyList text="What has to happen before the party?">
          <TodoSuggestions />
        </EmptyList>
      ) : (
        <EmptyList text={emptyText} />
      )}
      <QuickAdd label="Add a to-do" hint="Order the cake friday @name" read={parts} onAdd={(text, plain) => setOpen(add(text, plain))} />
    </Block>
  );
}

function StillToGet() {
  const { plan, go } = usePlan();
  const actions = useSupplies();
  // Ones ticked here stay until the host leaves, so the list doesn't move under a finger.
  const [gotBefore] = useState(() => new Set(plan.supplies.filter((s) => s.got).map((s) => s.id)));
  const left = useShownSupplies().filter((supply) => !gotBefore.has(supply.id) && (!supply.got || supply.source !== "place"));
  if (left.length === 0) return null;
  return (
    <Block title="Still to get" to="supplies" all={left.length > FEW_SUPPLIES ? `See all ${left.length}` : "See all"}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {left.slice(0, FEW_SUPPLIES).map((supply) => (
          <SupplyTile key={supply.id} supply={supply} actions={actions} onOpen={() => go("supplies", supply.id)} />
        ))}
      </View>
    </Block>
  );
}

/** Everyone else who has something on the plan, and a button to send each of them their part (@shared/event-planning-helper). */
function Helpers() {
  const { plan, me, hosts, filter, eventDate, startTime, endTime, eventPlace } = usePlan();
  const input = useMemo(() => ({ plan, eventDate, startTime, endTime, eventPlace }), [plan, eventDate, startTime, endTime, eventPlace]);
  const person = filterPerson(filter);
  const helpers = useMemo(() => planHelpers(input, { me, hosts }), [input, me, hosts]).filter((helper) => person === null || helper.key === person);
  if (helpers.length === 0) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="headline" accessibilityRole="header">
        Helpers
      </Text>
      <RowList>
        {helpers.map((helper, i) => (
          <View key={helper.key}>
            {i > 0 ? <RowLine /> : null}
            <HelperRow helper={helper} input={input} />
          </View>
        ))}
      </RowList>
    </View>
  );
}

function HelperRow({ helper, input }: { helper: Helper; input: HelperInput }) {
  const theme = useTheme();
  const { update, canEdit, nameOf, today, eventName, eventWhen } = usePlan();
  const [open, setOpen] = useState(false);
  const { key, sent } = helper;
  const name = nameOf(key);
  const text = helperText(helper, input, { title: eventName, when: eventWhen });
  const send = async () => {
    haptic();
    try {
      const { action } = await Share.share({ title: eventName, message: text });
      // An iPhone says when the share sheet was closed with nothing picked. Android never does.
      if (action === Share.dismissedAction) return;
    } catch {
      return;
    }
    const part = handOut(input, key, today);
    update((p) => ({ ...p, handedOut: { ...p.handedOut, [key]: part } }));
  };
  return (
    <View>
      <View style={styles.helper}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => {
            haptic();
            setOpen(!open);
          }}
          style={({ pressed }) => [styles.helperName, { opacity: pressed ? 0.6 : 1 }]}
        >
          <Face who={key} size={32} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="body" numberOfLines={1} style={{ fontWeight: "500" }}>
              {name}
            </Text>
            <Text variant="footnote" tone="tertiary">
              {helperLine(helper)}
            </Text>
            {sent ? (
              <Text variant="footnote" tone="tertiary" style={sent.changed ? { fontWeight: "600", color: theme.onAccentSoft } : undefined}>
                {sent.changed ? `Changed since ${formatPlanDate(sent.on)}` : `Sent ${formatPlanDate(sent.on)}`}
              </Text>
            ) : null}
          </View>
        </Pressable>
        {canEdit ? (
          <Button
            title={sent ? "Send again" : "Send"}
            // Once it's sent there's nothing to do until it changes.
            variant={!sent || sent.changed ? "secondary" : "ghost"}
            size="small"
            accessibilityLabel={`${sent ? "Send again" : "Send"}, ${shortName(key, name)}'s part`}
            onPress={() => void send()}
          />
        ) : null}
      </View>
      {open ? (
        <View style={[styles.helperText, { backgroundColor: theme.surfaceAlt }]}>
          <Text variant="footnote" tone="secondary" selectable>
            {text}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** The day at a glance: an icon for each time, in a row that scrolls sideways. */
function TheDay() {
  const theme = useTheme();
  const { plan, filter, startTime, endTime, go } = usePlan();
  const rows = dayRows(plan.schedule, startTime, endTime)
    .map(({ row }) => row)
    .filter((row) => {
      const who = runsTime(row, plan);
      return shownBy(filter, who ? [who] : [], who === null);
    });
  if (rows.length === 0) return null;
  return (
    <Block
      title="The day"
      to="schedule"
      all="See all"
      aside={
        <Text
          variant="subhead"
          tone="tint"
          accessibilityRole="link"
          onPress={() => {
            haptic();
            go("sheet");
          }}
          style={{ fontWeight: "600" }}
        >
          Day-of sheet
        </Text>
      }
    >
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.day, { borderColor: theme.border, backgroundColor: theme.surface }]} contentContainerStyle={{ padding: spacing.sm, gap: 4 }}>
        {rows.map((row) => (
          <Pressable
            key={row.id}
            accessibilityRole="button"
            accessibilityLabel={`${formatClock(row.time)}, ${row.label}`}
            onPress={() => {
              haptic();
              go("schedule", row.id);
            }}
            style={({ pressed }) => [styles.dayItem, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Text variant="caption" tone="tertiary">
              {formatClock(row.time)}
            </Text>
            <IconTile icon={timeIcon(row, plan)} size={44} round />
            <Text variant="footnote" numberOfLines={2} style={{ textAlign: "center", fontWeight: "500" }}>
              {row.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </Block>
  );
}

// ── At a glance ──────────────────────────────────────────────

function GlanceCard({
  icon,
  title,
  sub,
  below,
  set = true,
  onPress,
}: {
  icon: PlanIcon;
  title: string;
  sub?: string | false | null | 0;
  /** In place of `sub`, such as the theme's colors. */
  below?: ReactNode;
  set?: boolean;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const body = (
    <>
      <IconTile icon={icon} size={36} faded={!set} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="subhead" numberOfLines={1} tone={set ? "primary" : "secondary"} style={{ fontWeight: "600" }}>
          {title}
        </Text>
        {sub ? (
          <Text variant="footnote" tone="tertiary" numberOfLines={1}>
            {sub}
          </Text>
        ) : (
          below
        )}
      </View>
    </>
  );
  const style = [styles.glance, { borderColor: theme.border, backgroundColor: theme.surface }];
  if (!onPress) return <View style={style}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [...style, { opacity: pressed ? 0.7 : 1 }]}
    >
      {body}
      <Icon name="chevronRight" size={12} color={theme.textTertiary} />
    </Pressable>
  );
}

/** The place, the guests, the theme and the costs, each a step from its own place. */
function Glance({ onOpenTab, placeName }: { onOpenTab: (tab: EventTab) => void; placeName: string | null }) {
  const { plan, count, hosts, go } = usePlan();
  const place = plan.venues.find((v) => v.id === plan.pickedVenue);
  const fit = place ? venueFit(place.fits, count) : null;
  // With nothing picked here, the place on the invitation is the one.
  const shownPlace = place?.name ?? (plan.venues.length === 0 ? placeName : null);
  const splitters = plan.splitBetween ?? hosts;
  const { total, each } = splitCosts(costLines(plan), splitters);
  const likely = likelyTotal(plan);
  const { theme } = plan;
  return (
    <View style={styles.glanceGrid}>
      <GlanceCard
        icon={{ name: "pin", tone: "place" }}
        title={shownPlace ?? "Pick a place"}
        set={shownPlace !== null}
        sub={
          place
            ? fit === "small"
              ? "Too small"
              : fit === "tight"
                ? "Tight if all come"
                : place.fits && `Fits about ${place.fits}`
            : plan.venues.length > 0 && `${plan.venues.length} to choose from`
        }
        onPress={() => go("place")}
      />
      <GlanceCard
        icon={{ name: "guests", tone: "people" }}
        title={`${count.coming} going`}
        sub={count.waiting > 0 ? `${count.waiting} to answer` : count.kids > 0 && `${count.kids} ${count.kids === 1 ? "child" : "children"}`}
        onPress={() => onOpenTab("guests")}
      />
      <GlanceCard
        icon={{ name: "paint", tone: "decor" }}
        title={theme.name || "Choose a theme"}
        set={theme.name !== ""}
        below={theme.colors.length > 0 ? <ThemeColors colors={theme.colors} size={14} /> : null}
        onPress={() => go("theme")}
      />
      <GlanceCard
        icon={{ name: "wallet", tone: "food" }}
        title={total > 0 ? `${formatDollars(total)} spent` : likely > 0 ? `About ${formatDollars(roughly(likely))}` : "No costs yet"}
        sub={total > 0 && (likely > total ? `of about ${formatDollars(roughly(likely))}` : splitters.length > 1 && `${formatDollars(each)} each`)}
        set={total > 0 || likely > 0}
        onPress={() => go("costs")}
      />
    </View>
  );
}

// ── Notes ────────────────────────────────────────────────────

function Notes() {
  const { plan, update, canEdit } = usePlan();
  const [open, setOpen] = useState<string | null>(null);
  if (plan.notes.length === 0 && !canEdit) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="headline" accessibilityRole="header">
        Good to know
      </Text>
      {plan.notes.length > 0 ? (
        <RowList>
          {plan.notes.map((note, i) => (
            <View key={note.id}>
              {i > 0 ? <RowLine /> : null}
              <NoteRow note={note} open={open === note.id} onToggle={() => setOpen(open === note.id ? null : note.id)} />
            </View>
          ))}
        </RowList>
      ) : null}
      <QuickAdd
        label="Add a note"
        onAdd={(text) => {
          const id = newId();
          update((p) => ({
            ...p,
            // A long one keeps all its words: the title only holds 100.
            notes: [...p.notes, { id, title: text.slice(0, 100), body: text.length > 100 ? text : "", onSheet: false, key: null }],
          }));
          // Open, to write more.
          setOpen(id);
        }}
      />
    </View>
  );
}

function NoteRow({ note, open, onToggle }: { note: PlanNote; open: boolean; onToggle: () => void }) {
  const theme = useTheme();
  const { update, askRemove } = usePlan();
  const set = (change: Partial<PlanNote>) => update((p) => ({ ...p, notes: p.notes.map((n) => (n.id === note.id ? { ...n, ...change } : n)) }));
  if (open) {
    return (
      <OpenRow
        id={note.id}
        label={note.title}
        onClose={onToggle}
        actions={[
          {
            label: "Remove",
            icon: "trash",
            destructive: true,
            onPress: () =>
              askRemove({
                title: `Remove "${note.title}"?`,
                description: "The note is deleted.",
                onConfirm: () => update((p) => ({ ...p, notes: p.notes.filter((n) => n.id !== note.id) })),
              }),
          },
        ]}
      >
        <SavedText label="Title" value={note.title} onSave={(title) => set({ title })} required maxLength={100} bold />
        <SavedText label={`${note.title}: note`} value={note.body} onSave={(body) => set({ body })} placeholder="Write more" maxLength={4000} size={15} multiline />
      </OpenRow>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: false }}
      onPress={() => {
        haptic();
        onToggle();
      }}
      style={({ pressed }) => [styles.note, { opacity: pressed ? 0.6 : 1 }]}
    >
      <IconTile icon={iconFor(note.title) ?? { name: "notebook", tone: "day" }} size={28} />
      <Text variant="body" style={{ flex: 1, fontWeight: "500" }}>
        {note.title}
      </Text>
      <Icon name="chevronDown" size={14} color={theme.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, padding: spacing.lg, gap: spacing.md, overflow: "hidden" },
  heroPicture: { minHeight: 220, alignItems: "center", justifyContent: "center", padding: spacing.md },
  heroCard: { borderRadius: radius.lg, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, alignSelf: "stretch", maxWidth: 420 },
  glanceGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  glance: { flexGrow: 1, flexBasis: "45%", flexDirection: "row", alignItems: "center", gap: spacing.sm, borderRadius: radius.lg, borderWidth: 1, padding: spacing.md },
  day: { borderRadius: radius.lg, borderWidth: 1 },
  dayItem: { width: 92, alignItems: "center", gap: 6, paddingVertical: spacing.sm, paddingHorizontal: 4 },
  helper: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingRight: spacing.md },
  helperName: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingLeft: spacing.md, paddingVertical: spacing.sm, minHeight: 60 },
  helperText: { borderRadius: radius.md, padding: spacing.md, marginHorizontal: spacing.md, marginBottom: spacing.md },
  note: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, minHeight: 52 },
});
