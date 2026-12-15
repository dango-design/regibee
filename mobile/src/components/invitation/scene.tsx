// The illustrated scene behind an invitation (@shared/event-scenes): the
// picture from the website, with its lights flickering, its balloons rising
// and sinking, and what falls or twinkles over it. The website's
// InvitationSceneLayer (src/components/invitation-scene.tsx) draws the same on
// a canvas. Here each piece is a small native view, so there are fewer.
//
// An invitation's screen puts it behind its scroll view, which is transparent
// then (useInvitationBackdrop), so the picture stays put while the invitation
// scrolls over it. A list with no card has it at the top of its page instead
// (SceneStage).

import { Image } from "expo-image";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type ViewStyle } from "react-native";

import { mix } from "@shared/event-colors";
import {
  FALLING_COLORS,
  SCENE_RATIOS,
  sceneFloatPicture,
  sceneParts,
  scenePicture,
  type EventScene,
  type SceneMotion,
  type SceneShape,
} from "@shared/event-scenes";

import { SITE_URL } from "@/lib/supabase";
import { useTheme } from "@/lib/theme";

/** Whether the phone asks for less motion, or null until it answers. */
export function useMotionSetting(): boolean | null {
  const [less, setLess] = useState<boolean | null>(null);
  useEffect(() => {
    let gone = false;
    void AccessibilityInfo.isReduceMotionEnabled()
      // No answer means no motion, so an opening never leaves the words hidden.
      .catch(() => true)
      .then((on) => {
        if (!gone) setLess(on);
      });
    const listener = AccessibilityInfo.addEventListener("reduceMotionChanged", setLess);
    return () => {
      gone = true;
      listener.remove();
    };
  }, []);
  return less;
}

/** Whether the phone asks for less motion. True until it answers, so nothing moves before that. */
export function useLessMotion(): boolean {
  return useMotionSetting() ?? true;
}

/** A value that runs from 0 to 1 over and over, starting `from` partway. `back` runs it back to 0 each time. */
function useLoop(duration: number, from: number, back = false): Animated.Value {
  const [value] = useState(() => new Animated.Value(from));
  useEffect(() => {
    const easing = back ? Easing.inOut(Easing.ease) : Easing.linear;
    const run = (toValue: number, time: number) => Animated.timing(value, { toValue, duration: time, easing, useNativeDriver: true });
    const loop = Animated.loop(
      back ? Animated.sequence([run(1, duration), run(0, duration)]) : Animated.sequence([run(1, duration), Animated.timing(value, { toValue: 0, duration: 0, useNativeDriver: true })]),
    );
    // The first pass only covers what's left, so the pieces start spread out.
    const first = run(1, duration * (1 - from));
    const rest = back ? run(0, duration) : Animated.timing(value, { toValue: 0, duration: 0, useNativeDriver: true });
    let stopped = false;
    Animated.sequence([first, rest]).start(({ finished }) => {
      if (finished && !stopped) loop.start();
    });
    return () => {
      stopped = true;
      value.stopAnimation();
      loop.stop();
    };
  }, [value, duration, from, back]);
  return value;
}

// The same spread every time, with no two pieces in step.
const spread = (i: number, step: number) => (i * step) % 1;

/** The shape of a flake, petal, leaf or piece of confetti. */
export function pieceStyle(kind: keyof typeof FALLING_COLORS, size: number, color: string): ViewStyle {
  if (kind === "snow") return { width: size, height: size, borderRadius: size / 2, backgroundColor: color };
  if (kind === "confetti") return { width: size * 0.6, height: size, backgroundColor: color };
  // Two round corners and two pointed ones make a petal or a leaf.
  return {
    width: size * 0.8,
    height: size,
    borderTopLeftRadius: size,
    borderBottomRightRadius: size,
    borderTopRightRadius: kind === "petals" ? size * 0.35 : 1,
    borderBottomLeftRadius: kind === "petals" ? size * 0.35 : 1,
    backgroundColor: color,
  };
}

