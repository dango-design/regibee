import type { ReactNode } from "react";
import { cx } from "@/lib/utils/cx";

// The home page's look in small parts: the shading, the hearts and stars, the
// marker stroke, the closing section and the motion. The home page, the
// occasion pages, the sign-in pages and the demo's guide use them. They're
// apart from landing-stage.tsx so a page that only wants these doesn't also
// download the pictures and the invitation fonts.

// The character that flies along the path. Any picture that faces forward
// works here, so it can change without touching the path.
export const FLYER = "/hero/panda.svg";

// Next to the components rather than in globals.css, like SPARK_CSS in
// rsvp-form.tsx: a change to globals.css takes every story's picture again.
const MOTION_CSS = `
@keyframes landing-float { 50% { transform: translateY(-9px); } }
@keyframes landing-sway { 50% { transform: translateY(-5px) rotate(9deg); } }
@keyframes landing-trail { from { stroke-dashoffset: 1; } }
@keyframes landing-flight { from { offset-distance: 0%; } }
.landing-float { animation: landing-float 7s ease-in-out infinite; }
.landing-sway { animation: landing-sway 5s ease-in-out infinite; }
.landing-trail { stroke-dasharray: 1; animation: landing-trail 2.4s cubic-bezier(0.45, 0, 0.3, 1) backwards; }
.landing-flyer { animation: landing-flight 2.4s cubic-bezier(0.45, 0, 0.3, 1) backwards; transition: offset-distance 1.8s cubic-bezier(0.45, 0, 0.3, 1); }
@media (prefers-reduced-motion: reduce) {
  .landing-float, .landing-sway, .landing-trail, .landing-flyer { animation: none; }
  .landing-flyer { transition: none; offset-distance: 100% !important; }
}
`;

/** The motion for everything here and in landing-stage.tsx. A page that uses any of it puts this in once. */
export function LandingMotion() {
  return <style>{MOTION_CSS}</style>;
}

/** The color of a page's shading, dots and round icons. */
export type LandingTint = "blush" | "sunshine" | "mint" | "teal";

/** Round icons. */
export const TINT_ICONS: Record<LandingTint, string> = {
  blush: "bg-blush-100 text-blush-700 dark:bg-blush-300/15 dark:text-blush-200",
  sunshine: "bg-sunshine-100 text-sunshine-900 dark:bg-sunshine-400/15 dark:text-sunshine-200",
  mint: "bg-mint-100 text-mint-800 dark:bg-mint-500/15 dark:text-mint-300",
  teal: "bg-brand-secondary text-brand-secondary",
};

/** The top of the gradient behind a page's headline. */
export const TINT_SHADING: Record<LandingTint, string> = {
  blush: "from-blush-50 dark:from-blush-300/8",
  sunshine: "from-sunshine-50 dark:from-sunshine-400/8",
  mint: "from-mint-50 dark:from-mint-500/8",
  teal: "from-brand-50 dark:from-brand-500/15",
};

/** A heart or a star, and where it goes. */
export interface Sticker {
  src: string;
  className: string;
}

const HEADLINE_STICKERS: Sticker[] = [
  { src: "/hero/star-teal-left.svg", className: "top-5 left-4 w-9 max-[359px]:top-3 max-[359px]:w-7 -rotate-6 sm:top-12 sm:left-[7%] sm:w-12 lg:top-16 lg:w-[52px]" },
  { src: "/hero/heart-red.svg", className: "top-28 left-3 w-7 max-[359px]:hidden -rotate-12 [animation-delay:-2s] sm:top-44 sm:left-[11%] sm:w-12 lg:top-52 lg:left-[13%] lg:w-[60px]" },
  { src: "/hero/star-teal-right.svg", className: "top-7 right-5 w-8 max-[359px]:top-3 max-[359px]:w-7 rotate-6 [animation-delay:-3s] sm:top-10 sm:right-[8%] sm:w-11 lg:top-14 lg:w-[48px]" },
  { src: "/hero/heart-yellow.svg", className: "top-31 right-3 w-7 max-[359px]:hidden rotate-12 [animation-delay:-1s] sm:top-44 sm:right-[11%] sm:w-11 lg:top-48 lg:right-[13%] lg:w-[50px]" },
];

