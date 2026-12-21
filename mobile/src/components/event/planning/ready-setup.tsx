// The ready-made plan's choices on the app's Planning tab: a baby shower's or
// a birthday's, filled in with every choice already made. "Use this plan" puts
// it on the event, and nothing is saved until then. The website's setup screen
// goes a step at a time with pictures (src/components/event-planning/ready-plan.tsx).
// This one shows the same choices on one screen, from the kind's own `fields`,
// so it names no kind of event. Tuning the day's timeline is on the website.

import { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Switch, View } from "react-native";

import type { ChoiceField, ChoiceStep, ReadyChoices } from "@shared/ready-plan";

import { Button, Chip, CHIP_ROW, haptic, Stepper, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

import { usePlan, type ReadyPlanContext } from "./plan-context";

const STEPS: { id: ChoiceStep; label: string }[] = [
  { id: "basics", label: "The basics" },
  { id: "food", label: "Food" },
  { id: "gifts", label: "Gifts and games" },
];

export function ReadySetup({ ready }: { ready: ReadyPlanContext }) {
  const theme = useTheme();
  const { go } = usePlan();
  const { kind } = ready;
  const [choices, setChoices] = useState<ReadyChoices>(ready.start);
  const set = (change: Partial<ReadyChoices>) => setChoices((now) => ({ ...now, ...change }));
  const fields = kind.fields(choices);
  const made = useMemo(() => kind.plan(choices), [kind, choices]);

  const use = () => {
    haptic("success");
    ready.use(choices);
    go("summary");
  };

  return (
    <View style={{ gap: spacing.xl }}>
      <View style={[styles.top, { backgroundColor: theme.tintSoft }]}>
        <Text variant="title">{kind.title}</Text>
        <Text variant="subhead" tone="secondary">
          {kind.intro}
        </Text>
        <Text variant="footnote" tone="secondary">
          {[
            `${made.todos.length} to-dos`,
            `${made.supplies.length} supplies`,
            `${made.schedule.length} times on the schedule`,
          ].join(" · ")}
        </Text>
        <Button title={ready.choices ? "Use these choices" : "Use this plan"} onPress={use} style={{ alignSelf: "flex-start" }} size="medium" />
      </View>

      {STEPS.map((step) => {
        const here = fields.filter((field) => field.step === step.id);
        if (here.length === 0) return null;
        return (
          <View key={step.id} style={{ gap: spacing.lg }}>
            <Text variant="headline" accessibilityRole="header">
              {step.label}
            </Text>
            {here.map((field) => (
              <Field key={field.label} field={field} set={set} />
            ))}
          </View>
        );
      })}

      {kind.themes.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="headline" accessibilityRole="header">
            The look
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} {...CHIP_ROW}>
            {kind.themes.map((option) => (
              <Chip key={option.id} label={option.name} selected={choices.theme === option.id} onPress={() => set({ theme: option.id })} />
            ))}
          </ScrollView>
        </View>
      ) : null}

      <View style={{ flexDirection: "row", gap: spacing.md, flexWrap: "wrap" }}>
        <Button title={ready.choices ? "Use these choices" : "Use this plan"} onPress={use} />
        {ready.choices ? <Button title="Keep the plan as it is" variant="ghost" onPress={() => go("summary")} /> : null}
      </View>
      {ready.choices ? (
        <Text variant="footnote" tone="tertiary">
          What you changed on the plan stays.
        </Text>
      ) : null}
    </View>
  );
}

function Field({ field, set }: { field: ChoiceField<ReadyChoices>; set: (change: Partial<ReadyChoices>) => void }) {
  const theme = useTheme();
  const label = (
    <Text variant="subhead" tone="secondary" style={{ fontWeight: "600" }}>
      {field.label}
    </Text>
  );
  if (field.look === "number") {
    return (
      <View style={{ gap: spacing.sm }}>
        {label}
        <Stepper label={field.label} value={field.value} min={field.min} max={field.max} onChange={(value) => set(field.set(value))} />
      </View>
    );
  }
  if (field.look === "hours") {
    return (
      <View style={{ gap: spacing.sm }}>
        {label}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} {...CHIP_ROW}>
          {field.options.map((option) => (
            <Chip key={option.value} label={option.label} selected={field.value === option.value} onPress={() => set(field.set(option.value))} />
          ))}
        </ScrollView>
      </View>
    );
  }
  const options = field.options;
  const check = field.check;
  return (
    <View style={{ gap: spacing.sm }}>
      {label}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {options.map((option) => {
          const on = field.look === "many" ? (option as { on: boolean }).on : field.value === option.value;
          return <Chip key={option.value} label={option.label} selected={on} onPress={() => set(field.set(option.value))} />;
        })}
      </View>
      {(() => {
        const picked = field.look === "many" ? null : options.find((option) => option.value === field.value);
        return picked?.sub ? (
          <Text variant="footnote" tone="tertiary">
            {picked.sub}
          </Text>
        ) : null;
      })()}
      {check ? (
        <View style={[styles.check, { borderColor: theme.border }]}>
          <View style={{ flex: 1 }}>
            <Text variant="subhead">{check.label}</Text>
            {check.hint ? (
              <Text variant="footnote" tone="tertiary">
                {check.hint}
              </Text>
            ) : null}
          </View>
          <Switch accessibilityLabel={check.label} value={check.on} onValueChange={(on) => set(check.set(on))} trackColor={{ true: theme.tint, false: theme.border }} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { borderRadius: radius.xl, padding: spacing.lg, gap: spacing.sm },
  check: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm },
});
