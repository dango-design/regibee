"use client";

import { useState } from "react";
import Link from "next/link";
import { Baby, Cake, ClipboardList, CookingPot, Gem, Gift, HandCoins, Heart, Mail, TreePine, Users, type LucideIcon } from "lucide-react";
import { DashboardButton } from "@/components/dashboard-button";
import { HeadlineStickers, LandingMotion, MarkedWords, TINT_SHADING } from "@/components/landing-decor";
import { PictureStage, TALL_MIDDLE, type Stop } from "@/components/landing-stage";
import { Button } from "@/components/ui/button";
import { cx } from "@/lib/utils/cx";

// The top of the home page. Someone picks what they're celebrating, and the
// headline, the pictures and the buttons change to match.
//
// Everything named here must work today, as on the occasion pages
// (src/lib/occasion-pages.ts).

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
    <section className={cx("relative overflow-hidden bg-linear-to-b from-70% to-transparent", TINT_SHADING.blush)}>
      <LandingMotion />
      <HeadlineStickers />

      <div className="relative container mx-auto px-4 pt-14 pb-20 text-center sm:pt-20">
        <div aria-live="polite">
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl lg:text-7xl">
            Everything for{" "}
            <MarkedWords>{picked.headline}</MarkedWords>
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

        {/* The stage's height fits the tallest set, so picking another moves nothing below. */}
        <PictureStage stops={picked.stops} arrangement={TALL_MIDDLE} tint="blush" flyerAtEnd={flyerAtEnd} className="mt-5 md:mt-6" />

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