// Out at the edges until the window is wide enough for a long headline between them.
const LONG_HEADLINE_STICKERS: Sticker[] = [
  { src: "/hero/star-teal-left.svg", className: "top-4 left-4 w-8 max-[359px]:top-3 max-[359px]:w-7 -rotate-6 sm:top-8 sm:left-3 sm:w-12 xl:top-16 xl:left-[7%] xl:w-[52px]" },
  { src: "/hero/heart-red.svg", className: "top-28 left-2 w-7 max-[359px]:hidden -rotate-12 [animation-delay:-2s] sm:top-48 sm:left-4 sm:w-12 xl:top-52 xl:left-[11%] xl:w-[60px]" },
  { src: "/hero/star-teal-right.svg", className: "top-4 right-5 w-7 max-[359px]:top-3 rotate-6 [animation-delay:-3s] sm:top-10 sm:right-4 sm:w-11 xl:top-14 xl:right-[8%] xl:w-[48px]" },
  { src: "/hero/heart-yellow.svg", className: "top-31 right-2 w-7 max-[359px]:hidden rotate-12 [animation-delay:-1s] sm:top-44 sm:right-4 sm:w-11 xl:top-48 xl:right-[11%] xl:w-[50px]" },
];

/**
 * The hearts and stars around a page's headline, from the illustration set in
 * public/hero. They suit any occasion, unlike the set's bottle and socks.
 * `stickers` puts them elsewhere, for a headline in a smaller space.
 */
export function HeadlineStickers({
  longHeadline = false,
  stickers = longHeadline ? LONG_HEADLINE_STICKERS : HEADLINE_STICKERS,
}: {
  longHeadline?: boolean;
  stickers?: Sticker[];
}) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 mx-auto max-w-[1440px]">
      {stickers.map(({ src, className }) => (
        <img key={src} src={src} alt="" className={cx("landing-sway absolute", className)} />
      ))}
    </div>
  );
}

/**
 * Words in a headline with a yellow marker stroke under them. They go on a
 * line of their own, or stay in the line with `inline`.
 */
export function MarkedWords({ inline = false, children }: { inline?: boolean; children: string }) {
  return (
    <span className={cx("relative isolate text-brand-tertiary", inline ? "inline-block" : "mx-auto block w-fit")}>
      <span aria-hidden="true" className="absolute inset-x-0 bottom-[0.06em] -z-10 h-[0.32em] rounded-full bg-sunshine-200 dark:bg-sunshine-400/20" />
      {children}
    </span>
  );
}

/** The mint section that ends a page. The character sits over the heading and button it's given. */
export function LandingClosing({ children }: { children: ReactNode }) {
  return (
    <section className="relative overflow-hidden bg-mint-100 py-20 dark:bg-mint-500/10">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 mx-auto max-w-[1440px]">
        <img src="/hero/heart-yellow.svg" alt="" className="landing-sway absolute top-14 left-[8%] w-10 -rotate-12 md:top-16 md:left-[14%] md:w-[54px]" />
        <img src="/hero/heart-red.svg" alt="" className="landing-sway absolute top-24 right-[8%] w-10 rotate-12 [animation-delay:-2s] md:right-[15%] md:w-[58px]" />
        <img src="/hero/star-teal-right.svg" alt="" className="landing-sway absolute bottom-10 left-[10%] w-9 rotate-6 [animation-delay:-3s] md:left-[22%] md:w-12" />
      </div>
      <div className="relative container mx-auto px-4 text-center">
        <img src={FLYER} alt="" aria-hidden="true" className="mx-auto h-24 w-auto" />
        {children}
      </div>
    </section>
  );
}
