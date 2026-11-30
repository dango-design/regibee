// An update's sentence on Home, such as "Ana is giving Rain jacket from
// Baby Lee", with the parts homeUpdateText and followingUpdateText mark
// `strong` in bold.

import { Text as RNText } from "react-native";

import type { TextPart } from "@shared/home-feed";

import { Text } from "@/components/ui";

export function UpdateText({ parts, numberOfLines = 3 }: { parts: TextPart[]; numberOfLines?: number }) {
  return (
    <Text variant="subhead" numberOfLines={numberOfLines}>
      {/* React Native's own Text inside ours keeps our size and color. */}
      {parts.map((part, index) => (
        <RNText key={index} style={part.strong ? { fontWeight: "600" } : undefined}>
          {part.text}
        </RNText>
      ))}
    </Text>
  );
}
