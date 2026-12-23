// The costs on the app's Planning tab: the place, the rentals, each supply
// with a cost and anything else, with who paid and what each host owes.
// Regibee only adds them up. The website's are in
// src/components/event-planning/costs.tsx.

import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { costLines, formatDollars, likelyTotal, splitCosts, type CostLine, type EventPlan, type PersonKey } from "@shared/event-planning";
import { iconFor, supplyIcon, type PlanIcon } from "@shared/plan-icons";

import { HeaderMenu } from "@/components/header-menu";
import { Button, Text, TextInput } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

import { dollarsFrom, EmptyList, FilterChip, ListHeading, PersonPicker, RowLine, RowList } from "./controls";
import { newId, usePlan, type PlanSection } from "./plan-context";
import { IconTile } from "./plan-icons";

const FROM: Record<CostLine["from"], { label: string; section: PlanSection | null }> = {
  place: { label: "Place", section: "place" },
  rental: { label: "Rentals", section: "supplies" },
  supply: { label: "Supplies", section: "supplies" },
  other: { label: "Other", section: null },
};

/** A guess, to the nearest ten dollars. */
export const roughly = (amount: number) => Math.round(amount / 10) * 10;

/** The id of the row a cost line comes from, after the "supply-" or "place-" costLines puts first. */
const rowId = (line: CostLine) => line.id.slice(line.id.indexOf("-") + 1);

/** The plan with who paid for a line, wherever that's kept. */
function paidFor(plan: EventPlan, line: CostLine, paidBy: PersonKey | null): EventPlan {
  const id = rowId(line);
  const set = <T extends { id: string }>(rows: T[]) => rows.map((row) => (row.id === id ? { ...row, paidBy } : row));
  if (line.from === "supply") return { ...plan, supplies: set(plan.supplies) };
  if (line.from === "place") return { ...plan, venues: set(plan.venues) };
  if (line.from === "other") return { ...plan, otherCosts: set(plan.otherCosts) };
  return { ...plan, quotePaidBy: paidBy };
}

