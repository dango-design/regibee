// "Start planning" on an event's Overview, for an event whose hosts haven't
// started a plan. It gives the event its Planning tab
// (eventPlanning.showPlanningTab) and opens it. For an event with a
// ready-made plan, the starter is a card with that plan's title. The website's
// are PlanStarter and ReadyPlanCard (src/components/event-planning.tsx).

import { useState } from "react";
import { View } from "react-native";

import { Button, Card, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useRunEventAction } from "@/lib/events-data";
import { spacing } from "@/lib/theme";

export function PlanStarter({ eventId, readyTitle, onStarted }: { eventId: string; readyTitle?: string; onStarted: () => void }) {
  const { run } = useRunEventAction();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      await run("eventPlanning.showPlanningTab", eventId, true);
      onStarted();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const failed = error ? (
    <Text variant="footnote" tone="danger" accessibilityRole="alert">
      {error}
    </Text>
  ) : null;
  if (readyTitle) {
    return (
      <Card style={{ gap: spacing.md }}>
        <View style={{ gap: 4 }}>
          <Text variant="title" accessibilityRole="header">
            {readyTitle}
          </Text>
          <Text variant="subhead" tone="secondary">
            To-dos with dates, the day's schedule, a menu, activities and a shopping list. Change what you like.
          </Text>
        </View>
        <Button title="See the plan" size="medium" loading={busy} onPress={start} style={{ alignSelf: "flex-start" }} />
        {failed}
      </Card>
    );
  }
  // A small link, like the others beside it: many events need no plan.
  return (
    <View style={{ gap: spacing.xs }}>
      <Button title={busy ? "Starting…" : "Start planning"} icon="checklist" size="small" variant="ghost" disabled={busy} onPress={start} />
      {failed}
    </View>
  );
}