const FALL = {
  snow: { count: 26, seconds: [13, 24], size: [3, 8] },
  petals: { count: 9, seconds: [20, 32], size: [9, 15] },
  leaves: { count: 6, seconds: [18, 28], size: [13, 20] },
} as const;

function FallingPiece({ kind, i, width, height }: { kind: keyof typeof FALL; i: number; width: number; height: number }) {
  const { seconds, size } = FALL[kind];
  const a = spread(i, 0.618);
  const b = spread(i, 0.414);
  const progress = useLoop((seconds[1] - a * (seconds[1] - seconds[0])) * 1000, spread(i, 0.732));
  const sway = kind === "snow" ? 10 : 24;
  const colors = FALLING_COLORS[kind];
  return (
    <Animated.View
      style={[
        styles.piece,
        pieceStyle(kind, size[0] + a * (size[1] - size[0]), colors[i % colors.length]),
        {
          left: b * width,
          opacity: kind === "snow" ? 0.6 + a * 0.4 : 0.9,
          transform: [
            { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-24, height + 24] }) },
            { translateX: progress.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, sway, 0, -sway, 0] }) },
            ...(kind === "snow"
              ? []
              : [{ rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ["0deg", i % 2 ? "540deg" : "-540deg"] }) }]),
          ],
        },
      ]}
    />
  );
}

/** A floating seed: it crosses from left to right, bobbing. */
function Seed({ i, width, height }: { i: number; width: number; height: number }) {
  const a = spread(i, 0.618);
  const progress = useLoop((28 + a * 18) * 1000, spread(i, 0.732));
  return (
    <Animated.View
      style={[
        styles.piece,
        {
          top: spread(i, 0.414) * height * 0.85,
          opacity: 0.55 + a * 0.4,
          transform: [
            { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-16, width + 16] }) },
            { translateY: progress.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, -14, 2, 16, 0] }) },
          ],
        },
      ]}
    >
      {/* The fluff, then the stem and the seed under it. */}
      {[-64, -38, -13, 13, 38, 64].map((angle) => (
        <View key={angle} style={[styles.thread, { transform: [{ rotate: `${angle}deg` }, { translateY: -4 }] }]} />
      ))}
      <View style={[styles.thread, { height: 8, transform: [{ translateY: 5 }] }]} />
      <View style={[styles.seed, { transform: [{ translateY: 12 }] }]} />
    </Animated.View>
  );
}

/** A light that comes and goes in one spot: a star, a firefly or a glint on the water. */
function Twinkle({ i, style, seconds }: { i: number; style: ViewStyle; seconds: number }) {
  const glow = useLoop(seconds * 1000 * (0.7 + spread(i, 0.618) * 0.7), spread(i, 0.732), true);
  return <Animated.View style={[styles.piece, style, { opacity: glow }]} />;
}

