import { SceneFill } from "@/components/list-cover-fill";
import { eventPatternStyle } from "@/lib/event-band-style";
import { normalizeThemeColor, themeColors } from "@/lib/event-colors";
import { defaultEventIcon, eventPattern, type EventCardLook } from "@/lib/event-design";
import { eventIconComponent } from "@/lib/event-icons";
import { eventScene } from "@/lib/event-scenes";
import { eventTheme, type EventType } from "@/lib/events";
import { HOST_FILL, HOST_INK, hostColorVars } from "@/lib/host-colors";
import { BACKDROP_FILL, backdropVars } from "@/lib/invitation-style";
import { cx } from "@/lib/utils/cx";

const ZOOM = "transition duration-300 ease-out motion-safe:group-hover/card:scale-105";

export interface EventPictureProps extends EventCardLook {
  eventType: EventType;
  /** The invitation's uploaded picture. */
  imageUrl?: string | null;
  /** For a small box, like a row's on Home: a small icon and pattern, and the scene's small picture. */
  small?: boolean;
}

/**
 * An event's picture outside its invitation, filling its box, which needs
 * `relative` and `overflow-hidden`: the cards on the Events tab, and the
 * events on Home. It's the invitation's uploaded picture. Without one, it's
 * what the event's own page shows at its top
 * (src/components/event-host-band.tsx): the scene, the background when there's
 * no card, or the cover's color and pattern. It zooms a little while the
 * pointer is on a `group/card`. The phone app's is
 * mobile/src/components/event/event-picture.tsx.
 *
 * The event's title is always beside it, so it has no words of its own.
 */
export function EventPicture({
  eventType,
  imageUrl,
  themeColor,
  headerPattern,
  icon,
  scene: sceneId,
  backdrop,
  small = false,
}: EventPictureProps) {
  if (imageUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- uploaded pictures from Supabase Storage
      <img src={imageUrl} alt="" className={cx("absolute inset-0 size-full bg-secondary object-cover", ZOOM)} />
    );
  }
  const scene = eventScene(sceneId);
  if (scene) {
    return (
      <span aria-hidden="true" className="absolute inset-0" style={{ backgroundColor: scene.wash }}>
        <SceneFill scene={scene} small={small} className={ZOOM} />
      </span>
    );
  }

  const theme = eventTheme(eventType);
  const hostColor = backdrop ? null : normalizeThemeColor(themeColor);
  // The pattern is the cover's, so it isn't on a background with no card.
  const pattern = backdrop ? null : eventPatternStyle(eventPattern(headerPattern).id, small ? 0.6 : 1);
  const iconId = icon === undefined ? defaultEventIcon(eventType) : icon;
  const Icon = iconId ? eventIconComponent(iconId) : null;
  return (
    <span
      aria-hidden="true"
      className={cx("absolute inset-0 flex items-center justify-center", backdrop ? BACKDROP_FILL : hostColor ? HOST_FILL : theme.bg)}
      style={backdrop ? backdropVars(backdrop) : hostColor ? hostColorVars(themeColors(hostColor)) : undefined}
    >
      {pattern && <span className="absolute inset-0 opacity-70 dark:opacity-10" style={pattern} />}
      {Icon && (
        <span className={cx("relative flex items-center justify-center rounded-full bg-primary", small ? "size-8" : "size-12")}>
          <Icon
            className={cx(
              small ? "size-4" : "size-6",
              "motion-safe:group-hover/card:animate-wiggle",
              hostColor ? HOST_INK : theme.icon,
            )}
          />
        </span>
      )}
    </span>
  );
}
