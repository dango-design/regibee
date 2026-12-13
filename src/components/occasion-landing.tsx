import Link from "next/link";
import {
  ArrowRight,
  Baby,
  Cake,
  CalendarClock,
  EyeOff,
  Gift,
  HandCoins,
  Heart,
  Link2,
  ListChecks,
  Mail,
  MessageCircle,
  Palette,
  PiggyBank,
  Shuffle,
  TreePine,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  HeadlineStickers,
  LandingClosing,
  LandingMotion,
  LOW_MIDDLE,
  MarkedWords,
  PicturePair,
  PictureStage,
  TALL_MIDDLE,
  TINT_ICONS,
  TINT_SHADING,
  type LandingTint,
  type Stop,
} from "@/components/landing-stage";
import type { ShotId } from "@/components/product-shots";
import { SiteFooter } from "@/components/site-footer";
import { Button } from "@/components/ui/button";
import { OCCASION_PAGES, type OccasionPage, type OccasionPageIcon, type OccasionPath } from "@/lib/occasion-pages";
import { cx } from "@/lib/utils/cx";

const ICONS: Record<OccasionPageIcon, LucideIcon> = {
  baby: Baby,
  cake: Cake,
  calendar: CalendarClock,
  checklist: ListChecks,
  "eye-off": EyeOff,
  gift: Gift,
  heart: Heart,
  link: Link2,
  mail: Mail,
  message: MessageCircle,
  palette: Palette,
  "piggy-bank": PiggyBank,
  shuffle: Shuffle,
  users: Users,
};

/** Each page's three pictures under the headline, and the pair beside "together". */
const PICTURES: Record<OccasionPath, { arrangement: typeof TALL_MIDDLE; stops: [Stop, Stop, Stop]; together: [ShotId, ShotId] }> = {
  "/baby-registry": {
    arrangement: TALL_MIDDLE,
    stops: [
      { label: "The big gift", icon: HandCoins, shot: "groupGift" },
      { label: "The registry", icon: Gift, shot: "baby" },
      { label: "The checklist", icon: ListChecks, shot: "checklist" },
    ],
    together: ["showerGuests", "babyShower"],
  },
  "/wishlist": {
    arrangement: TALL_MIDDLE,
    stops: [
      { label: "Sizes and likes", icon: Heart, shot: "friend" },
      { label: "For a birthday", icon: Cake, shot: "birthday" },
      { label: "For Christmas", icon: TreePine, shot: "child" },
    ],
    together: ["birthdayGuests", "birthdayParty"],
  },
  "/invitations": {
    arrangement: LOW_MIDDLE,
    stops: [
      { label: "For a birthday", icon: Cake, shot: "birthdayParty" },
      { label: "For a shower", icon: Heart, shot: "shower" },
      { label: "The guest list", icon: Users, shot: "weddingGuests" },
    ],
    together: ["potluckSignup", "jordan"],
  },
  "/gift-exchange": {
    arrangement: LOW_MIDDLE,
    stops: [
      { label: "The draw", icon: Shuffle, shot: "nameDraw" },
      { label: "Who you got", icon: Gift, shot: "secretSanta" },
      { label: "Their wishlist", icon: Heart, shot: "jordan" },
    ],
    together: ["christmasSignup", "party"],
  },
};

// The round icons take these in turn, as on the home page. A page's own tint comes first.
const TINTS: LandingTint[] = ["blush", "sunshine", "mint", "teal"];

/**
 * Cards that link to the occasion pages. The home page shows all of them, and
 * each occasion page shows the others.
 */
