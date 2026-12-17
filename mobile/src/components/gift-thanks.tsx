// A gift's thank-you, once one was sent: the website's GiftThanksLine
// (src/components/gift-thanks.tsx). The list's managers see it on the gift,
// and the giver on Saved → Given. Sending one is
// src/app/registry/[id]/say-thanks.tsx.

import { View } from "react-native";

import { thanksLine, type GiftThanks } from "@shared/gift-thanks";
import { formatGiftDate } from "@shared/gifts";

import { Text } from "@/components/ui";
import { spacing } from "@/lib/theme";

export function GiftThanksLine({ thanks }: { thanks: GiftThanks }) {
  return (
    <View style={{ flexDirection: "row", gap: spacing.sm }}>
      <Text variant="footnote" importantForAccessibility="no" accessibilityElementsHidden>
        ❤️
      </Text>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="footnote" tone="tertiary">
          <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
            {thanksLine(thanks)}
          </Text>
          {` · ${formatGiftDate(thanks.created_at)}`}
        </Text>
        {thanks.body ? (
          <Text variant="footnote" tone="secondary">
            {thanks.body}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
