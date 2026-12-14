"use client";

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import {
  SCENE_RATIOS,
  sceneFloatPicture,
  sceneParts,
  scenePicture,
  type EventScene,
  type SceneShape,
} from "@/lib/event-scenes";
import { drawParticles, startParticles } from "@/lib/scene-particles";
import { cx } from "@/lib/utils/cx";

const STILL = "(prefers-reduced-motion: reduce)";

/** Whether the device asks for less motion. True on the server, so nothing moves until the browser says it may. */
export function useLessMotion(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(STILL);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(STILL).matches,
    () => true,
  );
}

/** What falls or twinkles over the whole picture. It stops while it's off screen. */
function SceneParticles({ scene }: { scene: EventScene }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { motion, glint } = scene;
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !motion) return;
    let particles: ReturnType<typeof startParticles> = [];
    let width = 0;
    let height = 0;
    const measure = () => {
      if (canvas.clientWidth === width && canvas.clientHeight === height) return;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * scale;
      canvas.height = height * scale;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      particles = width && height ? startParticles(motion, width, height) : [];
    };
    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      const step = Math.min(0.05, (now - last) / 1000);
      last = now;
      drawParticles(ctx, motion, particles, width, height, now / 1000, step, glint?.[width >= height ? "wide" : "tall"]);
      frame = requestAnimationFrame(draw);
    };
    const sizes = new ResizeObserver(measure);
    sizes.observe(canvas);
    measure();
    const onScreen = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting) frame = requestAnimationFrame(draw);
    });
    onScreen.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      onScreen.disconnect();
    };
  }, [motion, glint]);
  return <canvas ref={ref} className="absolute inset-0 size-full" />;
}

// The lights flicker and the balloons rise and sink. Kept here, not in
// globals.css, so changing it doesn't re-capture every story.
const SCENE_CSS = `
@keyframes scene-light { from { opacity: 0.08; } to { opacity: 1; } }
@keyframes scene-float { from { transform: translate(0, 4%) rotate(-1deg); } to { transform: translate(var(--x), var(--y)) rotate(1deg); } }
.scene-light { background: radial-gradient(circle, rgb(255 225 150 / 0.75), rgb(255 180 80 / 0.28) 35%, transparent 68%); mix-blend-mode: screen; animation: scene-light var(--t) ease-in-out infinite alternate; }
.scene-float { animation: scene-float var(--t) ease-in-out infinite alternate; }
.scene-still .scene-light { display: none; }
.scene-still .scene-float { animation: none; }
@media (prefers-reduced-motion: reduce) {
  .scene-light { display: none; }
  .scene-float { animation: none; }
}
`;

/**
 * One of a scene's pictures with its lights and balloons, sized to cover the
 * box around it like `object-fit: cover`, from the bottom up: the ground is
 * the part worth keeping. Lights and balloons are placed in percentages of
 * the picture, so they stay on their spots at any size.
 */