export function OccasionLinks({ pages, className = "" }: { pages: OccasionPage[]; className?: string }) {
  return (
    <ul className={`mx-auto grid max-w-5xl gap-4 sm:grid-cols-2 ${pages.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"} ${className}`}>
      {pages.map((page) => (
        <li key={page.path}>
          <Link
            href={page.path}
            className="flex h-full items-center justify-between gap-3 rounded-2xl border bg-primary p-5 font-display font-semibold outline-focus-ring hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {page.title}
            <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-brand-tertiary" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * One of the public pages about a kind of list or event, such as
 * /baby-registry. The words are in src/lib/occasion-pages.ts, and the parts it
 * shares with the home page are in landing-stage.tsx. The nav is passed in, as
 * on the home page, since the real one is a server component.
 */
export function OccasionLanding({ page, nav }: { page: OccasionPage; nav: React.ReactNode }) {
  const others = OCCASION_PAGES.filter((p) => p.path !== page.path);
  const { arrangement, stops, together } = PICTURES[page.path];
  const firstTint = TINTS.indexOf(page.tint);
  const tintAt = (i: number) => TINT_ICONS[TINTS[(firstTint + i) % TINTS.length]];
  return (
    <div className="flex min-h-screen flex-col">
      {nav}
      <main id="main-content" className="flex-1">
        <section className={cx("relative overflow-hidden bg-linear-to-b from-70% to-transparent", TINT_SHADING[page.tint])}>
          <LandingMotion />
          <HeadlineStickers longHeadline />
          <div className="relative container mx-auto px-4 pt-14 pb-16 text-center sm:pt-20">
            {/* Narrow enough to stay clear of the hearts and stars beside it. */}
            <h1 className="mx-auto max-w-75 text-4xl font-bold tracking-tight text-balance sm:max-w-[min(56rem,100vw-9rem)] sm:text-5xl lg:text-6xl">
              {page.headline[0]} <MarkedWords>{page.headline[1]}</MarkedWords>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-balance sm:px-8 text-tertiary">{page.intro}</p>
            <div className="mt-8 flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
              <Button size="lg" asChild>
                <Link href="/signup">{page.cta}</Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href={page.demo.href}>{page.demo.label}</Link>
              </Button>
            </div>
            <p className="mt-4 text-sm text-tertiary">Free. Guests don&apos;t need an account.</p>
            <PictureStage stops={stops} arrangement={arrangement} tint={page.tint} className="mt-6" />
          </div>
        </section>

        <section className="border-t bg-secondary py-20 sm:py-24">
          <div className="container mx-auto max-w-6xl px-4">
            {/* Each sentence on a line of its own. */}
            <h2 className="text-center text-3xl font-bold sm:text-4xl">
              <span className="block text-balance">{page.promise[0]}</span> <span className="block text-balance">{page.promise[1]}</span>
            </h2>
            <div className="mt-14 grid grid-cols-1 gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {page.features.map((feature, i) => {
                const Icon = ICONS[feature.icon];
                return (
                  // On a phone the icon is beside the words, so six of them aren't a long scroll.
                  <div key={feature.title} className="flex gap-4 sm:block">
                    <span className={cx("flex size-12 shrink-0 items-center justify-center rounded-full", tintAt(i))}>
                      <Icon aria-hidden="true" className="size-5.5" />
                    </span>
                    <div className="sm:mt-4">
                      <h3 className="font-display text-xl font-semibold">{feature.title}</h3>
                      <p className="mt-1.5 text-tertiary">{feature.text}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="overflow-hidden border-t py-20 sm:py-24">
          <div className="container mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
            <div>
              <h2 className="text-3xl font-bold text-balance sm:text-4xl">{page.together.title}</h2>
              <p className="mt-4 text-lg text-tertiary">{page.together.text}</p>
              <Button size="lg" variant="outline" className="mt-8" asChild>
                <Link href={page.together.link.href}>{page.together.link.label}</Link>
              </Button>
            </div>
            <PicturePair shots={together} />
          </div>
        </section>

        <section className="border-t bg-secondary py-20 sm:py-24">
          <div className="container mx-auto px-4">
            <h2 className="text-center text-3xl font-bold sm:text-4xl">How it works</h2>
            <ol className="mx-auto mt-12 grid max-w-4xl grid-cols-1 gap-8 md:grid-cols-3">
              {page.steps.map((step, i) => (
                <li key={step} className="text-center">
                  <span className={cx("mx-auto flex size-14 items-center justify-center rounded-full font-display text-2xl font-bold", tintAt(i))}>{i + 1}</span>
                  <p className="mx-auto mt-4 max-w-72 text-balance text-secondary">{step}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="border-t py-20 sm:py-24">
          <div className="container mx-auto px-4">
            <h2 className="text-center text-3xl font-bold sm:text-4xl">More from Regibee</h2>
            <OccasionLinks pages={others} className="mt-12" />
          </div>
        </section>

        <LandingClosing>
          <h2 className="mt-5 text-3xl font-bold sm:text-5xl">{page.closing}</h2>
          <Button size="lg" className="mt-8" asChild>
            <Link href="/signup">{page.cta}</Link>
          </Button>
        </LandingClosing>
      </main>

      <SiteFooter />
    </div>
  );
}
