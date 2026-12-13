// Asks someone without a profile photo to add one, in the place they just
// followed, approved or invited someone: the website's PhotoAskLine
// (src/components/photo-ask-line.tsx on the website). Shows nothing until
// offerPhotoAsk names this spot. "Not now" means it never asks again.

import { useEffect, useState, useSyncExternalStore } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { hidePhotoAsk, shownPhotoAsk, subscribePhotoAsk } from "@shared/photo-ask";

import { Icon } from "@/components/icon";
import { Button, Text } from "@/components/ui";
import { act } from "@/lib/api";
import { useChangeProfilePhoto } from "@/lib/profile-photo";
import { radius, spacing, useTheme } from "@/lib/theme";

export function PhotoAskLine({ spot, style }: { spot: string; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const shown = useSyncExternalStore(subscribePhotoAsk, shownPhotoAsk, shownPhotoAsk);
  const photo = useChangeProfilePhoto();
  const [added, setAdded] = useState(false);

  // Leaving the screen takes the line with it.
  useEffect(() => () => hidePhotoAsk(spot), [spot]);

  if (shown?.spot !== spot) return null;

  async function add(publicId: string) {
    if (await photo.change(publicId)) setAdded(true);
  }

  function notNow() {
    hidePhotoAsk();
    // If it doesn't save, it only means being asked once more.
    act("profile.closePhotoAsk").catch(() => {});
  }

  return (
    <View style={[styles.line, { backgroundColor: theme.tintSoft }, style]}>
      <View style={styles.words}>
        {added ? <Icon name="check" size={15} color={theme.tint} /> : null}
        <Text variant="subhead" style={{ flexShrink: 1 }} accessibilityLiveRegion="polite">
          {added ? "Photo added" : shown.text}
        </Text>
      </View>
      {added ? null : (
        <View style={styles.buttons}>
          <Button title="Add photo" icon="camera" size="small" loading={photo.busy} onPress={() => add(shown.publicId)} />
          <Button title="Not now" size="small" variant="ghost" disabled={photo.busy} onPress={notNow} />
        </View>
      )}
      {photo.error ? (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite">
          {photo.error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { alignSelf: "stretch", borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  words: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  buttons: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
});
