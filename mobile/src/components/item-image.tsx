import { Image } from "expo-image";
import { useMemo, useState } from "react";

import { giftArtFor, giftArtSvg } from "@shared/gift-art";
import { radius, useTheme } from "@/lib/theme";

/** What to pick a gift picture from, for an item with no photo (@shared/gift-art). */
export interface ItemArt {
  title: string;
  categoryName?: string | null;
  /** The picture its owner picked (registry_items.gift_art). Without one, it's guessed. */
  giftArt?: string | null;
}

/**
 * A product picture. With none, or one that won't load (store picture links
 * expire), a gift picture that fits the item: the owner's pick, or a guess
 * from its name and category. Without `art`, a present.
 */
export function ItemImage({
  uri,
  size,
  rounded = radius.md,
  art,
}: {
  uri: string | null | undefined;
  size: number;
  rounded?: number;
  art?: ItemArt;
}) {
  const theme = useTheme();
  const [failed, setFailed] = useState<string | null>(null);
  const key = giftArtFor({ title: art?.title ?? "", categoryName: art?.categoryName, gift_art: art?.giftArt });
  // expo-image draws SVG on iOS and Android, and takes it as a data URI, as BandPattern does.
  const artUri = useMemo(
    () => `data:image/svg+xml;base64,${btoa(giftArtSvg(key, theme.dark ? "dark" : "light"))}`,
    [key, theme.dark],
  );

  if (!uri || failed === uri) {
    return (
      <Image
        source={{ uri: artUri }}
        style={{ width: size, height: size, borderRadius: rounded }}
        contentFit="cover"
        cachePolicy="memory"
        transition={0}
        recyclingKey={artUri}
        accessible={false}
      />
    );
  }
  return (
    <Image
      source={{ uri }}
      style={{ width: size, height: size, borderRadius: rounded, backgroundColor: theme.dark ? theme.surfaceAlt : "#FFFFFF" }}
      contentFit="contain"
      transition={150}
      cachePolicy="memory-disk"
      recyclingKey={uri}
      onError={() => setFailed(uri)}
      accessibilityIgnoresInvertColors
    />
  );
}
