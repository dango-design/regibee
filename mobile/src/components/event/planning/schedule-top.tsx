// What the Schedule's list and its map share: the switch between them, and the
// day-of sheet's button. The website's is ScheduleTop
// (src/components/event-planning/schedule-top.tsx).

import type { ReactNode } from "react";
import { View } from "react-native";

import { formatClock, USUAL_START } from "@shared/event-planning";

import { SegmentedControl } from "@/components/segmented-control";
import { Text } from "@/components/ui";
import { spacing } from "@/lib/theme";

import { usePlan } from "./plan-context";

/** A host who can't edit the plan still goes through the day on the map, so this stays live for them. */
export function ScheduleTop({ view, children }: { view: "schedule" | "map"; children?: ReactNode }) {
  const { plan, startTime, go } = usePlan();
  return (
    <View style={{ gap: spacing.md }}>
      <SegmentedControl
        accessibilityLabel="Show the day as"
        role="tab"
        options={[
          { value: "schedule", label: "List" },
          { value: "map", label: "Map" },
        ]}
        value={view}
        onChange={(next) => go(next)}
      />
      {!startTime && plan.schedule.some((r) => r.fromStart !== null) ? (
        <Text variant="footnote" tone="tertiary">
          The event has no start time yet, so this starts at {formatClock(USUAL_START)}.
        </Text>
      ) : null}
      {children}
    </View>
  );
}
