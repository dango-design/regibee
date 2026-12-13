import { useId } from "react";
import type { LucideIcon } from "lucide-react";
import { FLYER, TINT_ICONS, type LandingTint, type Sticker } from "@/components/landing-decor";
import { Shot, type ShotId } from "@/components/product-shots";
import { cx } from "@/lib/utils/cx";

// The pictures the home page and the occasion pages share, and the dotted path
// with the character flying along it. They're only for looking at: nothing in
// them can be clicked, and screen readers skip them. A page with any of these
// puts in LandingMotion (landing-decor.tsx) once.

const TINT_DOTS: Record<LandingTint, string> = {
  blush: "text-blush-300 dark:text-blush-300/60",
  sunshine: "text-sunshine-500 dark:text-sunshine-400/60",
  mint: "text-mint-400 dark:text-mint-400/60",
  teal: "text-brand-300 dark:text-brand-300/60",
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
