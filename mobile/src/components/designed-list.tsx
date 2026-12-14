// A registry's or wishlist's page in the design its managers picked
// (@shared/list-design), as guests see it: the picture or color behind it all
// (useListBackdrop, useListGround, ListPictureBehind), its top (DesignedListHero) and its
// gifts (DesignedListGifts), in the accent (ListAccentColors). The managers' screen
// has its own top and draws only the band (useDesignedBand). A list with no
// design is drawn from its header instead (public-list/hero.tsx). The
// website's is src/components/designed-list.tsx.

import { Image } from "expo-image";
import { useState, type ReactNode } from "react";
import { StyleSheet, View, type TextStyle, type ViewStyle } from "react-native";

import { themeColors } from "@shared/event-colors";
import { eventBackdrop, eventPattern, invitationScene, photoPlacement } from "@shared/event-design";
import { scenePicture } from "@shared/event-scenes";
import { giftsOnSheet, giftsOpacity, headerColorOf, listAccent, listCoverIcon, listHasPictureBehind, listTopScene, type ListDesign } from "@shared/list-design";

import { BandPattern } from "@/components/band-pattern";
import { Icon } from "@/components/icon";
import { BandCard, backdropFor, type PatternPaint } from "@/components/invitation/band-card";
import { eventIconName } from "@/components/invitation/event-icon";
import { ON_PHOTO, PagePicture, SceneEnds, sceneGround, sceneInk, SceneStage, SceneWash, SHADOW_ROOM } from "@/components/invitation/scene";
import { surfaceLook } from "@/components/invitation/section-surface";
import { CoverPhoto } from "@/components/list-band";
import { Text } from "@/components/ui";
import { plural } from "@/lib/format";
import { column, WIDE_PAGE_WIDTH } from "@/lib/layout";
import { SITE_URL } from "@/lib/supabase";
import { accentThemes, spacing, ThemeColorsProvider, useTheme } from "@/lib/theme";
import { titleFontStyle } from "@/lib/title-fonts";

/** How far the summary card comes up over a band across the whole page, or over the bottom of a scene at its top. */
const CARD_OVERLAP = 48;

/** Around everything on a designed list: its buttons, links and progress bar take the accent, or the design's own with none picked. */
export function ListAccentColors({ look, children }: { look: ListDesign | null; children: ReactNode }) {
  return <ThemeColorsProvider value={accentThemes(look ? listAccent(look) : null)}>{children}</ThemeColorsProvider>;
}

/** The color behind the page, or null for the app's own. Transparent on a picture, so ListPictureBehind shows through. */
export function useListBackdrop(look: ListDesign | null, photoUrl: string | null | undefined): string | null {
  const { dark } = useTheme();
  if (!look) return null;
  if (listHasPictureBehind(look.design, photoUrl)) return "transparent";
  return backdropFor(eventBackdrop({ ...look.design, accent: listAccent(look) ?? "" }, look.color, "other", photoUrl), dark);
}

/**
 * The color the page goes on in under a scene that stands at the top of it
 * (listTopScene), or undefined. It goes on the scroll view's content, which
 * then fills the screen even on a short list.
 */
export function useListGround(look: ListDesign | null, photoUrl: string | null | undefined): ViewStyle | undefined {
  const { dark } = useTheme();
  const scene = look && listTopScene(look.design, photoUrl);
  return scene ? { flexGrow: 1, backgroundColor: sceneGround(scene, dark) } : undefined;
}

/**
 * The scene or the photo behind the whole page. Goes behind the scroll view,
 * so it stays put. A scene with no card is at the top of the page instead
 * (DesignedListHero), and only its colors are here, past the page's ends.
 */
export function ListPictureBehind({ look, photoUrl }: { look: ListDesign | null; photoUrl: string | null | undefined }) {
  if (!look) return null;
  const topScene = listTopScene(look.design, photoUrl);
  if (topScene) return <SceneEnds scene={topScene} />;
  return (
    <PagePicture
      scene={invitationScene(look.design, photoUrl)}
      photo={photoPlacement(look.design, photoUrl) === "behind" ? photoUrl! : null}
    />
  );
}

/** How to draw the words on a cover, a photo, a scene or the page. */
export interface ListWords {
  label: TextStyle;
  title: TextStyle;
  secondary: TextStyle;
}

const same = (style: TextStyle): ListWords => ({ label: style, title: style, secondary: style });

/** The cover's color and pattern: a header's own look for a header's color, or an invitation's. */
export function useCoverPaint(color: string): { fill: string; ink: string; pattern: PatternPaint } {
  const { dark } = useTheme();
  const header = headerColorOf(color);
  if (header) {
    const tones = dark ? header.dark : header.light;
    return { fill: tones.bg, ink: tones.ink, pattern: { color: tones.pattern, opacity: 1 } };
  }
  const colors = themeColors(color);
  return {
    fill: dark ? colors.darkFill : colors.fill,
    ink: dark ? colors.darkInk : colors.ink,
    pattern: { color: "#FFFFFF", opacity: dark ? 0.1 : 0.7 },
  };
}