function ScenePicture({
  scene,
  shape,
  cut = 1,
  phone,
  className,
  children,
}: {
  scene: EventScene;
  shape: SceneShape;
  /** How far down the picture the box's bottom edge is, 0 to 1. */
  cut?: number;
  /** Draws it at this height instead of covering the box, with its right side showing and its sky going on above it. */
  phone?: EventScene["phone"];
  className?: string;
  /** Drawn over the whole picture, in its own measurements. */
  children?: ReactNode;
}) {
  const { lights, floats } = sceneParts(scene.id, shape);
  const ratio = SCENE_RATIOS[shape];
  return (
    <div
      className={cx("absolute bottom-0 dark:brightness-[0.58] dark:saturate-90", phone ? "right-0" : "left-1/2 -translate-x-1/2", className)}
      style={{
        // Wide enough to fill the box with the part above the cut.
        width: phone ? `max(100cqw, ${phone.height * ratio}px)` : `max(100cqw, ${((100 * ratio) / cut).toFixed(2)}cqh)`,
        aspectRatio: ratio,
        // In percent of the picture's own height.
        translate: cut < 1 ? `${phone ? "0" : "-50%"} ${(100 * (1 - cut)).toFixed(1)}%` : undefined,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format; lazy, so only the layout that shows loads */}
      <img src={scenePicture(scene.id, shape)} alt="" loading="lazy" fetchPriority="high" className="absolute inset-0 size-full" />
      {/* The sky above the picture. It comes down over the picture's top edge and fades, so there's no line. */}
      {phone && (
        <div
          className="absolute inset-x-0 h-[100cqh]"
          style={{ bottom: "calc(100% - 48px)", background: `linear-gradient(to top, transparent, ${phone.sky} 48px)` }}
        />
      )}
      {lights.map(([x, y, radius], i) => (
        <span
          key={i}
          className="scene-light absolute aspect-square -translate-1/2 rounded-full"
          style={
            {
              left: `${x}%`,
              top: `${y}%`,
              height: `${radius * 2}%`,
              // Each flickers at its own pace.
              "--t": `${1.6 + ((i * 0.618) % 1) * 2.8}s`,
              animationDelay: `-${((i * 0.414) % 1) * 4}s`,
            } as React.CSSProperties
          }
        />
      ))}
      {floats.map((float, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- a small cut-out
        <img
          key={float.file}
          src={sceneFloatPicture(float.file)}
          alt=""
          loading="lazy"
          className="scene-float absolute"
          style={
            {
              left: `${float.x}%`,
              top: `${float.y}%`,
              width: `${float.w}%`,
              height: `${float.h}%`,
              "--t": `${11 + i * 2.3}s`,
              "--x": `${i % 2 ? 6 : -6}%`,
              "--y": `${-5 - (i % 3) * 3}%`,
              animationDelay: `-${i * 3.1}s`,
            } as React.CSSProperties
          }
        />
      ))}
      {children}
    </div>
  );
}

/**
 * A scene behind the whole invitation (InvitationBackdrop in
 * src/components/event-invitation.tsx). It stays put in the window while the
 * page scrolls over it (sticky, one window tall). In the designer's preview
 * the pane is the window, and its height is --window-height
 * (InvitationStudio). The layer uses overflow-clip, not overflow-hidden, so
 * it follows the page's scroll.
 *
 * A window taller than it's wide gets the tall picture. The designer's
 * preview says which to draw, since it isn't the size of the window.
 *
 * `moving` false is the host's choice of a still picture (design.sceneMotion).
 * It looks the same as for someone whose device asks for less motion.
 */
export function InvitationSceneLayer({ scene, shape, moving = true }: { scene: EventScene; shape?: SceneShape; moving?: boolean }) {
  const lessMotion = useLessMotion();
  const still = lessMotion || !moving;
  return (
    <div
      aria-hidden="true"
      className={cx("pointer-events-none absolute inset-0 -z-10 overflow-clip bg-(--shade) dark:bg-gray-950", !moving && "scene-still")}
      style={{ "--shade": scene.wash } as React.CSSProperties}
    >
      <style href="invitation-scene" precedence="medium">
        {SCENE_CSS}
      </style>
      <div data-scene-window className="sticky top-0 h-[var(--window-height,100svh)] max-h-full overflow-hidden" style={{ containerType: "size" }}>
        {shape ? (
          <ScenePicture scene={scene} shape={shape} />
        ) : (
          <>
            <ScenePicture scene={scene} shape="tall" className="[@media(min-aspect-ratio:1/1)]:hidden" />
            <ScenePicture scene={scene} shape="wide" className="[@media(max-aspect-ratio:999/1000)]:hidden" />
          </>
        )}
        {scene.motion && !still && <SceneParticles scene={scene} />}
      </div>
    </div>
  );
}

/**
 * A scene at the top of a list (DesignedListHero), standing on what comes
 * under it. An invitation's scene fills the window, with its animals, cakes
 * and houses near the bottom. A list's gifts would cover those, so here the
 * bottom of the picture is the bottom of the box around this, and the sky is
 * cut off instead. It scrolls away with the page.
 *
 * The box picks the picture: the tall one when it's taller than it's wide, and
 * always on a phone. Under a short title the box there is a little wider than
 * it's tall, and the wide picture would lose its sides, with the animals. A
 * scene whose main thing is high in the sky is drawn from the wide one there
 * (`phone`), since the title would cover it in the tall one.
 */
export function SceneStage({ scene, className }: { scene: EventScene; className?: string }) {
  const moves = !useLessMotion() && scene.motion !== null;
  // Glints have a place on the water, so they go on the picture, not on the part of it that shows.
  const glints = moves && scene.motion === "glints" && <SceneParticles scene={scene} />;
  const { phone } = scene;
  return (
    <div
      aria-hidden="true"
      className={cx("pointer-events-none absolute inset-0 overflow-hidden", className)}
      style={{ containerType: "size" }}
    >
      <style href="invitation-scene" precedence="medium">
        {SCENE_CSS}
      </style>
      {phone && (
        <ScenePicture scene={scene} shape="wide" cut={phone.stands} phone={phone} className="[@container(min-width:520px)]:hidden">
          {glints}
        </ScenePicture>
      )}
      <ScenePicture
        scene={scene}
        shape="tall"
        cut={scene.stands?.tall}
        className={cx("[@container(min-width:520px)_and_(min-aspect-ratio:1/1)]:hidden", phone && "[@container(max-width:519.98px)]:hidden")}
      >
        {glints}
      </ScenePicture>
      <ScenePicture scene={scene} shape="wide" cut={scene.stands?.wide} className="[@container(max-width:519.98px)]:hidden [@container(max-aspect-ratio:999/1000)]:hidden">
        {glints}
      </ScenePicture>
      {moves && !glints && <SceneParticles scene={scene} />}
      {/* The sky is cut off, so white words would sit on snow or a bright sun: more of the sky's color behind them, gone before the ground. */}
      {scene.ink === "light" && (
        <div
          className={cx(
            "absolute inset-0 bg-linear-to-b from-[color-mix(in_srgb,var(--scene-wash)_72%,transparent)] via-[color-mix(in_srgb,var(--scene-wash)_55%,transparent)] via-45% to-transparent to-78% dark:hidden",
            // On a phone it's gone by the stork, which is the same distance from the bottom under any title.
            phone && "[@container(max-width:519.98px)]:via-[calc(100%-240px)] [@container(max-width:519.98px)]:to-[calc(100%-150px)]",
          )}
        />
      )}
      {/* Into the page's own color (sceneGround), so the picture doesn't end in a line. */}
      <div className="absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-(--backdrop) to-transparent dark:from-(--backdrop-dark)" />
    </div>
  );
}
