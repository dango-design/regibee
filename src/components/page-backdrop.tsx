import type { ReactNode } from "react";
import { InvitationSceneLayer } from "@/components/invitation-scene";
import type { BackdropColors } from "@/lib/event-colors";
import type { EventScene, SceneShape } from "@/lib/event-scenes";
import { BACKDROP_FILL, backdropVars } from "@/lib/invitation-style";
import { cx } from "@/lib/utils/cx";

/**
 * The page behind an invitation (InvitationBackdrop) or a designed list
 * (DesignedListPage): the photo behind it all, a scene, a pale color, or the
 * site's own background. Nothing around it may use overflow-hidden, or the
 * photo and the scene stop staying put as the page scrolls.
 */
export function PageBackdrop({
  photo = null,
  scene = null,
  backdrop = null,
  shape,
  sceneMoves = true,
  className,
  children,
}: {
  /** The photo, when it goes behind it all. */
  photo?: string | null;
  scene?: EventScene | null;
  backdrop?: BackdropColors | null;
  /** Which of a scene's pictures to draw. Left out, the window's shape picks. */
  shape?: SceneShape;
  /** False keeps the scene still. */
  sceneMoves?: boolean;
  className?: string;
  children: ReactNode;
}) {
  if (photo) {
    return (
      <div className={cx("relative isolate bg-gray-900", className)}>
        <PhotoBehind src={photo} />
        {children}
      </div>
    );
  }
  if (scene) {
    return (
      <div className={cx("relative isolate", className)}>
        <InvitationSceneLayer scene={scene} shape={shape} moving={sceneMoves} />
        {children}
      </div>
    );
  }
  return (
    <div className={cx(backdrop ? BACKDROP_FILL : "bg-primary", className)} style={backdrop ? backdropVars(backdrop) : undefined}>
      {children}
    </div>
  );
}

/**
 * The photo behind the whole page. A sharp copy stays put in the
 * window while the page scrolls over it (sticky, one window tall, or one
 * pane tall in the designer's preview). Where it can't reach, a blurred copy
 * fills the rest. A dark wash over both keeps the white words on it readable. The
 * layer uses overflow-clip, not overflow-hidden, so the sticky copy follows
 * the page's scroll.
 */
function PhotoBehind({ src }: { src: string }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-clip">
      {/* eslint-disable-next-line @next/next/no-img-element -- uploaded pictures of any size, from Supabase Storage */}
      <img src={src} alt="" className="absolute inset-0 size-full scale-110 object-cover blur-2xl" />
      <div className="sticky top-0 h-[var(--window-height,100svh)] max-h-full">
        {/* eslint-disable-next-line @next/next/no-img-element -- uploaded pictures of any size, from Supabase Storage */}
        <img src={src} alt="" className="size-full object-cover" />
      </div>
      <div className="absolute inset-0 bg-black/35 dark:bg-black/55" />
    </div>
  );
}