export function PlanCosts() {
  const theme = useTheme();
  const { plan, update, hosts, label, go, askRemove, canEdit } = usePlan();
  // Every host splits the costs until someone picks who does.
  const splitters = plan.splitBetween ?? hosts;
  // Someone who split or paid and no longer hosts stays a choice.
  const choices = [...new Set([...hosts, ...splitters])];
  const lines = costLines(plan);
  const { total, each, shares } = splitCosts(lines, splitters);
  const likely = likelyTotal(plan);
  const iconOf = (line: CostLine): PlanIcon => {
    if (line.from === "place") return { name: "pin", tone: "place" };
    if (line.from === "rental") return { name: "tent", tone: "place" };
    const supply = line.from === "supply" ? plan.supplies.find((s) => s.id === rowId(line)) : undefined;
    return supply ? supplyIcon(supply) : (iconFor(line.label) ?? { name: "wallet", tone: "day" });
  };

  return (
    <View style={{ gap: spacing.lg }}>
      {total > 0 ? (
        <Text variant="subhead" tone="tertiary">
          <Text variant="title">
            {formatDollars(total)}
          </Text>{" "}
          so far{likely > total ? ` · about ${formatDollars(roughly(likely))} in all` : ""}
        </Text>
      ) : likely > 0 ? (
        <Text variant="subhead" tone="tertiary">
          About {formatDollars(roughly(likely))} in all. It's a rough guess until you add what things cost.
        </Text>
      ) : null}

      {lines.length === 0 ? <EmptyList text="No costs yet. A supply's or a place's cost shows here too." /> : null}
      <RowList>
        {lines.map((line, i) => {
          const from = FROM[line.from];
          return (
            <View key={line.id}>
              {i > 0 ? <RowLine /> : null}
              <View style={styles.row}>
                <IconTile icon={iconOf(line)} size={36} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="body" style={{ fontWeight: "500" }}>
                    {line.label}
                  </Text>
                  {from.section ? (
                    <Text variant="footnote" tone="tint" accessibilityRole="link" onPress={() => go(from.section!, line.from === "supply" ? rowId(line) : undefined)}>
                      {from.label}
                    </Text>
                  ) : (
                    <Text variant="footnote" tone="tertiary">
                      {from.label}
                    </Text>
                  )}
                  {/* Under the name, where a phone has room for it. */}
                  {hosts.length > 1 || line.paidBy ? (
                    <View style={{ flexDirection: "row", marginTop: 4 }}>
                      <PersonPicker
                        action="Who paid"
                        empty="Who paid?"
                        what={line.label}
                        value={line.paidBy ? [line.paidBy] : []}
                        onChange={(who) => update((p) => paidFor(p, line, who[0] ?? null))}
                        hostsOnly
                      />
                    </View>
                  ) : null}
                </View>
                <Text variant="body" style={{ fontWeight: "600", minWidth: 56, textAlign: "right", fontVariant: ["tabular-nums"] }}>
                  {formatDollars(line.amount)}
                </Text>
                {line.from === "other" && canEdit ? (
                  <HeaderMenu
                    accessibilityLabel={`More actions for ${line.label}`}
                    title={line.label}
                    size="small"
                    color={theme.textSecondary}
                    choices={[
                      {
                        label: "Remove",
                        icon: "trash",
                        destructive: true,
                        onPress: () =>
                          askRemove({
                            title: `Remove "${line.label}"?`,
                            description: "It comes off the costs.",
                            onConfirm: () => update((p) => ({ ...p, otherCosts: p.otherCosts.filter((c) => c.id !== rowId(line)) })),
                          }),
                      },
                    ]}
                  />
                ) : null}
              </View>
            </View>
          );
        })}
        {canEdit ? (
          <>
            {lines.length > 0 ? <RowLine /> : null}
            <OtherCostForm />
          </>
        ) : null}
      </RowList>

      {hosts.length > 1 || choices.length > 1 ? (
        <View style={[styles.card, { borderColor: theme.border, backgroundColor: theme.surface }]}>
          <ListHeading title="Who owes what" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
            <Text variant="subhead" tone="tertiary">
              Split between
            </Text>
            {choices.map((key) => {
              const on = splitters.includes(key);
              return (
                <FilterChip
                  key={key}
                  on={on}
                  label={label(key)}
                  onPress={() =>
                    canEdit &&
                    update((p) => {
                      const now = p.splitBetween ?? hosts;
                      return { ...p, splitBetween: on ? now.filter((k) => k !== key) : [...now, key] };
                    })
                  }
                />
              );
            })}
          </View>
          {total > 0 && splitters.length > 0 ? (
            <Text variant="subhead" tone="secondary">
              {formatDollars(each)} each
            </Text>
          ) : null}
          {shares.map((share) => (
            <View key={share.name} style={styles.share}>
              <Text variant="subhead" numberOfLines={1} style={{ flex: 1 }}>
                {label(share.name)}
              </Text>
              <Text variant="subhead" tone="tertiary">
                paid {formatDollars(share.paid)}
                {Math.abs(share.balance) >= 0.005 ? (
                  <Text variant="subhead" tone={share.balance > 0 ? "success" : "primary"} style={{ fontWeight: "600" }}>
                    {"  "}
                    {share.balance > 0 ? "gets back" : "owes"} {formatDollars(Math.abs(share.balance))}
                  </Text>
                ) : null}
              </Text>
            </View>
          ))}
          <Text variant="footnote" tone="tertiary">
            Regibee only adds these up. Pay each other your own way.
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** A cost that belongs to no supply or place, like a deposit. */
function OtherCostForm() {
  const theme = useTheme();
  const { update } = usePlan();
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const value = dollarsFrom(amount);
  const ready = label.trim() !== "" && value !== null;
  const add = () => {
    if (!ready) return;
    update((p) => ({ ...p, otherCosts: [...p.otherCosts, { id: newId(), label: label.trim(), amount: value, paidBy: null }] }));
    setLabel("");
    setAmount("");
  };
  return (
    <View style={styles.form}>
      <TextInput
        accessibilityLabel="Another cost"
        placeholder="Another cost"
        placeholderTextColor={theme.placeholder}
        selectionColor={theme.tint}
        value={label}
        onChangeText={setLabel}
        maxLength={100}
        returnKeyType="next"
        style={[styles.input, { flex: 1, color: theme.text, borderColor: theme.border }]}
      />
      <TextInput
        accessibilityLabel="Amount"
        placeholder="$"
        placeholderTextColor={theme.placeholder}
        selectionColor={theme.tint}
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        returnKeyType="done"
        onSubmitEditing={add}
        style={[styles.input, { width: 84, color: theme.text, borderColor: theme.border }]}
      />
      <Button title="Add" size="small" variant="secondary" disabled={!ready} onPress={add} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, minHeight: 60, paddingVertical: spacing.sm },
  card: { borderRadius: radius.md, borderWidth: 1, padding: spacing.lg, gap: spacing.md },
  share: { flexDirection: "row", alignItems: "baseline", gap: spacing.md },
  form: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md },
  input: { minHeight: 40, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: 10, fontSize: 17 },
});
