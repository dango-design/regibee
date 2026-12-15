// What fills a band in an event's look: what's behind its invitation (a
// photo, the scene, or the background's color when there's no card), or else
// the cover's color and pattern. The band at the top of the event's screen
// for hosts (./host-band.tsx) and the event's bar on a list's screen use it.
// The website's is in src/components/event-host-band.tsx.

import { Image } from "expo-image";
import type { ReactNode } from "react";
import { StyleSheet, View, type TextStyle } from "react-native";

import { eventPattern, type EventBandLook } from "@shared/event-design";
import { eventScene, scenePicture, type EventScene } from "@shared/event-scenes";
import type { EventType } from "@shared/events";

import { BandPattern } from "@/components/band-pattern";
import type { ListWords } from "@/components/designed-list";
import { backdropFor } from "@/components/invitation/band-card";
import { useInvitationColors } from "@/components/invitation/colors";
import { ON_PHOTO, sceneInk, SHADOW_ROOM } from "@/components/invitation/scene";
import { CoverPhoto } from "@/components/list-band";
import { SITE_URL } from "@/lib/supabase";
import { useTheme } from "@/lib/theme";

export interface EventBand {
  /** The band's color and the ink for a header over it, or null over a picture, where the header keeps the app's own. */
  bar: { bg: string; ink: string } | null;
  /** First inside the band, which clips. */
  fill: ReactNode;
  words: ListWords;
  /** For an icon in the event's color, on a white box. */
  iconInk: string;
}

const same = (style: TextStyle): ListWords => ({ label: style, title: style, secondary: style });

export function useEventBand(event: {
  event_type: EventType;
  theme_color?: string | null;
  header_pattern?: string | null;
  /** From eventBandLook. Older servers send none, and the color and pattern show. */
  look?: EventBandLook;
}): EventBand {
  const theme = useTheme();
  const colors = useInvitationColors(event.theme_color, event.event_type);
  const { photo, scene: sceneId, backdrop } = event.look ?? {};
  if (photo) return { bar: null, fill: <CoverPhoto uri={photo} />, words: same({ ...ON_PHOTO, ...SHADOW_ROOM }), iconInk: colors.ink };
  // A scene newer than this build is null here, so the cover's color shows.
  const scene = eventScene(sceneId);
  if (scene) return { bar: null, fill: <BandScene scene={scene} />, words: same({ ...sceneInk(scene, theme.dark), ...SHADOW_ROOM }), iconInk: colors.ink };
  const words: ListWords = { label: { color: colors.ink }, title: { color: theme.text }, secondary: { color: theme.textSecondary } };
  const background = backdropFor(backdrop ?? null, theme.dark);
  if (background) {
    return {
      bar: { bg: background, ink: theme.textSecondary },
      fill: <View style={[StyleSheet.absoluteFill, { backgroundColor: background }]} />,
      words: { ...words, label: { color: theme.textTertiary } },
      iconInk: theme.textSecondary,
    };
  }
  return {
    bar: { bg: colors.fill, ink: colors.ink },
    fill: (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.fill }]}>
        {/* White over the color, faint in dark mode, as on the invitation's band. */}
        <View style={[StyleSheet.absoluteFill, { opacity: theme.dark ? 0.1 : 0.7 }]}>
          <BandPattern patternId={eventPattern(event.header_pattern).id} color="#FFFFFF" />
        </View>
      </View>
    ),
    words,
    iconInk: colors.ink,
  };
}

/** How solid the shade behind the words is, by their color. White words need more: a bright cloud can be right behind them. */
const SHADES: Record<EventScene["ink"], number> = { light: 0.82, dark: 0.55 };

/**
 * The scene across the band, from a third of the way down, since the top of
 * many scenes is only sky. The words sit on the left, where a scene can have
 * a tree or a moon, so a shade of the picture's own color goes behind them.
 */
function BandScene({ scene }: { scene: EventScene }) {
  const { dark } = useTheme();
  const wash = dark ? "#05070f" : scene.wash;
  // Less in dark mode, where the picture is dimmed already.
  const shade = (opacity: number) =>
    `${wash}${Math.round((dark ? opacity * 0.6 : opacity) * 255)
      .toString(16)
      .padStart(2, "0")}`;
  const solid = SHADES[scene.ink];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: scene.wash }]}>
      <Image
        source={{ uri: `${SITE_URL}${scenePicture(scene.id, "wide")}` }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        contentPosition={{ left: "50%", top: "35%" }}
        transition={150}
        cachePolicy="memory-disk"
        accessible={false}
        accessibilityIgnoresInvertColors
      />
      {dark ? <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0, 0, 0, 0.42)" }]} /> : null}
      <View
        style={[
          StyleSheet.absoluteFill,
          { experimental_backgroundImage: `linear-gradient(to right, ${shade(solid)} 0%, ${shade(solid)} 45%, ${shade(solid * 0.3)} 100%)` },
        ]}
      />
    </View>
  );
}
