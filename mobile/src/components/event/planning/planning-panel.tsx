// The Planning tab on an event's screen for its hosts: a summary, to-dos,
// supplies, games and activities, the day's schedule and costs. The website's
// is EventPlanningPanel (src/components/event-planning-panel.tsx), and the
// rules are in "Planning an event" (.claude/rules/event-planning.md). Only
// hosts ever see a plan: the event's host loader is the only one that reads it.
//
// The places being considered, the theme's board, rental quotes and the map
// are only on the website for now.
//
// A baby shower or a birthday starts with a ready-made plan: while nothing is
// on the plan, the tab opens on its choices, to use as they are or change.

import { useEffect, useRef, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import type { EventPageData } from "@shared/events-page-types";
import type { EventTab } from "@shared/event-tabs";
import { formatEventDate, formatEventTime } from "@shared/events";

import { haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

import { PlanActivities } from "./activities";
import { PlanCosts } from "./costs";
import { PlanProvider, usePlan, useStarting, type PlanSection } from "./plan-context";
import { ReadySetup } from "./ready-setup";
import { PlanSchedule } from "./schedule";
import { PlanSummary } from "./summary";
import { PlanSupplies } from "./supplies";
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
  onOpenTab,
  onMove,
}: {
  data: EventPageData;
  onOpenTab: (tab: EventTab) => void;
  /** Called when another part opens, so the screen can show its top. */
  onMove?: () => void;
}) {
  if (!data.plan) return null;
  return (
    <PlanProvider data={data}>
      <Parts data={data} onOpenTab={onOpenTab} onMove={onMove} />
    </PlanProvider>
  );
}

function Parts({ data, onOpenTab, onMove }: { data: EventPageData; onOpenTab: (tab: EventTab) => void; onMove?: () => void }) {
  const { section, opened, go, plan, ready, canEdit, status } = usePlan();
  const starting = useStarting();
  const { event } = data;
  const place = { name: event.location_name, address: event.location_address };
  // As the website's day-of sheet says it (eventWhen in src/components/event-planning.tsx).
  const when = event.event_date ? [formatEventDate(event.event_date), formatEventTime(event)].filter(Boolean).join(" · ") : null;

  // Moving to another part starts it at its top, unless a link opened a row on it.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!opened) onMove?.();
  }, [section, opened, onMove]);

  const counts: Partial<Record<PlanSection, number>> = {
    todos: plan.todos.filter((t) => t.status !== "done").length,
    supplies: plan.supplies.filter((s) => !s.got).length,
  };
  const showSetup = ready !== null && canEdit && (section === "setup" || (section === "summary" && starting));

  let body: ReactNode;
  if (showSetup) body = <ReadySetup ready={ready} />;
  else if (section === "todos") body = <PlanTodos onOpenTab={onOpenTab} />;
  else if (section === "supplies") body = <PlanSupplies />;
  else if (section === "activities") body = <PlanActivities />;
  else if (section === "schedule") body = <PlanSchedule title={event.title} when={when} place={place} />;
  else if (section === "costs") body = <PlanCosts />;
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
              on={item.id === (section === "setup" ? "summary" : section)}
              onPress={() => go(item.id)}
            />
          ))}
        </ScrollView>
        <Text variant="footnote" tone={status === "failed" ? "danger" : "tertiary"} accessibilityLiveRegion="polite">
          {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : status === "failed" ? "Not saved" : ""}
        </Text>
      </View>
      {/* Keyed by the row a link opened, so the part opens it. */}
      <View key={`${section}:${opened ?? ""}`}>{body}</View>
    </View>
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
