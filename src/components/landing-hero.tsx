"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Baby, Cake, ClipboardList, CookingPot, Gem, Gift, HandCoins, Heart, Mail, TreePine, Users, type LucideIcon } from "lucide-react";
import { DashboardButton } from "@/components/dashboard-button";
import { Shot, type ShotId } from "@/components/product-shots";
import { Button } from "@/components/ui/button";
import { cx } from "@/lib/utils/cx";

// The top of the home page. Someone picks what they're celebrating, and the
// headline, the pictures and the buttons change to match.
//
// Everything named here must work today, as on the occasion pages
// (src/lib/occasion-pages.ts).

interface Stop {
  label: string;
  icon: LucideIcon;
  shot: ShotId;
}

interface Occasion {
  id: string;
  /** On the button that picks it. */
  name: string;
  icon: LucideIcon;
  /** Finishes "Everything for …". */
  headline: string;
  line: string;
  cta: string;
  /** A demo page that shows this kind of thing. */
  example: string;
  /** The three pictures, left to right. The middle one is the biggest on a phone. */
  stops: [Stop, Stop, Stop];
}

const INVITATION = { label: "The invitation", icon: Mail };
const GUEST_LIST = { label: "The guest list", icon: Users };
const SIGNUP = { label: "The sign-up sheet", icon: ClipboardList };

const OCCASIONS: Occasion[] = [
  {
    id: "baby-shower",
    name: "Baby shower",
    icon: Baby,
    headline: "a baby shower",
    line: "The registry, the invitation and the stroller your friends go in on together.",
    cta: "Plan a baby shower",
    example: "/demo",
    stops: [
      { ...INVITATION, shot: "babyShower" },
      { label: "The registry", icon: Gift, shot: "baby" },
      { label: "The big gift", icon: HandCoins, shot: "groupGift" },
    ],
  },
  {
    id: "birthday",
    name: "Birthday",
    icon: Cake,
    headline: "a birthday",
    line: "The wishlist, the invitation and a guest list that keeps itself up to date.",
    cta: "Plan a birthday",
    example: "/demo/r/max-turns-30",
    stops: [
      { ...INVITATION, shot: "birthdayParty" },
      { label: "The wishlist", icon: Gift, shot: "birthday" },
      { ...GUEST_LIST, shot: "birthdayGuests" },
    ],
  },
  {
    id: "wedding",
    name: "Wedding",
    icon: Gem,
    headline: "a wedding",
    line: "The registry, the RSVPs and who's having the fish.",
    cta: "Plan a wedding",
    example: "/demo/r/glinda-and-fiyero",
    stops: [
      { ...INVITATION, shot: "weddingDay" },
      { label: "The registry", icon: Gift, shot: "wedding" },
      { ...GUEST_LIST, shot: "weddingGuests" },
    ],
  },
  {
    id: "christmas",
    name: "Christmas",
    icon: TreePine,
    headline: "Christmas",
    line: "Everyone's lists, the dinner invitation and who's bringing dessert.",
    cta: "Plan Christmas",
    example: "/demo/e/family-christmas",
    stops: [
      { ...INVITATION, shot: "christmasDinner" },
      { label: "The list", icon: Gift, shot: "christmas" },
      { ...SIGNUP, shot: "christmasSignup" },
    ],
  },
  {
    id: "secret-santa",
    name: "Secret Santa",
    icon: Gift,
    headline: "Secret Santa",
    line: "Draw names, set a budget, and see what your person wants.",
    cta: "Draw names",
    example: "/demo/e/friendsmas-secret-santa",
    stops: [
      { ...INVITATION, shot: "party" },
      { label: "The name draw", icon: Gift, shot: "secretSanta" },
      { label: "Their wishlist", icon: Heart, shot: "jordan" },
    ],
  },
  {
    id: "potluck",
    name: "Potluck",
    icon: CookingPot,
    headline: "a potluck",
    line: "The invitation, the headcount and a sign-up sheet, so it isn't all dessert.",
    cta: "Plan a potluck",
    // The demo's Christmas dinner has a sign-up sheet for the food.
    example: "/demo/e/family-christmas",
    stops: [
      { ...SIGNUP, shot: "potluckSignup" },
      { ...INVITATION, shot: "potluck" },
      { ...GUEST_LIST, shot: "potluckGuests" },
    ],
  },
];

