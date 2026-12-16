// What moves on the invitation itself: the opening, which plays the first
// time someone opens it on this phone, the cover's small movements, and the
// burst after Going or Maybe. The choices are the website's (OPENINGS,
// COVER_MOTIONS and REPLY_EFFECTS in @shared/event-design).
//
// React Native can't mask a title or draw a line around a card, so the app
// plays the closest it can: the title's openings bring the words in one line
// at a time, and the card's let the card settle in. Drifting pattern and Card
// tilts stay still, and Foil title is gold with no shine moving over it.

import { Image } from "expo-image";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewInstance, type ViewStyle } from "react-native";

import { cardSnowPath } from "@shared/card-snow";
import { normalizeThemeColor, themeColors } from "@shared/event-colors";
import { FALLING_COLORS } from "@shared/event-scenes";
import type { replyBurst } from "@shared/event-design";

import { Icon } from "@/components/icon";
import { boxOf, usePreviewPane } from "@/components/invitation/preview-pane";
import { pieceStyle, useLessMotion, useMotionSetting } from "@/components/invitation/scene";
import { kvStorage } from "@/lib/kv-storage";
import { radius } from "@/lib/theme";

const SEEN_KEY = "opened-invitations";
/** How many invitations the phone remembers, newest first. */
const SEEN_LIMIT = 30;

/**
 * Whether to play the opening: true the first time this invitation is opened
 * on the phone, null while looking that up. With no slug, in the designer's
 * preview, it always plays.
 */
function useFirstOpen(slug: string | null): boolean | null {
  const [first, setFirst] = useState<boolean | null>(slug ? null : true);
  useEffect(() => {
    if (!slug) return;
    let gone = false;
    void (async () => {
      let seen: string[] = [];
      try {
        const saved: unknown = JSON.parse((await kvStorage.getItem(SEEN_KEY)) ?? "[]");
        if (Array.isArray(saved)) seen = saved.filter((item): item is string => typeof item === "string");
      } catch {
        // Nothing readable saved: it plays.
      }
      if (gone) return;
      setFirst(!seen.includes(slug));
      if (!seen.includes(slug)) await kvStorage.setItem(SEEN_KEY, JSON.stringify([slug, ...seen].slice(0, SEEN_LIMIT)));
    })();
    return () => {
      gone = true;
    };
  }, [slug]);
  return first;
}

const OpeningContext = createContext<{ opening: string; play: boolean | null }>({ opening: "none", play: false });

/** Around the invitation, with the opening to play (playedOpening). `slug` is null in the designer's preview. */
export function OpeningProvider({ opening, slug, children }: { opening: string; slug: string | null; children: ReactNode }) {
  const first = useFirstOpen(slug);
  // Null until both the phone and its storage answer. Saying no before then
  // would show the words at once, and the opening would have nothing left to play.
  const still = useMotionSetting();
  const value = useMemo(
    () => ({ opening, play: opening === "none" || still ? false : still === null ? null : first }),
    [opening, still, first],
  );
  return <OpeningContext.Provider value={value}>{children}</OpeningContext.Provider>;
}

/** Comes in with the opening: up a little as it fades in, after `delay` milliseconds. */
function ComeIn({ delay, duration = 750, rise = 16, style, children }: { delay: number; duration?: number; rise?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const { play } = useContext(OpeningContext);
  const [shown] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (play === null) return;
    if (!play) {
      shown.setValue(1);
      return;
    }
    const animation = Animated.timing(shown, { toValue: 1, duration, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [play, shown, delay, duration]);
  return (
    <Animated.View
      style={[style, { opacity: shown, transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] }) }] }]}
    >
      {children}
    </Animated.View>
  );
}

/** One line of the cover's words, `n` places down, for the openings that bring the words in. */
export function OpeningLine({ n, children }: { n: number; children: ReactNode }) {
  const { opening } = useContext(OpeningContext);
  if (opening !== "words" && opening !== "write") return <>{children}</>;
  return <ComeIn delay={200 + n * 220}>{children}</ComeIn>;
}

/** The whole cover, for every other opening. Scene first waits a second, so the picture shows alone. */
export function OpeningCover({ style, children }: { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const { opening } = useContext(OpeningContext);
  if (opening === "none" || opening === "words" || opening === "write") return <View style={style}>{children}</View>;
  return (
    <ComeIn style={style} delay={opening === "settle" ? 1000 : 150} duration={opening === "settle" ? 1300 : 900} rise={34}>
      {children}
    </ComeIn>
  );
}

/** The puff of confetti behind the cover, for that opening. */
export function OpeningPuff({ colors }: { colors: string[] }) {
  const { opening, play } = useContext(OpeningContext);
  const [done, setDone] = useState(false);
  if (opening !== "puff" || !play || done) return null;
  return <Burst kind="confetti" amount={1} colors={colors} onDone={() => setDone(true)} />;
}

/** The icon, moving when the host picked that: snowflakes and suns turn, the rest sway. */
export function MovingIcon({ moves, icon, children }: { moves: boolean; icon: string; children: ReactNode }) {
  const still = useLessMotion();
  const [turn] = useState(() => new Animated.Value(0));
  const spins = icon === "snowflake" || icon === "sun" || icon === "star";
  useEffect(() => {
    if (!moves || still) return;
    const to = (toValue: number, duration: number) =>
      Animated.timing(turn, { toValue, duration, easing: spins ? Easing.linear : Easing.inOut(Easing.ease), useNativeDriver: true });
    const loop = Animated.loop(spins ? to(1, 14000) : Animated.sequence([to(1, 900), to(-1, 1800), to(0, 900)]));
    loop.start();
    return () => {
      loop.stop();
      turn.setValue(0);
    };
  }, [moves, still, spins, turn]);
  if (!moves) return <>{children}</>;
  const rotate = spins
    ? turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] })
    : turn.interpolate({ inputRange: [-1, 1], outputRange: ["-8deg", "8deg"] });
  return <Animated.View style={{ transform: [{ rotate }] }}>{children}</Animated.View>;
}

