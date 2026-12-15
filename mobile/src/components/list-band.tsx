// What fills the band at the top of a list: the owner's color and pattern,
// or their photo across the whole band, with a dark wash so white words read
// on it. Put it first inside a view that clips. The website's is ListHeroBand
// (src/components/list-hero-band.tsx), and the choices are in @shared/list-headers.

import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";

import type { ListHeader } from "@shared/list-headers";

import { BandPattern } from "@/components/band-pattern";
import { useTheme } from "@/lib/theme";

/** Whether the list's photo fills the band. */
export function hasCoverPhoto(header: ListHeader, photoUrl: string | null | undefined): photoUrl is string {
  return Boolean(photoUrl) && header.photo === "cover";
}

/** The band's fill and the colors of the words on it. */
export function useBandTones(header: ListHeader, photoUrl: string | null | undefined) {
  const theme = useTheme();
  const tones = theme.dark ? header.color.dark : header.color.light;
  return hasCoverPhoto(header, photoUrl)
    ? { bg: "#231B18", ink: "#FFFFFF", title: "#FFFFFF", secondary: "#FFFFFF" }
    : { bg: tones.bg, ink: tones.ink, title: theme.text, secondary: theme.textSecondary };
}

export function ListBandFill({ header, photoUrl }: { header: ListHeader; photoUrl: string | null | undefined }) {
  const theme = useTheme();
  if (!hasCoverPhoto(header, photoUrl)) {
    const tones = theme.dark ? header.color.dark : header.color.light;
    return <BandPattern patternId={header.pattern.id} color={tones.pattern} />;
  }
  return <CoverPhoto uri={photoUrl} />;
}

/** A photo filling a cover, dark enough for white words on it. */
export function CoverPhoto({ uri }: { uri: string }) {
  const theme = useTheme();
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Image
        source={{ uri }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        transition={150}
        cachePolicy="memory-disk"
        accessibilityIgnoresInvertColors
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.dark ? "rgba(0,0,0,0.55)" : "rgba(0,0,0,0.45)" }]} />
    </View>
  );
}
