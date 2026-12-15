"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cardSnowPath } from "@/lib/card-snow";
import { playBurst, type BurstKind } from "@/lib/scene-particles";
import { useLessMotion } from "@/components/invitation-scene";
import { cx } from "@/lib/utils/cx";

// The invitation's movement that needs the browser: the snow along the card,
// the tilt, the puff of confetti when it opens, and the burst when a guest
// replies. The rest is CSS in src/lib/invitation-motion.ts.

/** A puff of confetti from behind the card or the title, once, as the invitation opens. */
export function OpeningPuff({ colors }: { colors: string[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const still = useLessMotion();
  const key = colors.join();
  useEffect(() => {
    // Seen on an earlier visit (OPENING_SEEN_SCRIPT in src/lib/invitation-motion.ts).
    if (still || document.documentElement.classList.contains("opening-seen")) return;
    const canvas = ref.current;
    if (!canvas) return;
    let stop = () => {};
    const wait = setTimeout(() => {
      stop = playBurst(canvas, "confetti", { colors: key.split(",") });
    }, 300);
    return () => {
      clearTimeout(wait);
      stop();
    };
  }, [still, key]);
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute -inset-28 -z-10 h-[calc(100%+14rem)] w-[calc(100%+14rem)] max-w-none"
    />
  );
}

// The corners the website draws each shape with (bandShapeClass in src/lib/invitation-style.ts).
function cardTop(width: number, height: number, shape: string) {
  if (shape === "arch") return { width, cornerX: width / 2, cornerY: height * 0.3, arch: true };
  const corner = shape === "square" ? 0 : 16;
  return { width, cornerX: corner, cornerY: corner };
}

/** Snow settled along the top of the card, whatever its shape. Goes beside the card, since it lies over its edge. */
export function SnowOnCard({ shape }: { shape: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0">
      {size.width > 0 && (
        <svg
          width={size.width}
          height={size.height}
          className="absolute -top-3.5 left-0 overflow-visible drop-shadow-[0_2px_2px_rgb(70_110_135/0.3)]"
        >
          <path d={cardSnowPath(cardTop(size.width, size.height, shape), 14)} className="fill-white dark:fill-gray-200" />
        </svg>
      )}
    </div>
  );
}

/** Leans the card toward the mouse. Touch screens have no mouse, so there it stays flat. */
export function TiltOnHover({ children, className }: { children: React.ReactNode; className?: string }) {
  const [tilt, setTilt] = useState<string | undefined>();
  const still = useLessMotion();
  return (
    <div
      className={cx("[perspective:1300px]", className)}
      onPointerMove={(event) => {
        if (still || event.pointerType !== "mouse") return;
        const box = event.currentTarget.getBoundingClientRect();
        const x = (event.clientX - box.left) / box.width - 0.5;
        const y = (event.clientY - box.top) / box.height - 0.5;
        setTilt(`rotateY(${(x * 8).toFixed(1)}deg) rotateX(${(y * -6).toFixed(1)}deg)`);
      }}
      onPointerLeave={() => setTilt(undefined)}
    >
      <div className="h-full transition-transform duration-200 ease-out" style={{ transform: tilt }}>
        {children}
      </div>
    </div>
  );
}

type Reply = "yes" | "maybe";

const ReplyEffectContext = createContext<((reply: Reply, from?: Element | null) => void) | null>(null);

/**
 * Plays the host's reply effect: the RSVP form calls it once a Going or Maybe
 * is saved, with the button it came from. Does nothing outside an invitation,
 * or when the host turned the effect off.
 */
export function useReplyEffect() {
  const play = useContext(ReplyEffectContext);
  return useCallback((reply: Reply, from?: Element | null) => play?.(reply, from), [play]);
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * In the designer's preview, the part of the invitation that shows in the
 * pane right now, which stands in for a guest's window. Null on the page
 * guests open.
 */
function previewWindow(from: Element | null | undefined): Box | null {
  const invitation = from?.closest("[data-invitation-preview]")?.getBoundingClientRect();
  if (!invitation) return null;
  const pane = from?.closest("[data-preview-pane]")?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight);
  const left = Math.max(invitation.left, pane.left);
  const top = Math.max(invitation.top, pane.top);
  return {
    left,
    top,
    width: Math.max(0, Math.min(invitation.right, pane.right) - left),
    height: Math.max(0, Math.min(invitation.bottom, pane.bottom) - top),
  };
}

/**
 * Around the invitation. `burst` is what falls (replyBurst in
 * src/lib/event-design.ts), or null for nothing. It plays over the whole
 * window, or over what shows of the invitation in the designer's preview.
 */
export function ReplyEffectProvider({
  burst,
  colors,
  children,
}: {
  burst: BurstKind | null;
  colors: string[];
  children: React.ReactNode;
}) {
  const still = useLessMotion();
  const [playing, setPlaying] = useState<{
    id: number;
    amount: number;
    from: { x: number; y: number } | undefined;
    /** Where to draw it, when that isn't the whole window. */
    over: Box | null;
  } | null>(null);
  const play = useCallback(
    (reply: Reply, from?: Element | null) => {
      if (!burst || still) return;
      const box = from?.getBoundingClientRect();
      const over = previewWindow(from);
      setPlaying((was) => ({
        id: (was?.id ?? 0) + 1,
        // Maybe gets a smaller one.
        amount: reply === "yes" ? 1 : 0.5,
        from: box && { x: box.left + box.width / 2 - (over?.left ?? 0), y: box.top + box.height / 2 - (over?.top ?? 0) },
        over,
      }));
    },
    [burst, still],
  );

  const done = useCallback(() => setPlaying(null), []);
  const canvas = playing && burst && (
    <BurstCanvas
      key={playing.id}
      kind={burst}
      amount={playing.amount}
      from={playing.from}
      colors={colors}
      onDone={done}
      className={cx("fixed z-50", !playing.over && "inset-0 size-full")}
      style={playing.over ?? undefined}
    />
  );
  return (
    <ReplyEffectContext.Provider value={play}>
      {children}
      {canvas && createPortal(canvas, document.body)}
    </ReplyEffectContext.Provider>
  );
}

function BurstCanvas({
  kind,
  amount,
  from,
  colors,
  onDone,
  className,
  style,
}: {
  kind: BurstKind;
  amount: number;
  from?: { x: number; y: number };
  colors: string[];
  onDone: () => void;
  className: string;
  style?: React.CSSProperties;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  // One burst per mount: the provider gives each reply a new key.
  const start = useMemo(() => ({ kind, amount, from, colors }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ref.current) return;
    return playBurst(ref.current, start.kind, { from: start.from, amount: start.amount, colors: start.colors, done: onDone });
  }, [start, onDone]);
  return <canvas ref={ref} aria-hidden="true" className={cx("pointer-events-none", className)} style={style} />;
}

