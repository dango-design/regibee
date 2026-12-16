// An event's picture outside its invitation, as the website draws it
// (src/components/event-picture.tsx): the cards on the Events tab and the
// events on Home. It's the top of the invitation drawn small: the scene, the
// background when there's no card, or the cover's color and pattern, with the
// event's name on it in the host's font. A photo on top of the invitation
// shows on its own, since it's often an invitation with its own words.
//
// The event's title is always beside it, so screen readers skip the picture.

import { Image } from "expo-image";
import { useState, type ReactNode } from "react";
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";

import { defaultEventIcon, eventPattern, type EventCardLook } from "@shared/event-design";
import { PICTURE_LINE_HEIGHT, pictureWordsSize } from "@shared/event-picture-words";
import { eventScene } from "@shared/event-scenes";
import type { EventType } from "@shared/events";

import { BandPattern } from "@/components/band-pattern";
import { Icon } from "@/components/icon";
import { backdropFor } from "@/components/invitation/band-card";
import { useInvitationColors } from "@/components/invitation/colors";
import { eventIconName } from "@/components/invitation/event-icon";
import { ON_PHOTO, sceneInk } from "@/components/invitation/scene";
import { SceneFill } from "@/components/list-cover-fill";
import { useTheme } from "@/lib/theme";
import { titleFontPreviewStyle } from "@/lib/title-fonts";

export function EventPicture({
  event,
  large = false,
  style,
}: {
  event: EventCardLook & { title: string; eventType: EventType; imageUrl?: string | null };
  /** For a band across a card: the icon above the name, and the scene's wide picture. */
  large?: boolean;
  /** The box's size and corners. */
  style: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const colors = useInvitationColors(event.themeColor, event.eventType);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const words = { title: event.title, font: event.titleFont, box };

  let fill: string = theme.surface;
  let content: ReactNode;
  // A scene newer than this build is null here, so its card draws the cover's color.
  const scene = eventScene(event.scene);
  // A photo in a frame: a circle above the name. Older servers don't say where the photo goes: it's on top.
  const photo =
    event.imageUrl && event.photoPlacement === "frame" ? (
      <Image source={{ uri: event.imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
    ) : null;
  if (event.imageUrl && !photo) {
    content = (
      <>
        <Image source={{ uri: event.imageUrl }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
        {event.photoPlacement === "behind" ? (
          <>
            <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0, 0, 0, 0.4)" }]} />
            <PictureWords {...words} style={{ ...ON_PHOTO, textShadowRadius: 3 }} />
          </>
        ) : null}
      </>
    );
  } else if (scene) {
    // The fill shows until the picture loads. It's dark in dark mode, under the white words.
    fill = theme.dark ? "#05070F" : scene.wash;
    content = (
      <>
        <SceneFill scene={scene} small={!large} words />
        <PictureWords {...words} circle={photo} onScene style={{ ...sceneInk(scene, theme.dark), textShadowRadius: 8 }} />
      </>
    );
  } else {
    // Older servers send no icon: the occasion's, as before.
    const iconId = event.icon === undefined ? defaultEventIcon(event.eventType) : event.icon;
    const backdrop = backdropFor(event.backdrop ?? null, theme.dark);
    fill = backdrop ?? colors.fill;
    // A small box has room for the name or an icon, not both.
    const icon = large && iconId ? <Icon name={eventIconName(iconId)} size={24} color={colors.ink} /> : null;
    content = (
      <>
        {/* White over the color, as on the cover. A background with no card has no pattern. */}
        {backdrop ? null : (
          <View style={[StyleSheet.absoluteFill, { opacity: theme.dark ? 0.1 : 0.7 }]}>
            <BandPattern patternId={eventPattern(event.headerPattern).id} color="#FFFFFF" />
          </View>
        )}
        <PictureWords {...words} circle={photo ?? icon} style={{ color: theme.text }} />
      </>
    );
  }
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={({ nativeEvent: { layout } }) => {
        if (layout.width !== box.width || layout.height !== box.height) setBox({ width: layout.width, height: layout.height });
      }}
      style={[styles.box, style, { backgroundColor: fill }]}
    >
      {content}
    </View>
  );
}

/** The event's name in the middle of its picture, as big as fits (@shared/event-picture-words), under a circle when there is one. */
function PictureWords({
  title,
  font,
  box,
  circle,
  onScene = false,
  style,
}: {
  title: string;
  font?: string | null;
  /** The picture's size, 0 until it's laid out. */
  box: { width: number; height: number };
  /** The icon or the framed photo. */
  circle?: ReactNode;
  /** A little above the middle, where scenes are kept empty for words. */
  onScene?: boolean;
  style: TextStyle;
}) {
  const theme = useTheme();
  if (!box.width) return null;
  const height = box.height * (onScene ? 0.86 : 1);
  const across = height * 0.34;
  const { size, lines } = pictureWordsSize(
    title,
    font,
    { width: box.width * (onScene ? 0.76 : 0.84), height: height * (circle ? 0.46 : 0.66) },
    28,
  );
  if (size === 0) return null;
  return (
    <View style={[styles.words, { height }]}>
      {circle ? (
        <View
          style={[
            styles.circle,
            { width: across, height: across, borderRadius: across / 2, marginBottom: height * 0.04, backgroundColor: theme.surface },
          ]}
        >
          {circle}
        </View>
      ) : null}
      {/* The phone's own fonts can run wider than the website's, so a name that doesn't fit shrinks. */}
      <Text
        allowFontScaling={false}
        numberOfLines={lines.length}
        adjustsFontSizeToFit
        minimumFontScale={0.5}
        style={[titleFontPreviewStyle(font ?? "modern"), styles.name, { fontSize: size, lineHeight: size * PICTURE_LINE_HEIGHT }, style]}
      >
        {lines.join("\n")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: "hidden" },
  words: { position: "absolute", top: 0, left: 0, right: 0, alignItems: "center", justifyContent: "center", paddingHorizontal: "5%" },
  circle: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  name: { textAlign: "center" },
});
