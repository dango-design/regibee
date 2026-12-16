// An account's profile photo in a circle, or the name's initials when there's
// no photo, as the website's ProfileAvatar shows it
// (src/components/profile-avatar.tsx on the website).

import { Image } from "expo-image";
import { View } from "react-native";

import { Text } from "@/components/ui";
import { initials } from "@/lib/format";
import { useTheme } from "@/lib/theme";

export function ProfileAvatar({
  name,
  photoUrl,
  size = 60,
  colors,
}: {
  name: string;
  photoUrl?: string | null;
  size?: number;
  /** Behind the initials and for them, such as a profile's own color. */
  colors?: { bg: string; ink: string };
}) {
  const theme = useTheme();
  const circle = { width: size, height: size, borderRadius: size / 2 };
  if (photoUrl) {
    return (
      <Image
        source={{ uri: photoUrl }}
        style={[circle, { backgroundColor: theme.surfaceAlt }]}
        contentFit="cover"
        accessibilityIgnoresInvertColors
        // The name is next to it, so the photo adds nothing for a screen reader.
        accessible={false}
      />
    );
  }
  return (
    <View style={[circle, { backgroundColor: colors?.bg ?? theme.accentSoft, alignItems: "center", justifyContent: "center" }]}>
      <Text variant="title" style={{ color: colors?.ink ?? theme.onAccentSoft, fontSize: Math.round(size * 0.37), lineHeight: Math.round(size * 0.5) }}>
        {initials(name)}
      </Text>
    </View>
  );
}
