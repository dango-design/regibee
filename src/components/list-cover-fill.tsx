import type { CSSProperties, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { eventPatternStyle } from "@/lib/event-band-style";
import { themeColors } from "@/lib/event-colors";
import { eventIconComponent } from "@/lib/event-icons";
import { scenePicture, sceneOnCard, type EventScene } from "@/lib/event-scenes";
import { HOST_FILL, HOST_INK, hostColorVars } from "@/lib/host-colors";
import { headerColorOf } from "@/lib/list-design";
import { HEADER_BAND, HEADER_INK, listHeaderVars } from "@/lib/list-header-style";
import { HEADER_PATTERNS, listHeader } from "@/lib/list-headers";
import { drawnCover, type ListLook } from "@/lib/list-look";
import { cx } from "@/lib/utils/cx";

// What fills a list's card, strip or swatch: its photo, the scene from its
// design, or its color and pattern. The phone app's is
// mobile/src/components/list-cover-fill.tsx.

/** A cover in a design's color and pattern: a header's own look for a header's color, or an invitation's. */
export function coverPaint({ color, pattern }: { color: string; pattern: string }, scale = 1) {
  const header = headerColorOf(color);
  if (header) {
    return {
      className: HEADER_BAND,
      style: listHeaderVars({ color: header, pattern: HEADER_PATTERNS.find((p) => p.id === pattern) ?? HEADER_PATTERNS[0] }, scale),
      ink: HEADER_INK,
      pattern: null,
    };
  }
  const tile = eventPatternStyle(pattern, scale);
  return {
    className: HOST_FILL,
    style: hostColorVars(themeColors(color)),
    ink: HOST_INK,
    pattern: tile && <div aria-hidden="true" className="absolute inset-0 opacity-70 dark:opacity-10" style={tile} />,
  };
}

/**
 * A scene filling a list's or an event's card, whose box needs `relative` and
 * `overflow-hidden`. `small` is for a small box. `words` is for an event's,
 * which has its name on it.
 */
export function SceneFill({
  scene,
  small = false,
  words = false,
  className,
}: {
  scene: EventScene;
  small?: boolean;
  words?: boolean;
  className?: string;
}) {
  const { left, top } = sceneOnCard(scene, words);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- already the right size and format
    <img
      src={scenePicture(scene.id, small ? "small" : "wide")}
      alt=""
      loading="lazy"
      style={{ objectPosition: `${left} ${top}` }}
      className={cx("absolute inset-0 size-full object-cover dark:brightness-[0.58] dark:saturate-90", className)}
    />
  );
}

export interface ListFill {
  /** On the box, which needs `relative` and `overflow-hidden`. */
  className: string | undefined;
  style: CSSProperties;
  /** First inside the box: the photo, the scene or the pattern. */
  layer: ReactNode;
  /** The class for an icon or small words in the list's color, inside the box. */
  ink: string;
  /** The icon to put on it, or null on a photo or a scene, and when its managers chose none. */
  Icon: LucideIcon | null;
}

/**
 * How to fill a box with a list's look. `scale` draws the pattern smaller, for
 * a small box. `small` is for a swatch, which needs only the scene's small picture.
 */
export function listFill(look: ListLook | null | undefined, { scale = 1, small = false } = {}): ListFill {
  const headerStyle = listHeaderVars(listHeader(look?.header), scale);
  if (look?.photoUrl) {
    return {
      className: undefined,
      style: headerStyle,
      // The list's title is always beside it, so it needs no alt text of its own.
      // eslint-disable-next-line @next/next/no-img-element -- uploaded pictures of any size, from Supabase Storage
      layer: <img src={look.photoUrl} alt="" className="absolute inset-0 size-full object-cover" />,
      ink: HEADER_INK,
      Icon: null,
    };
  }
  const cover = drawnCover(look);
  if (cover?.scene) {
    return {
      className: undefined,
      style: { ...headerStyle, backgroundColor: cover.scene.wash },
      layer: <SceneFill scene={cover.scene} small={small} />,
      ink: HEADER_INK,
      Icon: null,
    };
  }
  const Icon = cover?.noIcon ? null : eventIconComponent(look?.icon ?? "gift");
  if (!cover) return { className: HEADER_BAND, style: headerStyle, layer: null, ink: HEADER_INK, Icon };
  const paint = coverPaint(cover, scale);
  return { className: paint.className, style: paint.style, layer: paint.pattern, ink: paint.ink, Icon };
}
