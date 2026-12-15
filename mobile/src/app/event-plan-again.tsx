// "Plan it again" from an event's "…" menu: the new event's date, and what
// comes along from this one (@shared/plan-again). The website's
// PlanAgainDialog (src/components/plan-again-dialog.tsx), in its words. It
// starts a year later with everything on. Param: `eventId`.

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Platform } from "react-native";

import { canEditEvent, pageRole } from "@shared/event-host-roles";
import type { EventPageData } from "@shared/events-page-types";
import { planAgainEvent, planChoices, yearLater, type PlanPart } from "@shared/plan-again";

import { DateField } from "@/components/date-field";
import { KeyboardScrollView } from "@/components/keyboard";
import { Button, Divider, EmptyState, ErrorState, IconButton, LoadingState, Section, SwitchRow, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useEventPage, useRunEventAction } from "@/lib/events-data";
import { toYmd } from "@/lib/format";
import { pageContent } from "@/lib/layout";
import { spacing, useTheme } from "@/lib/theme";

export default function PlanAgainScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const theme = useTheme();
  const page = useEventPage(eventId);
  const data = page.data;

  let body;
  if (!data) {
    body = page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  } else if (!canEditEvent(pageRole(data))) {
    body = <EmptyState icon="lock" title="You can't copy this event" message="Ask the event's owner if you need to edit." />;
  } else {
    body = <PlanAgainForm data={data} />;
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: "Plan it again",
          headerLeft:
            Platform.OS === "ios"
              ? () => <IconButton icon="close" accessibilityLabel="Close" onPress={() => router.back()} />
              : undefined,
          headerStyle: { backgroundColor: theme.background },
        }}
      />
      {body}
    </>
  );
}

function PlanAgainForm({ data }: { data: EventPageData }) {
  const theme = useTheme();
  const { run } = useRunEventAction();
  const event = planAgainEvent(data);
  const choices = planChoices(event);
  const [date, setDate] = useState<string | null>(() => yearLater(event.date, toYmd(new Date())));
  const [bring, setBring] = useState<Set<PlanPart>>(() => new Set(choices.map((choice) => choice.id)));
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function make() {
    setWorking(true);
    setError(null);
    try {
      const { id } = await run<{ id: string }>("events.planEventAgain", data.event.id, {
        date,
        bring: choices.filter((choice) => bring.has(choice.id)).map((choice) => choice.id),
      });
      // Like the website, the new event opens in its edit form. Going back
      // from the form shows the new event's page.
      router.back();
      router.push({ pathname: "/events/[eventId]", params: { eventId: id } });
      router.push({ pathname: "/event-form", params: { eventId: id } });
    } catch (e) {
      setError(errorMessage(e));
      setWorking(false);
    }
  }

  return (
    <KeyboardScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={pageContent({ padding: spacing.lg, gap: spacing.xl, paddingBottom: 80 })}
    >
      <Text variant="subhead" tone="secondary">
        Makes a new event. No one is emailed.
      </Text>
      <DateField label="New date (optional)" value={date} onChange={setDate} placeholder="Pick a date" />
      <Section title="Bring along">
        {choices.flatMap((choice, index) => [
          ...(index > 0 ? [<Divider key={`${choice.id}-line`} inset={spacing.lg} />] : []),
          <SwitchRow
            key={choice.id}
            label={choice.label}
            description={choice.hint}
            value={bring.has(choice.id)}
            disabled={working}
            onValueChange={(on) =>
              setBring((was) => {
                const next = new Set(was);
                if (on) next.add(choice.id);
                else next.delete(choice.id);
                return next;
              })
            }
          />,
        ])}
      </Section>
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <Button title="Make the event" loading={working} onPress={make} />
    </KeyboardScrollView>
  );
}
