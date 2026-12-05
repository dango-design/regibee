// The pattern on a list's band (@shared/list-headers), drawn to fill its
// parent. The website draws each pattern as a repeating SVG background. The
// app has no repeating background, so it lays the same SVG tile out in rows
// of images, starting from the top-left corner as the website does.
//
// expo-image draws SVG on iOS and Android, and takes the tile as a data URI.
// Every copy of a tile has the same URI, so it's decoded once.

import { Image } from "expo-image";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";

import { patternTile, patternTileSvg } from "@shared/list-headers";

/** The gap between the dots of the Dots pattern, as on the website. */
const DOT_GAP = 20;

export function BandPattern({
  patternId,
  color,
  scale = 1,
}: {
  patternId: string;
  color: string;
  /** Draws the pattern smaller, for a small copy of the band such as a list's swatch. */
  scale?: number;
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const tile = useMemo(() => {
    if (patternId === "dots") return null;
    const t = patternTile(patternId, color);
    return t ? { size: t.size, uri: `data:image/svg+xml;base64,${btoa(patternTileSvg(t))}` } : null;
  }, [patternId, color]);

  const step = (patternId === "dots" ? DOT_GAP : tile?.size ?? 0) * scale;
  const cols = step ? Math.ceil(size.width / step) : 0;
  const rows = step ? Math.ceil(size.height / step) : 0;

  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width !== size.width || height !== size.height) setSize({ width, height });
      }}
    >
      {Array.from({ length: rows }, (_, row) => (
        <View key={row} style={{ flexDirection: "row", height: step }}>
          {Array.from({ length: cols }, (_, col) =>
            tile ? (
              <Image
                key={col}
                source={{ uri: tile.uri }}
                style={{ width: step, height: step }}
                contentFit="fill"
                cachePolicy="memory"
                transition={0}
                accessible={false}
              />
            ) : (
              // The website's dots: a 1.4px dot in the middle of every 20px square, or a smaller square when scaled.
              <View key={col} style={{ width: step, height: step, alignItems: "center", justifyContent: "center" }}>
                <View style={{ width: 2.8, height: 2.8, borderRadius: 1.4, backgroundColor: color }} />
              </View>
            )
          )}
        </View>
      ))}
    </View>
  );
}