/** A sparkle that comes and goes on the card. */
function Sparkle({ left, top, delay }: { left: number; top: number; delay: number }) {
  const [shine] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const to = (toValue: number) => Animated.timing(shine, { toValue, duration: 1100, easing: Easing.inOut(Easing.ease), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([Animated.delay(delay), to(1), to(0), Animated.delay(6300 - delay)]));
    loop.start();
    return () => loop.stop();
  }, [shine, delay]);
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", left: `${left}%`, top: `${top}%`, opacity: shine, transform: [{ scale: shine }] }}>
      <Icon name="sparkles" size={18} color="#FFFFFF" />
    </Animated.View>
  );
}

export function Twinkles() {
  const still = useLessMotion();
  if (still) return null;
  return (
    <>
      <Sparkle left={12} top={16} delay={0} />
      <Sparkle left={80} top={28} delay={1600} />
      <Sparkle left={20} top={76} delay={3200} />
      <Sparkle left={74} top={82} delay={4800} />
    </>
  );
}

/** How far the snow reaches above the card. */
const SNOW_ABOVE = 14;

/**
 * Snow settled along the top of the card, whatever its shape: the website's
 * outline (@shared/card-snow), as an SVG image. The corners match BandCard's.
 */
export function SnowOnCard({ shape }: { shape: string }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { width, height } = size;
  const arch = shape === "arch";
  const corner = arch ? Math.min(width / 2, height * 0.45) : shape === "square" ? 0 : radius.lg;
  const drawn = Math.round(arch ? corner + SNOW_ABOVE + 20 : SNOW_ABOVE + radius.lg + 24);
  const uri = useMemo(() => {
    if (!width) return null;
    const path = cardSnowPath({ width, cornerX: corner, cornerY: corner, arch }, SNOW_ABOVE);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${drawn}" viewBox="0 0 ${width} ${drawn}"><path d="${path}" fill="#ffffff"/></svg>`;
    return `data:image/svg+xml;base64,${btoa(svg)}`;
  }, [width, corner, arch, drawn]);
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(event) => {
        const next = event.nativeEvent.layout;
        if (next.width !== width || next.height !== height) setSize({ width: next.width, height: next.height });
      }}
    >
      {uri ? <Image source={{ uri }} style={{ position: "absolute", top: -SNOW_ABOVE, left: 0, width, height: drawn }} contentFit="fill" accessible={false} /> : null}
    </View>
  );
}

type BurstKind = NonNullable<ReturnType<typeof replyBurst>>;

const PIECES: Record<BurstKind, number> = { snow: 54, petals: 34, leaves: 26, confetti: 46 };
const STEPS = [0, 0.15, 0.3, 0.45, 0.6, 0.8, 1];

/** Random-looking numbers that are the same each time (a Park-Miller generator), so drawing a burst again moves nothing. */
function scatter(): (from: number, to: number) => number {
  let seed = 7919;
  return (from, to) => {
    seed = (seed * 16807) % 2147483647;
    return from + (seed / 2147483647) * (to - from);
  };
}

interface BurstProps {
  kind: BurstKind;
  amount: number;
  colors: string[];
  /** Where confetti bursts out from, in the box. The middle when left out. */
  from?: { x: number; y: number };
  onDone: () => void;
}

/**
 * One burst over the box it's in. Confetti bursts out from one spot; snow,
 * petals and leaves come down over all of it, as if the scene joined in. One
 * animated value moves every piece, each along its own path.
 */
