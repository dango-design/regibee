// The band at the top of an invitation, as a card: the color, the pattern in
// white over it, the host's shape (rounded, square or an arch) and frame
// (lines inside its edge, in its ink: solid, double, dashed or dotted). The invitation (InvitationHero in
// ./details.tsx) and the event form's preview both draw it. The website draws
// the same with classes (src/lib/invitation-style.ts).
//
// React Native's corner radius is a number, so an arch's top corners are
// half the band's width, measured once it's laid out, like the website's.

import { Image } from "expo-image";
import { useState, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { BandPattern } from "@/components/band-pattern";
import { radius as RADIUS, useTheme } from "@/lib/theme";

/** How far each frame line sits inside the band's edge. */
const FRAME_INSETS = { line: [12], double: [12, 18], dashed: [12], dotted: [12] } as Record<string, number[]>;

/** How to draw a band's pattern. */
export interface PatternPaint {
  color: string;
  opacity: number;
}

export function BandCard({
  fill,
  ink,
  patternId,
  pattern,
  background,
  shape,
  frame,
  cornerRadius = RADIUS.lg,
  style,
  children,
}: {
  fill: string;
  ink: string;
  patternId: string;
  /** The pattern's color. White when left out, faint in dark mode, as the website draws an invitation's. */
  pattern?: PatternPaint;
  /** Drawn in place of the pattern, such as a photo across the card. */
  background?: ReactNode;
  shape: string;
  frame: string;
  /** The rounded shape's corners. */
  cornerRadius?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const theme = useTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  // An arch's top is half an ellipse on the website. Here it's a circle,
  // no taller than half the band, so the text under it stays clear.
  const arch = size.width ? Math.min(size.width / 2, size.height * 0.45) : cornerRadius;
  const corners = (inset: number) => {
    if (shape === "square") return { borderRadius: 0 };
    const bottom = Math.max(cornerRadius - inset, 4);
    const top = shape === "arch" ? Math.max(arch - inset, 4) : bottom;
    return {
      borderTopLeftRadius: top,
      borderTopRightRadius: top,
      borderBottomLeftRadius: bottom,
      borderBottomRightRadius: bottom,
    };
  };
  return (
    <View
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (width !== size.width || height !== size.height) setSize({ width, height });
      }}
      style={[{ backgroundColor: fill, overflow: "hidden" }, style, corners(0), shape === "arch" && { paddingTop: 72 }]}
    >
      {background ??
        (patternId === "plain" ? null : (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: pattern?.opacity ?? (theme.dark ? 0.1 : 0.7) }]}>
            <BandPattern patternId={patternId} color={pattern?.color ?? "#FFFFFF"} />
          </View>
        ))}
      {(FRAME_INSETS[frame] ?? []).map((inset, index) => (
        <View
          key={inset}
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            corners(inset),
            {
              margin: inset,
              // Dots need a wider border to read as dots, as on the website.
              borderWidth: frame === "dotted" ? 2.5 : index === 0 ? 1.5 : 1,
              borderStyle: frame === "dashed" || frame === "dotted" ? frame : "solid",
              borderColor: ink,
              opacity: theme.dark ? 0.35 : 0.45,
            },
          ]}
        />
      ))}
      {children}
    </View>
  );
}

/**
 * The host's photo in a circle on the band, in place of the icon, when the
 * host puts it in a frame (photo_placement in src/lib/event-design.ts).
 */
export function BandPhoto({ uri, label }: { uri: string; label: string }) {
  const theme = useTheme();
  return (
    <View style={{ padding: 6, borderRadius: 999, backgroundColor: theme.surface, boxShadow: "0 2px 6px rgba(16, 24, 40, 0.15)" }}>
      <Image source={{ uri }} style={{ width: 120, height: 120, borderRadius: 60 }} contentFit="cover" accessibilityLabel={label} />
    </View>
  );
}

/**
 * The page behind the invitation in the current mode: the host's
 * background (eventBackdrop in src/lib/event-design.ts), or null for the
 * app's own.
 */
export function backdropFor(colors: { light: string; dark: string } | null, dark: boolean): string | null {
  return colors ? (dark ? colors.dark : colors.light) : null;
}