/** What falls, floats or twinkles over the whole picture. */
function MotionLayer({ scene, motion, width, height }: { scene: EventScene; motion: SceneMotion; width: number; height: number }) {
  const many = (count: number, draw: (i: number) => ReactNode) => Array.from({ length: count }, (_, i) => draw(i));
  if (motion === "snow" || motion === "petals" || motion === "leaves") {
    return many(FALL[motion].count, (i) => <FallingPiece key={i} kind={motion} i={i} width={width} height={height} />);
  }
  if (motion === "seeds") return many(8, (i) => <Seed key={i} i={i} width={width} height={height} />);
  if (motion === "stars") {
    return many(26, (i) => {
      const size = 1.5 + spread(i, 0.618) * 2.5;
      const spot = { left: spread(i, 0.414) * width, top: spread(i, 0.732) * height * 0.5 };
      return <Twinkle key={i} i={i} seconds={2.4} style={{ ...spot, width: size, height: size, borderRadius: size, backgroundColor: "#FFFFFF" }} />;
    });
  }
  if (motion === "fireflies") {
    return many(11, (i) => (
      <Twinkle
        key={i}
        i={i}
        seconds={2.8}
        style={{
          left: spread(i, 0.618) * width,
          top: height * (0.45 + spread(i, 0.414) * 0.5),
          width: 5,
          height: 5,
          borderRadius: 3,
          backgroundColor: "#FFFBD0",
          boxShadow: "0 0 10px 4px rgba(247, 233, 122, 0.7)",
        }}
      />
    ));
  }
  const [x, y] = scene.glint?.[width >= height ? "wide" : "tall"] ?? [0.5, 0.6];
  return many(22, (i) => {
    // Further down the water is nearer, so glints are bigger and wider apart.
    const near = spread(i, 0.618) ** 2;
    return (
      <Twinkle
        key={i}
        i={i}
        seconds={1.3}
        style={{
          left: width * (x + (spread(i, 0.414) - 0.5) * (0.2 + near * 0.5)),
          top: height * (y + near * 0.2),
          width: 5 + near * 11,
          height: 1.5 + near * 1.5,
          borderRadius: 2,
          backgroundColor: "#FFFDF0",
        }}
      />
    );
  });
}

/** One of the picture's lights, flickering at its own pace. */
function Light({ light: [x, y, reach], i, width, height }: { light: number[]; i: number; width: number; height: number }) {
  const glow = useLoop((1.6 + spread(i, 0.618) * 2.8) * 1000, spread(i, 0.414), true);
  const size = Math.max(6, (reach / 100) * height * 0.5);
  return (
    <Animated.View
      style={[
        styles.piece,
        {
          left: (x / 100) * width - size / 2,
          top: (y / 100) * height - size / 2,
          width: size,
          height: size,
          borderRadius: size,
          backgroundColor: "rgba(255, 214, 130, 0.32)",
          boxShadow: `0 0 ${size}px ${size * 0.5}px rgba(255, 196, 100, 0.32)`,
          opacity: glow,
        },
      ]}
    />
  );
}

type Float = ReturnType<typeof sceneParts>["floats"][number];

function FloatingPicture({ float, i, width, height, still }: { float: Float; i: number; width: number; height: number; still: boolean }) {
  const rise = useLoop((11 + i * 2.3) * 1000, spread(i, 0.618), true);
  const h = (float.h / 100) * height;
  return (
    <Animated.View
      style={[
        styles.piece,
        { left: (float.x / 100) * width, top: (float.y / 100) * height, width: (float.w / 100) * width, height: h },
        !still && {
          transform: [
            { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [h * 0.04, -h * (0.05 + (i % 3) * 0.03)] }) },
            { translateX: rise.interpolate({ inputRange: [0, 1], outputRange: [0, i % 2 ? 6 : -6] }) },
          ],
        },
      ]}
    >
      <Image source={{ uri: `${SITE_URL}${sceneFloatPicture(float.file)}` }} style={StyleSheet.absoluteFill} contentFit="fill" accessible={false} />
    </Animated.View>
  );
}

/** How far the sky above a phone's picture comes down over it, in points. */
const SKY_FADE = 48;

/**
 * One of a scene's pictures with its lights and balloons, as wide as it needs
 * to be to cover a box from the bottom up: the ground is the part worth
 * keeping. Lights and balloons are placed in percentages of the picture, so
 * they stay on their spots at any size.
 */