/**
 * A band across the screen in a list's design: the scene or the photo if
 * there is one, or the cover's color and pattern. `fill` goes first inside a
 * view that clips. `bar` is the colors for the screen's header above it, or
 * null over a picture, where the header keeps the app's own.
 */
export function useDesignedBand(look: ListDesign, photoUrl: string | null | undefined): {
  bar: { bg: string; ink: string } | null;
  fill: ReactNode;
  words: ListWords;
} {
  const theme = useTheme();
  const paint = useCoverPaint(look.color);
  const placement = photoPlacement(look.design, photoUrl);
  if (placement === "top" || placement === "behind") {
    return { bar: null, fill: <CoverPhoto uri={photoUrl!} />, words: same({ ...ON_PHOTO, ...SHADOW_ROOM }) };
  }
  const scene = invitationScene(look.design, photoUrl);
  if (scene && look.design.cover === "none") {
    return {
      bar: null,
      fill: (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: scene.wash }]}>
          {/* The top of each picture is its calm part, made for words. */}
          <Image
            source={{ uri: `${SITE_URL}${scenePicture(scene.id, "wide")}` }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            contentPosition="top"
            transition={150}
            accessible={false}
            accessibilityIgnoresInvertColors
          />
          {theme.dark ? <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0, 0, 0, 0.42)" }]} /> : null}
        </View>
      ),
      words: same({ ...sceneInk(scene, theme.dark), ...SHADOW_ROOM }),
    };
  }
  return {
    bar: { bg: paint.fill, ink: paint.ink },
    fill: (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: paint.fill }]}>
        <View style={[StyleSheet.absoluteFill, { opacity: paint.pattern.opacity }]}>
          <BandPattern patternId={eventPattern(look.pattern).id} color={paint.pattern.color} />
        </View>
      </View>
    ),
    words: { label: { color: paint.ink }, title: { color: theme.text }, secondary: { color: theme.textSecondary } },
  };
}

