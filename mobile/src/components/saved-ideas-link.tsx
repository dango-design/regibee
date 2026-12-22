// "You saved 2 gift ideas for Mom", which opens Gift ideas. It shows where
// that person's occasions come up, and only to the account that saved the
// ideas: the server sends them to nobody else. The website's SavedIdeasLink
// (src/components/saved-ideas-link.tsx).

import { router } from "expo-router";
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from "react-native";

import { savedIdeasText, type SavedIdeas } from "@shared/gift-ideas";

import { Icon } from "@/components/icon";
import { haptic, Text } from "@/components/ui";
import { useTheme } from "@/lib/theme";

export function SavedIdeasLink({
  ideas,
  onlyYou = false,
  style,
}: {
  ideas: SavedIdeas;
  /** Says that only the viewer sees it, on a page other people open too. */
  onlyYou?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      hitSlop={6}
      onPress={() => {
        haptic();
        // The time makes each tap a new one, so it opens Gift ideas again
        // after someone switched the Saved tab to another view.
        router.navigate({ pathname: "/saved", params: { tab: "ideas", at: String(Date.now()) } });
      }}
      style={({ pressed }) => [styles.line, { opacity: pressed ? 0.5 : 1 }, style]}
    >
      <Icon name="lightbulb" size={15} color={theme.tint} />
      <Text variant="footnote" tone="tertiary" style={{ flexShrink: 1 }}>
        <Text variant="footnote" style={{ color: theme.tint, fontWeight: "600" }}>
          {savedIdeasText(ideas)}
        </Text>
        {onlyYou ? " · Only you see this" : ""}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "flex-start", gap: 6, paddingVertical: 4 },
});
