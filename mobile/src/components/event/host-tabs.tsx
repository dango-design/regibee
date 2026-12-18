// The tabs under an event's band on its hosts' screen (@shared/event-tabs),
// in a row that scrolls sideways. The website's EventTabs
// (src/components/event-tabs.tsx) shows the same tabs with the same counts.
// The screen keeps the row stuck under the header while the page scrolls.

import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";

import { EVENT_TAB_LABELS, type EventTab } from "@shared/event-tabs";

import { haptic, Text } from "@/components/ui";
import { useColumnInset } from "@/lib/layout";
import { fonts, spacing, useTheme } from "@/lib/theme";

export interface HostTab {
  id: EventTab;
  /** Its name, when it isn't the usual one (EVENT_TAB_LABELS). */
  label?: string;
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
  // A link inside a tab can open one that's scrolled out of the row, like
  // "Change settings" on the Overview. Bring it into view.
  const row = useRef<ScrollViewInstance>(null);
  const rowX = useRef(0);
  const rowWidth = useRef(0);
  const [places] = useState(() => new Map<EventTab, { x: number; width: number }>());
  useEffect(() => {
    const place = places.get(open);
    if (!place || rowWidth.current === 0) return;
    const hidden = place.x < rowX.current || place.x + place.width > rowX.current + rowWidth.current;
    if (hidden) row.current?.scrollTo({ x: Math.max(0, place.x - inset), animated: true });
  }, [open, places, inset]);
  return (
    <View style={{ backgroundColor: theme.background, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.border }}>
      <ScrollView
        ref={row}
        horizontal
        onLayout={(e) => (rowWidth.current = e.nativeEvent.layout.width)}
        onScroll={(e) => (rowX.current = e.nativeEvent.contentOffset.x)}
        scrollEventThrottle={32}
        showsHorizontalScrollIndicator={false}
        accessibilityRole="tablist"
        contentContainerStyle={{ paddingHorizontal: inset, gap: spacing.xl }}
      >
        {tabs.map((tab) => {
          const selected = tab.id === open;
          const label = tab.label ?? EVENT_TAB_LABELS[tab.id];
          return (
            <Pressable
              key={tab.id}
              onLayout={(e) => places.set(tab.id, { x: e.nativeEvent.layout.x, width: e.nativeEvent.layout.width })}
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
