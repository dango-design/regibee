// The tabs under an event's band on its hosts' screen (@shared/event-tabs),
// in a row that scrolls sideways. The website's EventTabs
// (src/components/event-tabs.tsx) shows the same tabs with the same counts.
// The screen keeps the row stuck under the header while the page scrolls.

import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { EVENT_TAB_LABELS, type EventTab } from "@shared/event-tabs";

import { haptic, Text } from "@/components/ui";
import { useColumnInset } from "@/lib/layout";
import { fonts, spacing, useTheme } from "@/lib/theme";

export interface HostTab {
  id: EventTab;
  /** A count after the name, like the number of guests. */
  count?: number;
  /** A dot after the name, for something waiting on the host, read out as this. */
  alert?: string;
}

export function EventHostTabs({
  tabs,
  open,
  onOpen,
  width,
}: {
  tabs: HostTab[];
  open: EventTab;
  onOpen: (tab: EventTab) => void;
  /** The page's column, as given to column(). */
  width?: number;
}) {
  const theme = useTheme();
  // Scrolls from edge to edge, starting in line with the page's column.
  const inset = useColumnInset(width);
  return (
    <View style={{ backgroundColor: theme.background, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        contentContainerStyle={{ paddingHorizontal: inset, gap: spacing.xl }}
      >
        {tabs.map((tab) => {
          const selected = tab.id === open;
          const label = EVENT_TAB_LABELS[tab.id];
          return (
            <Pressable
              key={tab.id}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={[label, tab.count !== undefined ? String(tab.count) : null, tab.alert].filter(Boolean).join(", ")}
              onPress={() => {
                if (selected) return;
                haptic();
                onOpen(tab.id);
              }}
              style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.6 : 1 }]}
            >
              <Text
                variant="subhead"
                style={{ fontFamily: fonts.displayMedium, color: selected ? theme.text : theme.textTertiary }}
              >
                {label}
              </Text>
              {tab.count !== undefined ? (
                <View style={[styles.count, { backgroundColor: theme.surfaceAlt }]}>
                  <Text variant="caption" tone="tertiary">
                    {tab.count}
                  </Text>
                </View>
              ) : null}
              {tab.alert ? <View style={[styles.dot, { backgroundColor: theme.tint }]} /> : null}
              {selected ? <View style={[styles.underline, { backgroundColor: theme.tint }]} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  tab: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 48 },
  count: { borderRadius: 999, paddingHorizontal: 6, minWidth: 20, alignItems: "center" },
  dot: { width: 8, height: 8, borderRadius: 4 },
  underline: { position: "absolute", left: 0, right: 0, bottom: 0, height: 2.5, borderRadius: 2 },
});