/** "March 3, 2027", as the website writes the date. */
export function longDate(ymd: string) {
  return new Date(`${ymd}T00:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

/**
 * The top of a designed list: its name, its date and who shared it on the
 * cover, or straight on the scene, the photo or the background, then the
 * summary card every list has. It spans the screen, so a band reaches both
 * edges.
 */
export function DesignedListHero({
  look,
  icon,
  kind,
  title,
  eventDate,
  photoUrl,
  totalItems,
  owner,
  summary,
}: {
  look: ListDesign;
  /** The list's own icon (listIcon), for a card whose managers picked none. */
  icon: string;
  /** "Wishlist", "Baby registry" or "Wedding registry". */
  kind: string;
  title: string;
  /** YYYY-MM-DD. Only for a baby registry. */
  eventDate: string | null;
  photoUrl: string | null;
  totalItems: number;
  /** "Shared by Sam", drawn like the other words, or null. */
  owner: ((words: ListWords) => ReactNode) | null;
  /** The card under the cover. */
  summary: ReactNode;
}) {
  const theme = useTheme();
  const { design } = look;
  const placement = photoPlacement(design, photoUrl);
  const topScene = listTopScene(design, photoUrl);
  const [width, setWidth] = useState(0);
  const paint = useCoverPaint(look.color);
  const band = useDesignedBand(look, photoUrl);
  const onPhoto = same({ ...ON_PHOTO, ...SHADOW_ROOM });

  const lines = (words: ListWords, big: boolean) => (
    <>
      <Text variant="caption" style={[styles.eyebrow, words.label]}>
        {`${kind} · ${plural(totalItems, "item")}`.toUpperCase()}
      </Text>
      <Text
        variant="display"
        accessibilityRole="header"
        style={[{ textAlign: "center" }, big && { fontSize: 40, lineHeight: 47 }, words.title, titleFontStyle(look.font)]}
      >
        {title}
      </Text>
      {eventDate ? (
        <View style={styles.date}>
          <Icon name="calendar" size={15} color={String(words.secondary.color)} />
          <Text variant="callout" style={words.secondary}>
            {longDate(eventDate)}
          </Text>
        </View>
      ) : null}
      {owner?.(words)}
    </>
  );
  const photoCircle =
    placement === "frame" ? (
      <Image
        source={{ uri: photoUrl! }}
        style={[styles.photo, { borderColor: theme.surface, backgroundColor: theme.surfaceAlt }]}
        contentFit="cover"
        transition={150}
        accessibilityIgnoresInvertColors
      />
    ) : null;
  const card = <View style={column(WIDE_PAGE_WIDTH)}>{summary}</View>;

  // The photo fills the page, and the words sit on it.
  if (placement === "behind") {
    return (
      <>
        <View style={[column(WIDE_PAGE_WIDTH), styles.open]}>{lines(onPhoto, true)}</View>
        {card}
      </>
    );
  }
  // No card, on a scene: the picture stands on the summary card and the gifts.
  if (topScene) {
    return (
      <>
        {/* On a wide screen it's at least 30% as tall as it's wide, so enough of the picture shows. */}
        <View style={[styles.scene, { minHeight: width * 0.3 }]} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
          <SceneStage scene={topScene} below={CARD_OVERLAP} />
          <View style={column(WIDE_PAGE_WIDTH)}>
            <View style={styles.words}>
              <SceneWash scene={topScene} />
              {photoCircle}
              {lines(same({ ...sceneInk(topScene, theme.dark), ...SHADOW_ROOM }), true)}
            </View>
          </View>
        </View>
        {card}
      </>
    );
  }
  // No card: the words sit on the background.
  if (design.cover === "none" && placement !== "top") {
    const words: ListWords = { label: { color: theme.textTertiary }, title: { color: theme.text }, secondary: { color: theme.textSecondary } };
    return (
      <>
        <View style={[column(WIDE_PAGE_WIDTH), styles.open]}>
          <View style={styles.words}>
            {photoCircle}
            {lines(words, true)}
          </View>
        </View>
        {card}
      </>
    );
  }

  const iconId = placement === null ? listCoverIcon(design, icon) : null;
  const onCover = (
    <>
      {photoCircle}
      {iconId ? (
        <View style={[styles.icon, { backgroundColor: theme.surface }]}>
          <Icon name={eventIconName(iconId)} size={28} color={paint.ink} />
        </View>
      ) : null}
      {lines(placement === "top" ? onPhoto : { label: { color: paint.ink }, title: { color: theme.text }, secondary: { color: theme.textSecondary } }, false)}
    </>
  );

  // Across the whole screen, with the card over its edge.
  if (design.shape === "band") {
    return (
      <>
        <View style={[styles.band, placement === "top" && styles.photoBand]}>
          {band.fill}
          <View style={[column(WIDE_PAGE_WIDTH), styles.words]}>{onCover}</View>
        </View>
        <View style={{ marginTop: -CARD_OVERLAP }}>{card}</View>
      </>
    );
  }
  return (
    <>
      <View style={[column(WIDE_PAGE_WIDTH), { paddingVertical: spacing.lg }]}>
        <BandCard
          fill={placement === "top" ? "#231B18" : paint.fill}
          ink={placement === "top" ? "#FFFFFF" : paint.ink}
          patternId={eventPattern(look.pattern).id}
          pattern={paint.pattern}
          background={placement === "top" ? <CoverPhoto uri={photoUrl!} /> : undefined}
          shape={design.shape}
          frame={design.frame}
          // Across a wide screen an arch comes out nearly flat, so it stays a card in the middle.
          style={[styles.card, placement === "top" && { paddingVertical: 72 }, design.shape === "arch" && styles.arch]}
        >
          {onCover}
        </BandCard>
      </View>
      {card}
    </>
  );
}

/** Around a designed list's gifts and the notices above them: one sheet on a picture, or straight on the background. */
export function DesignedListGifts({
  look: { design },
  photoUrl,
  children,
}: {
  look: ListDesign;
  photoUrl: string | null | undefined;
  children: ReactNode;
}) {
  const theme = useTheme();
  const sheet = giftsOnSheet(design, photoUrl) ? surfaceLook(theme, giftsOpacity(design, photoUrl), design.sectionBorder) : null;
  return (
    <View style={[column(WIDE_PAGE_WIDTH), { paddingTop: sheet ? spacing.lg : spacing.xl }]}>
      <View
        style={[
          { gap: spacing.xl },
          sheet && {
            padding: spacing.md,
            paddingVertical: spacing.lg,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: sheet.line,
            backgroundColor: sheet.fill,
            boxShadow: sheet.shadow,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrow: { fontWeight: "600", letterSpacing: 0.9, fontSize: 11, textAlign: "center" },
  date: { flexDirection: "row", alignItems: "center", gap: 6 },
  photo: { width: 96, height: 96, borderRadius: 48, borderWidth: 4 },
  icon: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  words: { alignItems: "center", gap: spacing.md },
  // The space under the words keeps the scene's animals and houses clear of them and of the card.
  scene: { paddingTop: 40, paddingBottom: 160 },
  open: { alignItems: "center", gap: spacing.md, paddingVertical: 48 },
  band: { overflow: "hidden", paddingTop: spacing.xl, paddingBottom: CARD_OVERLAP + spacing.xl },
  photoBand: { paddingTop: 80, paddingBottom: CARD_OVERLAP + 56 },
  card: { alignItems: "center", gap: spacing.md, paddingVertical: 40, paddingHorizontal: spacing.xl },
  arch: { width: "100%", maxWidth: 576, alignSelf: "center" },
});
