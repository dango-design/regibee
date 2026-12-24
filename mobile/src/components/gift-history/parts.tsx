// Small pieces the gift history's screens share.

import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import type { GiftWay } from "@shared/gift-history";

import { Icon } from "@/components/icon";
import { Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";

/** Which way a gift went: in for one that came to the viewer, out for one they gave. */
export function WayArrow({ way, size = 13 }: { way: GiftWay; size?: number }) {
  const theme = useTheme();
  return <Icon name={way === "in" ? "giftIn" : "giftOut"} size={size} color={way === "in" ? theme.success : theme.tint} weight="semibold" />;
}

/** Said wherever the history shows, since the people in it aren't told. */
export function OnlyYou({ style }: { style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View style={[styles.line, style]}>
      <Icon name="lock" size={14} color={theme.textSecondary} />
      <Text variant="footnote" tone="secondary" style={{ flexShrink: 1 }}>
        Only you see this.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: 6 },
});
