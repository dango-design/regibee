// The people on a gift history entry: one face, or a couple's side by side,
// as on the website (src/components/gift-history/gift-faces.tsx). Someone with
// no Regibee profile has a dashed circle, so it's clear they're only a name
// the viewer wrote down.

import { StyleSheet, View } from "react-native";

import { ProfileAvatar } from "@/components/profile-avatar";
import { Text } from "@/components/ui";
import { initials } from "@/lib/format";
import { useTheme } from "@/lib/theme";

export interface GiftFace {
  name: string;
  photoUrl?: string | null;
  /** They have a Regibee profile that the viewer follows. */
  linked: boolean;
}

export function faceOf(person: { name: string; photoUrl?: string | null; publicId?: string | null }): GiftFace {
  return { name: person.name, photoUrl: person.photoUrl, linked: Boolean(person.publicId) };
}

const SIZES = { sm: { face: 28, overlap: 6 }, md: { face: 40, overlap: 10 }, lg: { face: 80, overlap: 20 } } as const;
const RING = 2;
/** The most faces it shows. The names beside them say who everyone is. */
const SHOWN = 3;

/** The names are always beside it, so screen readers skip it. */
export function GiftFaces({ people, size = "md", behind }: { people: GiftFace[]; size?: keyof typeof SIZES; behind?: string }) {
  const theme = useTheme();
  const { face, overlap } = SIZES[size];
  const shown = people.slice(0, SHOWN);
  const ring = shown.length > 1 ? RING : 0;
  return (
    <View style={styles.row} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {shown.map((person, i) => (
        <View
          key={`${person.name}-${i}`}
          style={{
            marginLeft: i === 0 ? 0 : -overlap,
            borderRadius: face,
            borderWidth: ring,
            // Cuts a gap between two faces, in the color of what's behind them.
            borderColor: behind ?? theme.surface,
            backgroundColor: behind ?? theme.surface,
          }}
        >
          {person.linked || person.photoUrl ? (
            <ProfileAvatar name={person.name} photoUrl={person.photoUrl} size={face} colors={{ bg: theme.tintSoft, ink: theme.tint }} />
          ) : (
            <View
              style={[
                styles.dashed,
                { width: face, height: face, borderRadius: face / 2, borderColor: theme.textTertiary, backgroundColor: theme.surfaceAlt },
              ]}
            >
              <Text
                variant="title"
                tone="secondary"
                maxFontSizeMultiplier={1}
                style={{ fontSize: Math.round(face * 0.37), lineHeight: Math.round(face * 0.5) }}
              >
                {initials(person.name)}
              </Text>
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  dashed: { borderWidth: 1, borderStyle: "dashed", alignItems: "center", justifyContent: "center" },
});
