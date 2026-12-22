// The Planning tab on an event's screen for its hosts: a summary, to-dos,
// supplies, games and activities, the day's schedule and costs. The places
// being considered and the theme open from the Summary, and the map and the
// day-of sheet from the Schedule. The website's is EventPlanningPanel
// (src/components/event-planning-panel.tsx), and the rules are in "Planning an
// event" (.claude/rules/event-planning.md). Only hosts ever see a plan: the
// event's host loader is the only one that reads it.
//
// A baby shower or a birthday starts with a ready-made plan: while nothing is
// on the plan, the tab opens on its choices, to use as they are or change.

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View, type HostInstance } from "react-native";

import type { EventPlan } from "@shared/event-planning";
import type { EventPageData } from "@shared/events-page-types";
import type { EventTab } from "@shared/event-tabs";

import { Icon } from "@/components/icon";
import { haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

import { PlanActivities } from "./activities";
import { PlanCosts } from "./costs";
import { PlanDaySheet } from "./day-sheet";
import { PlanMap } from "./map";
import { PlanPlace } from "./place";
import { OPENS_FROM, PlanProvider, usePlan, useStarting, type AskedPart, type PlanSection } from "./plan-context";
import { ReadySetup, type SetupDraft } from "./ready-setup";
import { PlanSchedule } from "./schedule";
import { PlanSummary } from "./summary";
import { PlanSupplies } from "./supplies";
import { PlanTheme } from "./theme";
import { PlanTodos } from "./todos";

/** The parts in the row at the top. */
const SECTIONS: { id: PlanSection; label: string }[] = [
  { id: "summary", label: "Summary" },
  { id: "todos", label: "To-dos" },
  { id: "supplies", label: "Supplies" },
  { id: "activities", label: "Activities" },
  { id: "schedule", label: "Schedule" },
  { id: "costs", label: "Costs" },
];

export function PlanningPanel({
  data,
  asked = null,
  onOpenTab,
  onMove,
  onReveal,
  onShown,
}: {
  data: EventPageData;
  /** The part a link on another tab opened, like a due to-do on the Overview. A new object each time. */
  asked?: AskedPart | null;
  onOpenTab: (tab: EventTab) => void;
  /** Called when another part opens, so the screen can show its top. */
  onMove?: () => void;
  /** Scrolls the screen so a row a link opened is in view. */
  onReveal?: (view: HostInstance) => void;
  /** Called with the plan on screen, when the tab opens and each time it changes, before it's saved. */
  onShown?: (plan: EventPlan) => void;
}) {
  if (!data.plan) return null;
  return (
    <PlanProvider data={data} asked={asked} reveal={onReveal ?? (() => {})} onShown={onShown}>
      <Parts data={data} onOpenTab={onOpenTab} onMove={onMove} />
    </PlanProvider>
  );
}

function Parts({ data, onOpenTab, onMove }: { data: EventPageData; onOpenTab: (tab: EventTab) => void; onMove?: () => void }) {
  const { section, opened, go, plan, ready, canEdit, status } = usePlan();
  const starting = useStarting();
  const [draft, setDraft] = useState<SetupDraft | null>(null);
  const { event } = data;
  const place = { name: event.location_name, address: event.location_address };

  // Moving to another part starts it at its top, unless a link opened a row on it.
  // `onMove` is a new function each time the event's screen draws, as it does
  // after every save, so the effect must not run again because of it.
  const toTop = useEffectEvent(() => onMove?.());
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!opened) toTop();
  }, [section, opened]);

  const counts: Partial<Record<PlanSection, number>> = {
    todos: plan.todos.filter((t) => t.status !== "done").length,
    supplies: plan.supplies.filter((s) => !s.got).length,
  };
  const from = OPENS_FROM[section];
  const showSetup = ready !== null && canEdit && (section === "setup" || (section === "summary" && starting));

  let body: ReactNode;
  if (showSetup) body = <ReadySetup ready={ready} draft={draft} setDraft={setDraft} onStep={onMove} />;
  else if (section === "todos") body = <PlanTodos onOpenTab={onOpenTab} />;
  else if (section === "supplies") body = <PlanSupplies />;
  else if (section === "activities") body = <PlanActivities />;
  else if (section === "schedule") body = <PlanSchedule />;
  else if (section === "costs") body = <PlanCosts />;
  else if (section === "place") body = <PlanPlace />;
  else if (section === "theme") body = <PlanTheme />;
  else if (section === "map") body = <PlanMap title={event.title} />;
  else if (section === "sheet") body = <PlanDaySheet event={event} />;
  else body = <PlanSummary onOpenTab={onOpenTab} place={place} />;

  return (
    <View style={{ gap: spacing.lg }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ gap: 4 }} accessibilityRole="tablist">
          {SECTIONS.map((item) => (
            <PartButton
              key={item.id}
              label={item.label}
              count={counts[item.id]}
              on={item.id === (section === "setup" ? "summary" : (OPENS_FROM[section]?.id ?? section))}
              onPress={() => go(item.id)}
            />
          ))}
        </ScrollView>
        <Text variant="footnote" tone={status === "failed" ? "danger" : "tertiary"} accessibilityLiveRegion="polite">
          {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : status === "failed" ? "Not saved" : ""}
        </Text>
      </View>
      {/* The Schedule's own switch goes between its list and the map. */}
      {from && section !== "map" ? <BackTo label={from.label} onPress={() => go(from.id)} /> : null}
      {/* Keyed by the row a link opened, so the part opens it. */}
      <View key={`${section}:${opened ?? ""}`}>{body}</View>
    </View>
  );
}

function BackTo({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Back to ${label}`}
      onPress={() => {
        haptic();
        onPress();
      }}
      hitSlop={8}
      style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", marginBottom: -spacing.sm, opacity: pressed ? 0.6 : 1 }]}
    >
      <Icon name="chevronLeft" size={13} color={theme.textTertiary} />
      <Text variant="subhead" tone="tertiary" style={{ fontWeight: "500" }}>
        {label}
      </Text>
    </Pressable>
  );
}

function PartButton({ label, count, on, onPress }: { label: string; count?: number; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      accessibilityLabel={count ? `${label}, ${count}` : label}
      onPress={() => {
        if (on) return;
        haptic();
        onPress();
      }}
      style={({ pressed }) => [styles.part, { backgroundColor: on ? theme.surfaceAlt : "transparent", opacity: pressed ? 0.6 : 1 }]}
    >
      <Text variant="subhead" style={{ color: on ? theme.text : theme.textTertiary, fontWeight: on ? "600" : "500" }}>
        {label}
      </Text>
      {count ? (
        <Text variant="footnote" tone="tertiary" style={{ fontVariant: ["tabular-nums"] }}>
          {count}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  part: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: radius.pill },
});