function ScenePicture({
  scene,
  shape,
  width,
  height,
  cut = 1,
  phone,
  still,
  glints = false,
}: {
  scene: EventScene;
  shape: SceneShape;
  /** The box's size. */
  width: number;
  height: number;
  /** How far down the picture the box's bottom edge is, 0 to 1. */
  cut?: number;
  /** Draws it at this height instead of covering the box, with its right side showing and its sky going on above it. */
  phone?: EventScene["phone"];
  still: boolean;
  /** Draws the glints on the water here, in the picture's own measurements. */
  glints?: boolean;
}) {
  const ratio = SCENE_RATIOS[shape];
  const parts = useMemo(() => sceneParts(scene.id, shape), [scene.id, shape]);
  // Wide enough to fill the box with the part above the cut.
  const pictureWidth = Math.max(width, phone ? phone.height * ratio : (height * ratio) / cut);
  const pictureHeight = pictureWidth / ratio;
  return (
    <View
      style={{
        position: "absolute",
        bottom: -(1 - cut) * pictureHeight,
        left: phone ? width - pictureWidth : (width - pictureWidth) / 2,
        width: pictureWidth,
        height: pictureHeight,
      }}
    >
      <Image
        source={{ uri: `${SITE_URL}${scenePicture(scene.id, shape)}` }}
        style={StyleSheet.absoluteFill}
        contentFit="fill"
        transition={250}
        accessible={false}
        accessibilityIgnoresInvertColors
      />
      {/* The sky above the picture. It comes down over the picture's top edge and fades, so there's no line. */}
      {phone ? (
        <View
          style={[
            styles.sky,
            {
              top: -height,
              height: height + SKY_FADE,
              experimental_backgroundImage: `linear-gradient(to top, ${phone.sky}00 0%, ${phone.sky} ${((100 * SKY_FADE) / (height + SKY_FADE)).toFixed(1)}%)`,
            },
          ]}
        />
      ) : null}
      {/* Half the lights, since each is its own view here. */}
      {still ? null : parts.lights.filter((_, i) => i % 2 === 0).map((light, i) => <Light key={i} light={light} i={i} width={pictureWidth} height={pictureHeight} />)}
      {parts.floats.map((float, i) => (
        <FloatingPicture key={float.file} float={float} i={i} width={pictureWidth} height={pictureHeight} still={still} />
      ))}
      {glints && !still ? <MotionLayer key={`${scene.id}-${shape}`} scene={scene} motion="glints" width={pictureWidth} height={pictureHeight} /> : null}
    </View>
  );
}

/** A view's size once it's laid out, and what to pass it as onLayout. */
function useBox() {
  const [box, setBox] = useState({ width: 0, height: 0 });
  const onLayout = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout;
    if (next.width !== box.width || next.height !== box.height) setBox({ width: next.width, height: next.height });
  };
  return [box, onLayout] as const;
}

/** In dark mode a picture is dimmed to 58% brightness, as on the website. */
const DIM = "rgba(0, 0, 0, 0.42)";

/** A color as it looks under DIM. */
const dimmed = (hex: string) => mix(hex, "#000000", 0.42);

/**
 * Fills its parent with the scene. A box taller than it's wide gets the tall
 * picture. Like the website, it covers the box from the bottom up, since the
 * ground is the part worth keeping. `maxHeight` is for the designer's
 * preview, which is as tall as the whole invitation. `moves` false is the
 * host's choice of a still picture (design.sceneMotion), drawn as for someone
 * whose phone asks for less motion.
 */
