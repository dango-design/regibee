// Home's question after Christmas or the viewer's own party: "Who gave you what
// this Christmas?" It's asked once. "Not now" and Done both end it. The
// website's card (src/components/gift-history/roundup-card.tsx).

import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import type { DashboardGiftRoundup } from "@shared/dashboard-page-types";

import { GiftFaces } from "@/components/gift-history/faces";
import { ItemImage } from "@/components/item-image";
import { Button, Card, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useGiftAction } from "@/lib/gift-history-data";
import { radius, spacing } from "@/lib/theme";

const PICTURES = ["blanket", "gift", "mug", "book"] as const;

export function RoundupCard({ roundup }: { roundup: DashboardGiftRoundup }) {
  const { run, isPending } = useGiftAction();
  // Until Home has loaded again without it.
  const [hidden, setHidden] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (hidden === roundup.key) return null;

  async function hide() {
    setError(null);
    try {
      await run("hideRoundup", [roundup.key], { wait: false });
      setHidden(roundup.key);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Card style={{ padding: spacing.lg, gap: spacing.md }}>
      <View
        style={{ flexDirection: "row", gap: spacing.sm }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {PICTURES.map((art) => (
          <ItemImage key={art} uri={null} size={56} rounded={radius.md} art={{ title: "", giftArt: art }} />
        ))}
      </View>
      <View style={{ gap: 4 }}>
        <Text variant="title" accessibilityRole="header">
          {roundup.question}
        </Text>
        <Text variant="callout" tone="secondary">
          {roundup.line}
        </Text>
      </View>
      {roundup.faces.length > 0 ? (
        <View
          style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {roundup.faces.map((people, i) => (
            <GiftFaces key={i} people={people} size="sm" />
          ))}
          {roundup.more > 0 ? (
            <Text variant="footnote" tone="secondary">
              +{roundup.more}
            </Text>
          ) : null}
        </View>
      ) : null}
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <Button
          title="Fill it in"
          size="medium"
          onPress={() => router.push({ pathname: "/gifts/round-up/[key]", params: { key: roundup.key } })}
        />
        <Button title="Not now" size="medium" variant="secondary" loading={isPending} onPress={hide} />
      </View>
    </Card>
  );
}