// The character that flies along the path. Any picture that faces forward
// works here, so it can change without touching the path.
const FLYER = "/hero/panda.svg";

// Each path is drawn at its own size in pixels, since a CSS offset-path can't
// stretch. Both start and end beside the pictures, where the flyer rests.
const WIDE_PATH = { width: 1120, height: 224, d: "M84 84C150 148 236 140 320 80S470 8 560 12S740 98 850 92S976 36 1036 66" };
const PHONE_PATH = { width: 360, height: 100, d: "M30 42C70 84 124 70 170 38S270 -4 330 44" };

// Where each picture sits. On a phone the middle one is on top with the other
// two in front of its lower corners. From md up they're in a row, with the
// middle one in front. A picture someone points at comes to the front.
const PLACES = [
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
  },
];

// Next to the component rather than in globals.css, like SPARK_CSS in
// rsvp-form.tsx: a change to globals.css takes every story's picture again.
// landing-page.tsx uses landing-float and landing-sway too.
const HERO_CSS = `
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

/** The dotted path, drawn in as the flyer first crosses it, and the flyer. */
function FlightPath({ path, atEnd, className, flyerClassName }: { path: typeof WIDE_PATH; atEnd: boolean; className: string; flyerClassName: string }) {
  const maskId = useId();
  return (
    <>
      <svg width={path.width} height={path.height} fill="none" className={cx("absolute top-0 left-0 overflow-visible text-blush-300 dark:text-blush-300/60", className)}>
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

function StopLabel({ stop: { label, icon: Icon }, className }: { stop: Stop; className?: string }) {
  return (
    <p className={cx("mb-4 hidden items-center gap-2.5 font-display text-xl font-bold whitespace-nowrap text-primary md:flex", className)}>
      <span className="flex size-9 items-center justify-center rounded-full bg-blush-100 text-blush-700 dark:bg-blush-300/15 dark:text-blush-200">
        <Icon className="size-4.5" />
      </span>
      {label}
    </p>
  );
}

export function LandingHero({ signedIn }: { signedIn: boolean }) {
  const [pickedId, setPickedId] = useState(OCCASIONS[0].id);
  const picked = OCCASIONS.find((o) => o.id === pickedId) ?? OCCASIONS[0];
  // Each pick sends the flyer to the other end of the path.
  const [flyerAtEnd, setFlyerAtEnd] = useState(true);

  const pick = (id: string) => {
    if (id === picked.id) return;
    setPickedId(id);
    setFlyerAtEnd((atEnd) => !atEnd);
  };

  return (
    <section className="relative overflow-hidden bg-linear-to-b from-blush-50 from-70% to-transparent dark:from-blush-300/8">
      <style>{HERO_CSS}</style>
      {/* Stickers from the illustration set (public/hero). Only the
          occasion-neutral ones (panda, hearts, stars), since this page covers
          every occasion. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 mx-auto max-w-[1440px]">
        <img src="/hero/star-teal-left.svg" alt="" className="landing-sway absolute top-5 left-4 w-9 max-[359px]:top-3 max-[359px]:w-7 -rotate-6 sm:top-12 sm:left-[7%] sm:w-12 lg:top-16 lg:w-[52px]" />
        <img src="/hero/heart-red.svg" alt="" className="landing-sway absolute top-28 left-3 w-7 max-[359px]:hidden -rotate-12 [animation-delay:-2s] sm:top-44 sm:left-[11%] sm:w-12 lg:top-52 lg:left-[13%] lg:w-[60px]" />
        <img src="/hero/star-teal-right.svg" alt="" className="landing-sway absolute top-7 right-5 w-8 max-[359px]:top-3 max-[359px]:w-7 rotate-6 [animation-delay:-3s] sm:top-10 sm:right-[8%] sm:w-11 lg:top-14 lg:w-[48px]" />
        <img src="/hero/heart-yellow.svg" alt="" className="landing-sway absolute top-31 right-3 w-7 max-[359px]:hidden rotate-12 [animation-delay:-1s] sm:top-44 sm:right-[11%] sm:w-11 lg:top-48 lg:right-[13%] lg:w-[50px]" />
      </div>

      <div className="relative container mx-auto px-4 pt-14 pb-20 text-center sm:pt-20">
        <div aria-live="polite">
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl lg:text-7xl">
            Everything for{" "}
            <span className="relative isolate mx-auto block w-fit text-brand-tertiary">
              <span aria-hidden="true" className="absolute inset-x-0 bottom-[0.06em] -z-10 h-[0.32em] rounded-full bg-sunshine-200 dark:bg-sunshine-400/20" />
              {picked.headline}
            </span>
          </h1>
          {/* Room for the longest line on a phone, so the buttons under it stay put. */}
          <p className="mx-auto mt-6 min-h-[2lh] max-w-3xl text-lg text-balance text-tertiary max-[359px]:min-h-[3lh] sm:min-h-0">{picked.line}</p>
        </div>

        <div role="group" aria-label="What are you celebrating?" className="mt-8 flex flex-wrap justify-center gap-2.5">
          {OCCASIONS.map(({ id, name, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === picked.id}
              onClick={() => pick(id)}
              className={cx(
                "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-semibold outline-focus-ring transition duration-100 ease-linear focus-visible:outline-2 focus-visible:outline-offset-2 sm:text-base",
                id === picked.id ? "border-transparent bg-brand-solid text-primary_on-brand" : "border-primary bg-primary text-secondary hover:bg-primary_hover",
              )}
            >
              <Icon aria-hidden="true" className="size-4" />
              {name}
            </button>
          ))}
        </div>

        {/* The stage is a fixed size, 360px wide on a phone and 1120px from md
            up, and scales down where that doesn't fit. Its height fits the
            tallest set, so picking another moves nothing below. */}
        <div aria-hidden="true" className="relative mt-5 h-[632px] md:mt-6 md:h-[547px] lg:h-[722px] xl:h-[760px]">
          <div className="absolute top-0 left-1/2 isolate h-full w-[360px] origin-top -translate-x-1/2 text-left max-[359px]:scale-[.88] md:w-[1120px] md:scale-[.72] lg:scale-95 xl:scale-100">
            <FlightPath path={PHONE_PATH} atEnd={flyerAtEnd} className="md:hidden" flyerClassName="w-14" />
            <FlightPath path={WIDE_PATH} atEnd={flyerAtEnd} className="max-md:hidden" flyerClassName="w-28" />
            {picked.stops.map((stop, i) => {
              const { place, tilt, float } = PLACES[i];
              return (
                <div
                  key={stop.shot}
                  style={{ animationDelay: `${i * 90}ms` }}
                  className={cx(
                    "group absolute w-80 origin-top-left fill-mode-backwards hover:z-30 motion-safe:animate-in motion-safe:duration-500 motion-safe:fade-in motion-safe:slide-in-from-bottom-6",
                    place,
                  )}
                >
                  {/* The middle picture covers the start of the right one, so its label starts further in. */}
                  <StopLabel stop={stop} className={i === 2 ? "pl-14" : undefined} />
                  <div className={float}>
                    <div className={cx("transition duration-300 ease-out motion-safe:group-hover:-translate-y-2", tilt)}>
                      <Shot id={stop.shot} className={i === 1 ? "shadow-[0_24px_56px_rgba(35,27,24,0.2)]" : undefined} />
                    </div>
                  </div>
                </div>
              );
            })}
            <img src="/hero/heart-red.svg" alt="" className="landing-sway absolute top-[262px] left-1 z-30 w-10 -rotate-12 md:top-[640px] md:left-[340px] md:w-16" />
            <img src="/hero/star-teal-right.svg" alt="" className="landing-sway absolute top-[326px] left-[302px] z-30 w-11 rotate-12 [animation-delay:-2.5s] md:top-[620px] md:left-[722px] md:w-14" />
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
          {signedIn ? (
            <DashboardButton />
          ) : (
            <Button size="lg" asChild>
              <Link href="/signup">{picked.cta}</Link>
            </Button>
          )}
          <Button size="lg" variant="outline" asChild>
            <Link href={picked.example}>See an example</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
