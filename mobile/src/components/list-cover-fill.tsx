// What fills a list's card, strip or swatch: its photo, the scene from its
// design, or its color and pattern. The website's is listFill
// (src/components/list-cover-fill.tsx). Their data is a ListLook
// (@shared/list-look).

import { Image } from "expo-image";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { eventPattern } from "@shared/event-design";
import { scenePicture, sceneOnCard, type EventScene } from "@shared/event-scenes";
import { listHeader } from "@shared/list-headers";
import { drawnCover, type ListLook } from "@shared/list-look";

import { BandPattern } from "@/components/band-pattern";
import { useCoverPaint } from "@/components/designed-list";
import type { IconName } from "@/components/icon";
import { eventIconName } from "@/components/invitation/event-icon";
import { SITE_URL } from "@/lib/supabase";
import { useTheme } from "@/lib/theme";

/**
 * A scene filling a list's or an event's card. Its box clips. `small` is for a
 * small box. `words` is for an event's, which has its name on it.
 */
export function SceneFill({ scene, small = false, words = false }: { scene: EventScene; small?: boolean; words?: boolean }) {
  const { dark } = useTheme();
  return (
    <>
      <Image
        source={{ uri: `${SITE_URL}${scenePicture(scene.id, small ? "small" : "wide")}` }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition={sceneOnCard(scene, words)}
        transition={small ? 0 : 150}
        cachePolicy="memory-disk"
        accessible={false}
        accessibilityIgnoresInvertColors
      />
      {dark ? <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0, 0, 0, 0.42)" }]} /> : null}
    </>
  );
}

export interface ListFill {
  /** The box's color. The box clips. */
  bg: string;
  /** For an icon or small words in the list's color. */
  ink: string;
  /** First inside the box: the photo, the scene or the pattern. */
  layer: ReactNode;
  /** The icon to put on it, or null on a photo or a scene, and when its managers chose none. */
  icon: IconName | null;
}

/**
 * How to fill a box with a list's look. `scale` draws the pattern smaller, for
 * a small box. `small` is for a swatch, which needs only the scene's small
 * picture. An older server sends no look: that's the default band with a gift.
 */
export function useListFill(look: ListLook | null | undefined, { scale = 1, small = false } = {}): ListFill {
  const { dark } = useTheme();
  const header = listHeader(look?.header ?? null);
  const tones = dark ? header.color.dark : header.color.light;
  const cover = drawnCover(look);
  const paint = useCoverPaint(cover?.color ?? header.color.light.bg);
  if (look?.photoUrl) {
    return {
      bg: tones.bg,
      ink: tones.ink,
      layer: (
        <Image source={{ uri: look.photoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={small ? 0 : 150} cachePolicy="memory-disk" />
      ),
      icon: null,
    };
  }
  if (cover?.scene) {
    return {
      bg: cover.scene.wash,
      ink: tones.ink,
      layer: <SceneFill scene={cover.scene} small={small} />,
      icon: null,
    };
  }
  const icon = cover?.noIcon ? null : eventIconName(look?.icon ?? "gift");
  if (!cover) {
    return { bg: tones.bg, ink: tones.ink, layer: <BandPattern patternId={header.pattern.id} color={tones.pattern} scale={scale} />, icon };
  }
  return {
    bg: paint.fill,
    ink: paint.ink,
    layer: (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: paint.pattern.opacity }]}>
        <BandPattern patternId={eventPattern(cover.pattern).id} color={paint.pattern.color} scale={scale} />
      </View>
    ),
    icon,
  };
}