function Burst({ kind, amount, colors, from, onDone }: BurstProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [time] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!size.height) return;
    const animation = Animated.timing(time, { toValue: 1, duration: kind === "confetti" ? 2400 : 4200, easing: Easing.linear, useNativeDriver: true });
    animation.start(({ finished }) => finished && onDone());
    return () => animation.stop();
    // Plays once, when the box is measured.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.height]);
  const pieces = useMemo(() => {
    const palette = kind === "confetti" ? colors : FALLING_COLORS[kind];
    const random = scatter();
    return Array.from({ length: Math.round(PIECES[kind] * amount) }, (_, i) => {
      const look = pieceStyle(kind, { snow: random(4, 10), petals: random(11, 18), leaves: random(14, 22), confetti: random(9, 15) }[kind], palette[i % palette.length]);
      const spin = `${Math.round(random(-540, 540))}deg`;
      if (kind === "confetti") {
        const angle = random(0, Math.PI * 2);
        const speed = random(90, 260);
        // Out fast, slowing down, and falling all the while.
        const out = (t: number) => 1 - (1 - t) ** 3;
        return {
          look,
          spin,
          left: from?.x ?? size.width / 2,
          top: from?.y ?? size.height / 2,
          x: STEPS.map((t) => Math.cos(angle) * speed * out(t)),
          y: STEPS.map((t) => Math.sin(angle) * speed * out(t) - 60 * out(t) + 420 * t * t),
        };
      }
      // They start spread out above the top and fall at their own speeds, so they never come down as one band.
      const start = random(20, size.height);
      const travel = size.height * random(1.25, 2);
      const drift = random(10, 60);
      return {
        look,
        spin,
        left: random(-0.1, 1) * size.width,
        top: -start,
        x: STEPS.map((t) => drift * t + Math.sin(t * 9 + i) * 9),
        y: STEPS.map((t) => travel * t),
      };
    });
  }, [kind, amount, colors, from, size]);
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[StyleSheet.absoluteFill, { overflow: kind === "confetti" ? "visible" : "hidden" }]}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (!size.height) setSize({ width, height });
      }}
    >
      {size.height
        ? pieces.map((piece, i) => (
            <Animated.View
              key={i}
              style={[
                { position: "absolute", left: piece.left, top: piece.top },
                piece.look,
                {
                  opacity: time.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
                  transform: [
                    { translateX: time.interpolate({ inputRange: STEPS, outputRange: piece.x }) },
                    { translateY: time.interpolate({ inputRange: STEPS, outputRange: piece.y }) },
                    { rotate: time.interpolate({ inputRange: [0, 1], outputRange: ["0deg", piece.spin] }) },
                  ],
                },
              ]}
            />
          ))
        : null}
    </View>
  );
}

type PlayReply = (reply: "yes" | "maybe", from?: ViewInstance | null) => void;

const ReplyEffectContext = createContext<PlayReply>(() => {});

/** Plays the host's reply effect. The RSVP form calls it once a Going or Maybe is saved, with its send button. */
export function useReplyEffect() {
  return useContext(ReplyEffectContext);
}

/**
 * Around the invitation's screen, so the burst covers what shows on it and
 * not the whole length of the page. `burst` is what falls (replyBurst), or
 * null for nothing. In the designer's preview it covers the part of the
 * invitation that shows in the pane, and confetti comes from the send button.
 */
export function ReplyEffectProvider({
  burst,
  colors,
  children,
}: {
  burst: ReturnType<typeof replyBurst>;
  colors: string[];
  children: ReactNode;
}) {
  const still = useLessMotion();
  const pane = usePreviewPane();
  const around = useRef<ViewInstance>(null);
  const [playing, setPlaying] = useState<{ id: number; amount: number } | null>(null);
  const play = useCallback<PlayReply>(
    (reply, from) => {
      if (!burst || still) return;
      // Maybe gets a smaller one.
      const amount = reply === "yes" ? 1 : 0.5;
      if (!pane) {
        setPlaying((was) => ({ id: (was?.id ?? 0) + 1, amount }));
        return;
      }
      void Promise.all([boxOf(around.current), boxOf(from ?? null), pane.measure()]).then(([invitation, button, shown]) => {
        if (!invitation || !shown) return;
        const spot = button && { x: button.x + button.width / 2 - invitation.x, y: button.y + button.height / 2 - shown.y };
        pane.cover(
          <View
            key={Date.now()}
            pointerEvents="none"
            style={{ position: "absolute", top: 0, bottom: 0, left: invitation.x - shown.x, width: invitation.width, overflow: "hidden" }}
          >
            <Burst kind={burst} amount={amount} colors={colors} from={spot ?? undefined} onDone={() => pane.cover(null)} />
          </View>,
        );
      });
    },
    [burst, still, pane, colors],
  );
  // Nothing stays over the pane once the preview closes.
  useEffect(() => () => pane?.cover(null), [pane]);
  return (
    <ReplyEffectContext.Provider value={play}>
      {children}
      {pane ? <View ref={around} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill} /> : null}
      {playing && burst ? <Burst key={playing.id} kind={burst} amount={playing.amount} colors={colors} onDone={() => setPlaying(null)} /> : null}
    </ReplyEffectContext.Provider>
  );
}

/** The colors of the confetti, as on the website: the host's, or mint and teal with none, then gold and white. The same in dark mode. */
export function confettiColors(hostColor: string | null | undefined): string[] {
  const color = normalizeThemeColor(hostColor);
  const { fill, ink } = color ? themeColors(color) : { fill: "#a0e4d4", ink: "#004659" };
  return [fill, ink, "#f1cd78", "#ffffff"];
}
