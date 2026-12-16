// An event's picture outside its invitation, as the website draws it
// (src/components/event-picture.tsx): the cards on the Events tab and the
// events on Home. It's the invitation's uploaded picture, or the scene, the
// background when there's no card, or the cover's color and pattern.

import { Image } from "expo-image";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { defaultEventIcon, eventPattern, type EventCardLook } from "@shared/event-design";
import { eventScene } from "@shared/event-scenes";
import type { EventType } from "@shared/events";

import { BandPattern } from "@/components/band-pattern";
import { Icon } from "@/components/icon";
import { backdropFor } from "@/components/invitation/band-card";
import { useInvitationColors } from "@/components/invitation/colors";
import { eventIconName } from "@/components/invitation/event-icon";
import { SceneFill } from "@/components/list-cover-fill";
import { useTheme } from "@/lib/theme";

export function EventPicture({
  event,
  large = false,
  style,
}: {
  event: EventCardLook & { eventType: EventType; imageUrl?: string | null };
  /** For a band across a card: a larger icon, and the scene's wide picture. */
  large?: boolean;
  /** The box's size and corners. */
  style: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const colors = useInvitationColors(event.themeColor, event.eventType);
  const box = [styles.box, style];
  if (event.imageUrl) {
    return (
      <View style={box}>
        <Image source={{ uri: event.imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
      </View>
    );
  }
  // A scene newer than this build is null here, so its card draws the cover's color.
  const scene = eventScene(event.scene);
  if (scene) {
    return (
      <View style={[box, { backgroundColor: scene.wash }]}>
        <SceneFill scene={scene} small={!large} />
      </View>
    );
  }
  // Older servers send no icon: the occasion's, as before.
  const iconId = event.icon === undefined ? defaultEventIcon(event.eventType) : event.icon;
  const backdrop = backdropFor(event.backdrop ?? null, theme.dark);
  const circle = large ? 48 : 30;
  return (
    <View style={[box, { backgroundColor: backdrop ?? colors.fill }]}>
      {/* White over the color, as on the cover. A background with no card has no pattern. */}
      {backdrop ? null : (
        <View style={[StyleSheet.absoluteFill, { opacity: theme.dark ? 0.1 : 0.7 }]}>
          <BandPattern patternId={eventPattern(event.headerPattern).id} color="#FFFFFF" />
        </View>
      )}
      {iconId ? (
        <View style={[styles.icon, { width: circle, height: circle, borderRadius: circle / 2, backgroundColor: theme.surface }]}>
          <Icon name={eventIconName(iconId)} size={large ? 24 : 16} color={colors.ink} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  icon: { alignItems: "center", justifyContent: "center" },
});
