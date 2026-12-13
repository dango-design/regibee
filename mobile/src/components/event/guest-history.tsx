// In a guest's details: the host's other events the same person was invited
// to, and what they answered, as in the website's guest dialog (GuestHistory
// in src/components/guest-history.tsx). The rules are in
// src/lib/guest-history.ts. Nothing shows when there are none.

import { useState } from "react";
import { Pressable, View } from "react-native";

import { HISTORY_SHOWN, historyDetail, type GuestHistoryEntry } from "@shared/guest-history";

import { Text } from "@/components/ui";
import { spacing } from "@/lib/theme";

export function GuestHistory({ entries }: { entries: GuestHistoryEntry[] }) {
  const [all, setAll] = useState(false);
  if (entries.length === 0) return null;
  const shown = all ? entries : entries.slice(0, HISTORY_SHOWN);
  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }} accessibilityRole="header">
        Your other events
      </Text>
      {shown.map((entry) => (
        <View
          key={entry.eventId}
          accessible
          accessibilityLabel={`${entry.title}, ${historyDetail(entry)}`}
          style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: spacing.md }}
        >
          <Text variant="callout" numberOfLines={1} style={{ flexShrink: 1 }}>
            {entry.title}
          </Text>
          <Text variant="footnote" tone="tertiary" numberOfLines={1} style={{ flexShrink: 0 }}>
            {historyDetail(entry)}
          </Text>
        </View>
      ))}
      {entries.length > HISTORY_SHOWN ? (
        <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setAll(!all)} style={{ alignSelf: "flex-start" }}>
          <Text variant="footnote" tone="tint" style={{ fontWeight: "600" }}>
            {all ? "Show fewer" : `Show all ${entries.length}`}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