export function SceneBackground({ scene, maxHeight, moves = true }: { scene: EventScene; maxHeight?: number; moves?: boolean }) {
  const theme = useTheme();
  const lessMotion = useLessMotion();
  const still = lessMotion || !moves;
  const [box, onLayout] = useBox();
  const width = box.width;
  const height = maxHeight ? Math.min(maxHeight, box.height) : box.height;
  const shape: SceneShape = width >= height ? "wide" : "tall";
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      onLayout={onLayout}
      style={[StyleSheet.absoluteFill, { backgroundColor: theme.dark ? "#110B0A" : scene.wash, overflow: "hidden" }]}
    >
      {width > 0 && height > 0 ? (
        <View style={{ width, height, overflow: "hidden" }}>
          <ScenePicture scene={scene} shape={shape} width={width} height={height} still={still} />
          {theme.dark ? <View style={[StyleSheet.absoluteFill, { backgroundColor: DIM }]} /> : null}
          {scene.motion && !still ? <MotionLayer key={`${scene.id}-${shape}`} scene={scene} motion={scene.motion} width={width} height={height} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** The page under a scene that stands at the top of it (SceneStage): the picture's ground, dimmed in dark mode as the picture is. */
export function sceneGround(scene: EventScene, dark: boolean): string {
  return dark ? dimmed(scene.ground) : scene.ground;
}

/** The narrowest SceneStage that can take the wide picture, as on the website. */
const WIDE_STAGE = 520;

/**
 * A scene at the top of a list (DesignedListHero in ../designed-list.tsx),
 * standing on what comes under it. An invitation's scene fills the screen,
 * with its animals, cakes and houses near the bottom. A list's gifts would
 * cover those, so here the bottom of the picture is the bottom of this box,
 * and the sky is cut off instead. It scrolls away with the page.
 *
 * It fills its parent, and goes `below` points past its bottom edge. The box
 * picks the picture: the tall one when it's taller than it's wide, and always
 * on a phone, where the sides of the wide one, with half its animals, don't
 * fit. A scene whose main thing is high in the sky is drawn from the wide one
 * there (`phone`), since the title would cover it in the tall one. The
 * website's is SceneStage in src/components/invitation-scene.tsx.
 */
export function SceneStage({ scene, below }: { scene: EventScene; below: number }) {
  const theme = useTheme();
  const still = useLessMotion();
  const [{ width, height }, onLayout] = useBox();
  const phone = width < WIDE_STAGE ? scene.phone : undefined;
  const shape: SceneShape = phone || (width >= WIDE_STAGE && width >= height) ? "wide" : "tall";
  // Where the shade behind white words starts to go and is gone, in percent. With
  // `phone` it's gone by the stork, which is the same distance from the bottom under any title.
  const shadeEnds = phone ? [100 - 24000 / height, 100 - 15000 / height] : [45, 78];
  // Glints have a place on the water, so they go on the picture, not on the part of it that shows.
  const glints = scene.motion === "glints";
  const ground = sceneGround(scene, theme.dark);
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      onLayout={onLayout}
      style={[StyleSheet.absoluteFill, { bottom: -below, backgroundColor: theme.dark ? "#110B0A" : scene.wash, overflow: "hidden" }]}
    >
      {width > 0 && height > 0 ? (
        <>
          <ScenePicture scene={scene} shape={shape} width={width} height={height} cut={phone?.stands ?? scene.stands?.[shape]} phone={phone} still={still} glints={glints} />
          {theme.dark ? <View style={[StyleSheet.absoluteFill, { backgroundColor: DIM }]} /> : null}
          {scene.motion && !glints && !still ? (
            <MotionLayer key={`${scene.id}-${shape}`} scene={scene} motion={scene.motion} width={width} height={height} />
          ) : null}
          {/* The sky is cut off, so white words would sit on snow or a bright sun: more of the sky's color behind them, gone before the ground. */}
          {scene.ink === "light" && !theme.dark ? (
            <View
              style={[
                StyleSheet.absoluteFill,
                { experimental_backgroundImage: `linear-gradient(to bottom, ${scene.wash}b8 0%, ${scene.wash}8c ${shadeEnds[0]}%, ${scene.wash}00 ${shadeEnds[1]}%)` },
              ]}
            />
          ) : null}
          {/* Into the page's own color, so the picture doesn't end in a line. */}
          <View style={[styles.fade, { experimental_backgroundImage: `linear-gradient(to top, ${ground}, ${ground}00)` }]} />
        </>
      ) : null}
    </View>
  );
}

/**
 * Behind the scroll view of a list with a SceneStage, for when someone pulls
 * the page past its ends: the sky's color above the picture, and the ground's
 * below the page.
 */
export function SceneEnds({ scene }: { scene: EventScene }) {
  const { dark } = useTheme();
  const phone = useWindowDimensions().width < WIDE_STAGE ? scene.phone : undefined;
  // On a phone with its own picture, the color along that picture's top, under the shade behind white words.
  const sky = !phone ? scene.wash : scene.ink === "light" && !dark ? mix(phone.sky, scene.wash, 0.72) : phone.sky;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: sceneGround(scene, dark) }]}>
      <View style={{ height: "50%", backgroundColor: dark ? dimmed(sky) : sky }} />
    </View>
  );
}

