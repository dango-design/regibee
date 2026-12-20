// The pictures on the ready-made plan's setup screen and the activity ideas:
// small drawings from public/planning (scripts/plan-pictures draws them), and
// the look's own invitation picture. A label is always beside them, so a
// screen reader skips them.

import { eventScene, sceneOnCard, scenePicture } from "@/lib/event-scenes";
import type { ReadyTheme } from "@/lib/ready-plan";
import { cx } from "@/lib/utils/cx";

// Raise this after drawing one again, so browsers get the new one.
const PICTURES_VERSION = 1;

export function PlanPicture({ name, className }: { name: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a small file of the site's own
    <img src={`/planning/${name}.webp?v=${PICTURES_VERSION}`} alt="" className={cx("aspect-8/5 w-full object-cover", className)} />
  );
}

/** A look's invitation picture, or its colors when it has none. */
export function LookPicture({ look, className }: { look: ReadyTheme; className?: string }) {
  const scene = eventScene(look.scene);
  if (!scene) {
    return (
      <span aria-hidden="true" className={cx("flex aspect-8/5 w-full", className)}>
        {look.colors.map((color, i) => (
          <span key={`${color}-${i}`} className="h-full flex-1" style={{ backgroundColor: color }} />
        ))}
      </span>
    );
  }
  const at = sceneOnCard(scene);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a scene's own file, already small
    <img
      src={scenePicture(scene.id, "small")}
      alt=""
      loading="lazy"
      className={cx("aspect-8/5 w-full object-cover", className)}
      style={{ objectPosition: `${at.left} ${at.top}` }}
    />
  );
}
