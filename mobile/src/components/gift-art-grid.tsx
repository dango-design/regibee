// Every gift picture as a button, with the chosen one marked, for an item
// with no photo (@shared/gift-art). The website's is GiftArtChoices.

import { Pressable, View } from "react-native";

import { GIFT_ART_KEYS, giftArtLabel, type GiftArtKey } from "@shared/gift-art";
import { ItemImage } from "@/components/item-image";
import { radius, spacing, useTheme } from "@/lib/theme";

const SIZE = 52;

export function GiftArtGrid({ value, onChange }: { value: GiftArtKey; onChange: (art: GiftArtKey) => void }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.sm }}>
      {GIFT_ART_KEYS.map((art) => {
        const selected = art === value;
        return (
          <Pressable
            key={art}
            accessibilityRole="imagebutton"
            accessibilityLabel={giftArtLabel(art)}
            accessibilityState={{ selected }}
            onPress={() => onChange(art)}
            style={({ pressed }) => ({
              borderRadius: radius.md + 2,
              borderWidth: 2,
              borderColor: selected ? theme.tint : "transparent",
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <ItemImage uri={null} size={SIZE} art={{ title: "", giftArt: art }} />
          </Pressable>
        );
      })}
    </View>
  );
}
