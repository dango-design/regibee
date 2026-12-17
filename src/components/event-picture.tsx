import { titleFontStyle } from "@/app/invitation-fonts";
import { SceneFill } from "@/components/list-cover-fill";
import { eventPatternStyle } from "@/lib/event-band-style";
import { normalizeThemeColor, themeColors } from "@/lib/event-colors";
import { defaultEventIcon, eventPattern, type EventCardLook } from "@/lib/event-design";
import { eventIconComponent } from "@/lib/event-icons";
import { PICTURE_LINE_HEIGHT, pictureWordsCss } from "@/lib/event-picture-words";
import { eventScene } from "@/lib/event-scenes";
import { eventTheme, type EventType } from "@/lib/events";
import { HOST_FILL, HOST_INK, hostColorVars } from "@/lib/host-colors";
import { BACKDROP_FILL, SCENE_INK, backdropVars, sceneInkVars } from "@/lib/invitation-style";
import { cx } from "@/lib/utils/cx";

const ZOOM = "transition duration-300 ease-out motion-safe:group-hover/card:scale-105";

export interface EventPictureProps extends EventCardLook {
  /** The event's name, drawn on the picture as on the invitation. */
  title: string;
  eventType: EventType;
  /** The invitation's uploaded picture. */
  imageUrl?: string | null;
  /** For a small box, like a row's on Home: no icon, a small pattern, and the scene's small picture. */
  small?: boolean;
}

/**
 * An event's picture outside its invitation, filling its box, which needs
 * `relative` and `overflow-hidden`: the cards on the Events tab, and the
 * events on Home. It's the top of the invitation drawn small: the scene, the
 * background when there's no card, or the cover's color and pattern, with the
 * event's name on it in the host's font. A photo on top of the invitation
 * shows on its own, since it's often an invitation with its own words. It
 * zooms a little while the pointer is on a `group/card`. The phone app's is
 * mobile/src/components/event/event-picture.tsx.
 *
 * The event's title is always beside it, so screen readers skip the picture.
 */
export function EventPicture({
  title,
  eventType,
  imageUrl,
  themeColor,
  headerPattern,
  icon,
  scene: sceneId,
  backdrop,
  titleFont,
  photoPlacement,
  small = false,
}: EventPictureProps) {
  const words = { title, font: titleFont };
  if (imageUrl && photoPlacement !== "frame") {
    return (
      <span aria-hidden="true" className="absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element -- uploaded pictures from Supabase Storage */}
        <img src={imageUrl} alt="" className={cx("absolute inset-0 size-full bg-secondary object-cover", ZOOM)} />
        {photoPlacement === "behind" && (
          <>
            <span className="absolute inset-0 bg-black/40" />
            <PictureWords {...words} className="text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.5)]" />
          </>
        )}
      </span>
    );
  }
  // A photo in a frame: a circle above the name.
  const photo = imageUrl && (
    // eslint-disable-next-line @next/next/no-img-element -- uploaded pictures from Supabase Storage
    <img src={imageUrl} alt="" className="size-full rounded-full object-cover ring-2 ring-white dark:ring-gray-900" />
  );
  const scene = eventScene(sceneId);
  if (scene) {
    return (
      <span
        aria-hidden="true"
        // The fill shows until the picture loads. It's dark in dark mode, under the white words.
        className={cx("absolute inset-0 bg-(--scene-wash)", SCENE_INK)}
        style={sceneInkVars(scene)}
      >
        <SceneFill scene={scene} small={small} words className={ZOOM} />
        <PictureWords {...words} circle={photo} onScene small={small} />
      </span>
    );
  }

  const theme = eventTheme(eventType);
  const hostColor = backdrop ? null : normalizeThemeColor(themeColor);
  // The pattern is the cover's, so it isn't on a background with no card.
  const pattern = backdrop ? null : eventPatternStyle(eventPattern(headerPattern).id, small ? 0.6 : 1);
  const iconId = icon === undefined ? defaultEventIcon(eventType) : icon;
  // A small box has room for the name or an icon, not both.
  const Icon = iconId && !small ? eventIconComponent(iconId) : null;
  return (
    <span
      aria-hidden="true"
      className={cx("absolute inset-0", backdrop ? BACKDROP_FILL : hostColor ? HOST_FILL : theme.bg)}
      style={backdrop ? backdropVars(backdrop) : hostColor ? hostColorVars(themeColors(hostColor)) : undefined}
    >
      {pattern && <span className="absolute inset-0 opacity-70 dark:opacity-10" style={pattern} />}
      <PictureWords
        {...words}
        className="text-primary"
        circle={
          photo ||
          (Icon && (
            <span className="flex size-full items-center justify-center rounded-full bg-primary">
              <Icon className={cx("size-1/2 motion-safe:group-hover/card:animate-wiggle", hostColor ? HOST_INK : theme.icon)} />
            </span>
          ))
        }
      />
    </span>
  );
}

/** The event's name in the middle of its picture, as big as fits (src/lib/event-picture-words.ts), under a circle when there is one. */
function PictureWords({
  title,
  font,
  circle,
  onScene = false,
  small = true,
  className,
}: {
  title: string;
  font?: string | null;
  /** The icon or the framed photo. */
  circle?: React.ReactNode;
  /** A little above the middle, where scenes are kept empty for words. */
  onScene?: boolean;
  /** A large box leaves room at the top, where an Events tab card has its countdown. */
  small?: boolean;
  className?: string;
}) {
  const fontStyle = titleFontStyle(font);
  return (
    <span
      className={cx(
        "absolute inset-0 flex flex-col items-center justify-center text-center [container-type:size]",
        onScene && "bottom-[14%]",
        className,
      )}
    >
      {circle && <span className="mb-[4cqh] size-[34cqh] shrink-0">{circle}</span>}
      <span
        className={cx("max-w-[90cqw] font-display font-bold text-balance", !fontStyle && "tracking-tight")}
        style={{
          ...fontStyle,
          fontSize: pictureWordsCss(title, font, { width: onScene ? 0.76 : 0.84, height: circle ? 0.46 : small ? 0.66 : 0.42 }, 28),
          lineHeight: PICTURE_LINE_HEIGHT,
        }}
      >
        {title}
      </span>
    </span>
  );
}