/**
 * The picture behind a whole page: an invitation's (PictureBehind in
 * ./invitation-body.tsx) or a designed list's. The photo has a dark wash, so
 * white words on it read. The screen puts it behind its scroll view, so it
 * stays put. The website's is PageBackdrop (src/components/page-backdrop.tsx).
 */
export function PagePicture({
  scene,
  photo,
  maxHeight,
  sceneMoves,
}: {
  scene: EventScene | null;
  photo: string | null;
  maxHeight?: number;
  /** False keeps the scene still. */
  sceneMoves?: boolean;
}) {
  const theme = useTheme();
  if (scene) return <SceneBackground key={scene.id} scene={scene} maxHeight={maxHeight} moves={sceneMoves} />;
  if (!photo) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "#111827" }]}>
      <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.dark ? "rgba(0, 0, 0, 0.55)" : "rgba(0, 0, 0, 0.35)" }]} />
    </View>
  );
}

/** Words straight on a photo, with a shadow so they read on a bright one. */
export const ON_PHOTO = {
  color: "#FFFFFF",
  textShadowColor: "rgba(0, 0, 0, 0.5)",
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 8,
} as const;

/** The color and shadow for words straight on a scene: its ink, or white in dark mode, with a soft shade behind. */
export function sceneInk(scene: EventScene, dark: boolean) {
  return {
    color: dark || scene.ink === "light" ? "#FFFFFF" : "#231B18",
    textShadowColor: dark ? "rgba(5, 7, 15, 0.8)" : scene.wash,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 14,
  } as const;
}

/** Room for sceneInk's shadow around the words, without moving them. iOS cuts a text's shadow off at the edge of its box, which shows as a faint gray one. */
export const SHADOW_ROOM = { padding: 18, margin: -18 } as const;

/**
 * A soft shade of the picture's own color behind words straight on a scene,
 * so they read over a pale sky or a cloud. The website's SCENE_WASH
 * (src/lib/invitation-style.ts). It goes first inside the box around the words.
 */
export function SceneWash({ scene }: { scene: EventScene }) {
  const theme = useTheme();
  // Half as strong in dark mode, where the picture is dimmed already. It stays
  // about even behind the words and then fades, so it doesn't look like a spot.
  const color = theme.dark ? "#05070f" : scene.wash;
  const shade = (opacity: number) => `${color}${Math.round((theme.dark ? opacity / 2 : opacity) * 255).toString(16).padStart(2, "0")}`;
  const stops = `${shade(0.5)} 0%, ${shade(0.44)} 40%, ${shade(0.2)} 72%, ${shade(0)} 100%`;
  return <View pointerEvents="none" style={[styles.wash, { experimental_backgroundImage: `radial-gradient(closest-side, ${stops})` }]} />;
}

const styles = StyleSheet.create({
  piece: { position: "absolute" },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 64 },
  sky: { position: "absolute", left: 0, right: 0 },
  wash: { position: "absolute", top: -56, bottom: -56, left: -40, right: -40 },
  thread: { position: "absolute", width: 0.8, height: 8, borderRadius: 1, backgroundColor: "#FFFFFF" },
  seed: { position: "absolute", left: -0.7, width: 2.2, height: 3.4, borderRadius: 1.5, backgroundColor: "#FFFFFF" },
});
