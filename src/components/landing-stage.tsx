import { useId, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Shot, type ShotId } from "@/components/product-shots";
import { cx } from "@/lib/utils/cx";

// The parts the home page and the occasion pages share: the overlapping
// pictures, the dotted path with the character flying along it, the hearts and
// stars, and the motion. The pictures are only for looking at: nothing in them
// can be clicked, and screen readers skip them.

// The character that flies along the path. Any picture that faces forward
// works here, so it can change without touching the path.
const FLYER = "/hero/panda.svg";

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

/** The motion for everything below. A page that uses any of it puts this in once. */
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

const TINT_DOTS: Record<LandingTint, string> = {
  blush: "text-blush-300 dark:text-blush-300/60",
  sunshine: "text-sunshine-500 dark:text-sunshine-400/60",
  mint: "text-mint-400 dark:text-mint-400/60",
  teal: "text-brand-300 dark:text-brand-300/60",
};

/** The top of the gradient behind a page's headline. */
export const TINT_SHADING: Record<LandingTint, string> = {
  blush: "from-blush-50 dark:from-blush-300/8",
  sunshine: "from-sunshine-50 dark:from-sunshine-400/8",
  mint: "from-mint-50 dark:from-mint-500/8",
  teal: "from-brand-50 dark:from-brand-500/15",
};

// Drawn at its own size in pixels, since a CSS offset-path can't stretch. It
// starts and ends beside the pictures, where the flyer rests.
interface Path {
  width: number;
  height: number;
  d: string;
}

interface Place {
  place: string;
  tilt: string;
  float: string;
  /** Moves the label clear of what covers its start: another picture, or the flyer. */
  label?: string;
}

/** A heart or a star, and where it goes. */
interface Sticker {
  src: string;
  className: string;
}

/**
 * Where the pictures, the paths and the two stickers sit on the stage, which is
 * 360px wide on a phone and 1120px from md up. A picture is 320px wide before
 * its scale.
 */
interface Arrangement {
  /** The stage's height at each width. It fits the tallest pictures used with it. */
  height: string;
  widePath: Path;
  phonePath: Path;
  places: [Place, Place, Place];
  stickers: Sticker[];
}

/**
 * For a gift list, which is tall, in the middle. On a phone it's on top with
 * the other two in front of its lower corners. From md up they're in a row,
 * with the middle one in front.
 */
export const TALL_MIDDLE: Arrangement = {
  height: "h-[632px] md:h-[547px] lg:h-[722px] xl:h-[760px]",
  widePath: { width: 1120, height: 224, d: "M84 84C150 148 236 140 320 80S470 8 560 12S740 98 850 92S976 36 1036 66" },
  phonePath: { width: 360, height: 100, d: "M30 42C70 84 124 70 170 38S270 -4 330 44" },
  places: [
    {
      place: "top-[328px] -left-1.5 z-20 scale-[.56] md:top-[150px] md:left-[124px] md:z-0 md:scale-100",
      tilt: "-rotate-4 md:-rotate-3",
      float: "landing-float [animation-duration:6.5s]",
    },
    {
      place: "top-[72px] left-[60px] z-10 scale-75 md:top-10 md:left-[400px] md:scale-100",
      tilt: "",
      float: "landing-float [animation-duration:8s]",
    },
    {
      place: "top-[386px] left-[186px] z-20 scale-[.56] md:top-[112px] md:left-[676px] md:z-0 md:scale-100",
      tilt: "rotate-4 md:rotate-3",
      float: "landing-float [animation-duration:7.2s]",
      label: "pl-14",
    },
  ],
  stickers: [
    { src: "/hero/heart-red.svg", className: "top-[262px] left-1 w-10 -rotate-12 md:top-[640px] md:left-[340px] md:w-16" },
    { src: "/hero/star-teal-right.svg", className: "top-[326px] left-[302px] w-11 rotate-12 [animation-delay:-2.5s] md:top-[620px] md:left-[722px] md:w-14" },
  ],
};

/**
 * For three pictures of about the same height, such as invitations. The middle
 * one hangs lower than the others, and the flyer crosses from right to left.
 */
export const LOW_MIDDLE: Arrangement = {
  height: "h-[560px] md:h-[425px] lg:h-[560px] xl:h-[590px]",
  widePath: { width: 1120, height: 224, d: "M1036 74C970 4 880 2 800 22S680 96 560 96S400 14 290 10S140 30 84 68" },
  phonePath: { width: 360, height: 100, d: "M330 42C290 84 236 70 190 38S90 -4 30 44" },
  places: [
    {
      place: "top-[306px] -left-1.5 z-20 scale-[.56] md:top-[72px] md:left-[124px] md:z-0 md:scale-100",
      tilt: "-rotate-4",
      float: "landing-float [animation-duration:6.5s]",
      label: "pl-8",
    },
    {
      place: "top-[72px] left-[60px] z-10 scale-75 md:top-[120px] md:left-[400px] md:scale-100",
      tilt: "",
      float: "landing-float [animation-duration:8s]",
      label: "pl-13",
    },
    {
      place: "top-[338px] left-[186px] z-20 scale-[.56] md:top-[60px] md:left-[676px] md:z-0 md:scale-100",
      tilt: "rotate-4",
      float: "landing-float [animation-duration:7.2s]",
      label: "pl-14",
    },
  ],
  stickers: [
    { src: "/hero/heart-yellow.svg", className: "top-[240px] left-1 w-10 -rotate-12 md:top-[520px] md:left-[330px] md:w-16" },
    { src: "/hero/star-teal-left.svg", className: "top-[276px] left-[304px] w-11 rotate-12 [animation-delay:-2.5s] md:top-[522px] md:left-[738px] md:w-14" },
  ],
};

