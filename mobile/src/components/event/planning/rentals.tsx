// Rental quotes, under the Supplies part of the app's Planning tab: each
// rental company's price for one of each supply marked "Rent", its delivery,
// and what it all comes to (quoteTotal). The one a host uses counts on Costs.
// The website shows them as a table (RentalQuotes in
// src/components/event-planning/supplies.tsx). A phone has no room for a
// column per company, so each company is a card, opened to type its prices.

import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import * as WebBrowser from "expo-web-browser";

import { formatDollars, quoteTotal, rentedSupplies, type RentalQuote } from "@shared/event-planning";

import { HeaderMenu } from "@/components/header-menu";
import { Icon } from "@/components/icon";
import { Button, haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

import { dollarsFrom, ListHeading, NumberField, PersonPicker, QuickAdd } from "./controls";
import { newId, usePlan } from "./plan-context";

/** Shown once something is marked "Rent", or a company was added. */
export function RentalQuotes() {
  const { plan, update } = usePlan();
  const [open, setOpen] = useState<string | null>(null);
  const rented = rentedSupplies(plan.supplies);
  if (rented.length === 0 && plan.quotes.length === 0) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <ListHeading title="Rental quotes" />
      {rented.length === 0 ? (
        <Text variant="subhead" tone="tertiary">
          Nothing is marked "Rent".
        </Text>
      ) : null}
      {plan.quotes.map((quote) => (
        <QuoteCard key={quote.id} quote={quote} open={open === quote.id} onToggle={() => setOpen(open === quote.id ? null : quote.id)} />
      ))}
      {plan.pickedQuote ? (
        <View style={{ flexDirection: "row" }}>
          <PersonPicker
            action="Who pays"
            what="Rentals"
            value={plan.quotePaidBy ? [plan.quotePaidBy] : []}
            onChange={(who) => update((p) => ({ ...p, quotePaidBy: who[0] ?? null }))}
            hostsOnly
          />
        </View>
      ) : null}
      <QuickAdd
        label="Add a rental company"
        onAdd={(name) => {
          const id = newId();
          update((p) => ({ ...p, quotes: [...p.quotes, { id, name, link: null, prices: {}, delivery: null }] }));
          setOpen(id);
        }}
      />
    </View>
  );
}

function QuoteCard({ quote, open, onToggle }: { quote: RentalQuote; open: boolean; onToggle: () => void }) {
  const theme = useTheme();
  const { plan, update, askRemove, canEdit } = usePlan();
  const rented = rentedSupplies(plan.supplies);
  const { total, missing } = quoteTotal(quote, rented);
  const picked = plan.pickedQuote === quote.id;
  const setQuote = (change: (q: RentalQuote) => RentalQuote) => update((p) => ({ ...p, quotes: p.quotes.map((q) => (q.id === quote.id ? change(q) : q)) }));
  const setPrice = (supplyId: string, amount: number | null) =>
    setQuote((q) => {
      const prices = { ...q.prices };
      if (amount === null) delete prices[supplyId];
      else prices[supplyId] = amount;
      return { ...q, prices };
    });

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: picked ? theme.tint : theme.border, borderWidth: picked ? 2 : 1 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${quote.name}, ${formatDollars(total)}${missing > 0 ? `, ${missing} not priced` : ""}`}
        onPress={() => {
          haptic();
          onToggle();
        }}
        style={({ pressed }) => [styles.top, { opacity: pressed ? 0.7 : 1 }]}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="headline">{quote.name}</Text>
          {missing > 0 ? (
            <Text variant="footnote" tone="danger">
              {missing} not priced
            </Text>
          ) : null}
        </View>
        <Text variant="headline" style={{ fontVariant: ["tabular-nums"] }}>
          {formatDollars(total)}
        </Text>
        <Icon name={open ? "chevronUp" : "chevronDown"} size={14} color={theme.textTertiary} />
      </Pressable>

      {open ? (
        <View style={{ gap: spacing.sm }}>
          {rented.length > 0 ? (
            <Text variant="footnote" tone="tertiary">
              Price for one
            </Text>
          ) : null}
          {rented.map((supply) => (
            <View key={supply.id} style={styles.price}>
              <Text variant="subhead" tone="secondary" style={{ flex: 1 }}>
                {supply.label}
                {supply.quantity !== null ? <Text variant="subhead" tone="tertiary">{` × ${supply.quantity}`}</Text> : null}
              </Text>
              <View style={{ width: 110 }}>
                <NumberField
                  label={`${quote.name}: price for one of ${supply.label}`}
                  value={quote.prices[supply.id] ?? null}
                  read={dollarsFrom}
                  onSave={(amount) => setPrice(supply.id, amount)}
                  prefix="$"
                />
              </View>
            </View>
          ))}
          <View style={styles.price}>
            <Text variant="subhead" tone="secondary" style={{ flex: 1 }}>
              Delivery
            </Text>
            <View style={{ width: 110 }}>
              <NumberField
                label={`${quote.name}: delivery`}
                value={quote.delivery}
                read={dollarsFrom}
                onSave={(delivery) => setQuote((q) => ({ ...q, delivery }))}
                prefix="$"
              />
            </View>
          </View>
        </View>
      ) : null}

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          {canEdit ? (
            <Button
              title={picked ? "Using" : "Use"}
              icon={picked ? "check" : undefined}
              variant={picked ? "primary" : "secondary"}
              size="small"
              onPress={() => update((p) => ({ ...p, pickedQuote: picked ? null : quote.id }))}
            />
          ) : picked ? (
            <Text variant="subhead" tone="tint" style={{ fontWeight: "600" }}>
              Using
            </Text>
          ) : null}
          {quote.link ? (
            <Pressable accessibilityRole="link" accessibilityLabel={`Open ${quote.name}'s link`} hitSlop={8} onPress={() => void WebBrowser.openBrowserAsync(quote.link!).catch(() => {})}>
              <Icon name="external" size={16} color={theme.textTertiary} />
            </Pressable>
          ) : null}
        </View>
        {canEdit ? (
          <HeaderMenu
            accessibilityLabel={`More actions for ${quote.name}`}
            title={quote.name}
            size="small"
            color={theme.textSecondary}
            choices={[
              {
                label: "Remove",
                icon: "trash",
                destructive: true,
                onPress: () =>
                  askRemove({
                    title: `Remove "${quote.name}"?`,
                    description: "Its prices go too.",
                    onConfirm: () =>
                      update((p) => ({ ...p, quotes: p.quotes.filter((q) => q.id !== quote.id), pickedQuote: p.pickedQuote === quote.id ? null : p.pickedQuote })),
                  }),
              },
            ]}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.md },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 36 },
  price: { flexDirection: "row", alignItems: "center", gap: spacing.md },
});