/** The dotted path, drawn in as the flyer first crosses it, and the flyer. */
function FlightPath({ path, atEnd, dots, className, flyerClassName }: { path: Path; atEnd: boolean; dots: string; className: string; flyerClassName: string }) {
  const maskId = useId();
  return (
    <>
      <svg width={path.width} height={path.height} fill="none" className={cx("absolute top-0 left-0 overflow-visible", dots, className)}>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="-20" width={path.width} height={path.height + 40}>
          <path d={path.d} pathLength={1} stroke="white" strokeWidth="14" strokeLinecap="round" className="landing-trail" />
        </mask>
        <path d={path.d} mask={`url(#${maskId})`} stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeDasharray="0.1 16" />
      </svg>
      <div
        className={cx("landing-flyer pointer-events-none absolute top-0 left-0 z-30", className)}
        style={{ offsetPath: `path("${path.d}")`, offsetRotate: "0deg", offsetDistance: atEnd ? "100%" : "0%" }}
      >
        <img src={FLYER} alt="" className={cx("landing-sway", flyerClassName)} />
      </div>
    </>
  );
}

/** A picture on the stage, with a label over it from md up. */
export interface Stop {
  label: string;
  icon: LucideIcon;
  shot: ShotId;
}

function StopLabel({ stop: { label, icon: Icon }, tint, className }: { stop: Stop; tint: LandingTint; className?: string }) {
  return (
    <p className={cx("mb-4 hidden items-center gap-2.5 font-display text-xl font-bold whitespace-nowrap text-primary md:flex", className)}>
      <span className={cx("flex size-9 items-center justify-center rounded-full", TINT_ICONS[tint])}>
        <Icon className="size-4.5" />
      </span>
      {label}
    </p>
  );
}

/** For a picture in front of another. */
const FRONT_SHADOW = "shadow-[0_24px_56px_rgba(35,27,24,0.2)]";

/**
 * Three overlapping pictures and the flyer's path. The stage is a fixed size,
 * and scales down where that doesn't fit.
 */
export function PictureStage({
  stops,
  arrangement,
  tint,
  flyerAtEnd = true,
  className,
}: {
  stops: [Stop, Stop, Stop];
  arrangement: Arrangement;
  tint: LandingTint;
  /** Which end of the path the flyer is at. Changing it sends the flyer across. */
  flyerAtEnd?: boolean;
  className?: string;
}) {
  return (
    <div aria-hidden="true" className={cx("relative", arrangement.height, className)}>
      <div className="absolute top-0 left-1/2 isolate h-full w-[360px] origin-top -translate-x-1/2 text-left max-[359px]:scale-[.88] md:w-[1120px] md:scale-[.72] lg:scale-95 xl:scale-100">
        <FlightPath path={arrangement.phonePath} atEnd={flyerAtEnd} dots={TINT_DOTS[tint]} className="md:hidden" flyerClassName="w-14" />
        <FlightPath path={arrangement.widePath} atEnd={flyerAtEnd} dots={TINT_DOTS[tint]} className="max-md:hidden" flyerClassName="w-28" />
        {stops.map((stop, i) => {
          const { place, tilt, float, label } = arrangement.places[i];
          return (
            <div
              key={stop.shot}
              style={{ animationDelay: `${i * 90}ms` }}
              className={cx(
                // A picture someone points at comes to the front.
                "group absolute w-80 origin-top-left fill-mode-backwards hover:z-30 motion-safe:animate-in motion-safe:duration-500 motion-safe:fade-in motion-safe:slide-in-from-bottom-6",
                place,
              )}
            >
              <StopLabel stop={stop} tint={tint} className={label} />
              <div className={float}>
                <div className={cx("transition duration-300 ease-out motion-safe:group-hover:-translate-y-2", tilt)}>
                  <Shot id={stop.shot} className={i === 1 ? FRONT_SHADOW : undefined} />
                </div>
              </div>
            </div>
          );
        })}
        {arrangement.stickers.map(({ src, className: place }) => (
          <img key={src} src={src} alt="" className={cx("landing-sway absolute z-30", place)} />
        ))}
      </div>
    </div>
  );
}

/**
 * Two overlapping pictures to go beside some words, the second in front. A
 * phone draws the pair smaller, so both fit. The negative margins take up the
 * room that leaves.
 */
export function PicturePair({ shots, className }: { shots: [ShotId, ShotId]; className?: string }) {
  return (
    <div aria-hidden="true" className={cx("relative flex items-start justify-center max-sm:-my-12 max-[379px]:scale-90 max-[339px]:scale-80", className)}>
      <div className="landing-float mt-10 w-68 shrink-0 -rotate-2 max-sm:-mx-10 max-sm:scale-70">
        <Shot id={shots[0]} />
      </div>
      <div className="landing-float relative -ml-6 w-68 shrink-0 rotate-2 [animation-duration:8.2s] max-sm:-mr-10 max-sm:-ml-17 max-sm:scale-70">
        <Shot id={shots[1]} className={FRONT_SHADOW} />
      </div>
      <img src="/hero/star-teal-left.svg" alt="" className="landing-sway absolute bottom-8 left-2 w-11 -rotate-12 sm:-bottom-7 sm:left-[2%] sm:w-14" />
      <img src="/hero/heart-yellow.svg" alt="" className="landing-sway absolute top-8 right-2 w-9 rotate-12 [animation-delay:-2s] sm:-top-6 sm:right-[4%] sm:w-13" />
    </div>
  );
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
 */
export function HeadlineStickers({ longHeadline = false }: { longHeadline?: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 mx-auto max-w-[1440px]">
      {(longHeadline ? LONG_HEADLINE_STICKERS : HEADLINE_STICKERS).map(({ src, className }) => (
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
