import Link from "next/link";
import { ClipboardList, Gift, Heart, Users } from "lucide-react";
import { DashboardButton } from "@/components/dashboard-button";
import { LandingHero } from "@/components/landing-hero";
import { OccasionLinks } from "@/components/occasion-landing";
import { Shot } from "@/components/product-shots";
import { SiteFooter } from "@/components/site-footer";
import { Button } from "@/components/ui/button";
import { OCCASION_PAGES } from "@/lib/occasion-pages";

const KEEPS_TRACK = [
  {
    icon: Users,
    tint: "bg-mint-100 text-mint-800 dark:bg-mint-500/15 dark:text-mint-300",
    title: "Who's coming",
    text: "RSVPs, plus-ones, meals and a waitlist when it's full.",
  },
  {
    icon: Gift,
    tint: "bg-blush-100 text-blush-700 dark:bg-blush-300/15 dark:text-blush-200",
    title: "What they're giving",
    text: "Gifts from any store. Guests reserve one, so nothing comes twice.",
  },
  {
    icon: ClipboardList,
    tint: "bg-sunshine-100 text-sunshine-900 dark:bg-sunshine-400/15 dark:text-sunshine-200",
    title: "Who's bringing what",
    text: "A sign-up sheet for food, chairs and helping hands.",
  },
  {
    icon: Heart,
    tint: "bg-brand-secondary text-brand-secondary",
    title: "Who to thank",
    text: "A list of who gave what, a few days after.",
  },
];

// The nav is passed in because the real one is a server component, which
// Storybook can't render; stories pass the presentational NavBar instead.
// Signed-in people already have an account, so they get a Dashboard button in
// the nav and one at the end of the page, and no sign-up ones. The demos stay,
// for showing someone how Regibee works.
export function LandingPage({ signedIn, nav }: { signedIn: boolean; nav: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      {nav}
      <main id="main-content" className="flex-1">
        <LandingHero signedIn={signedIn} />

        <section className="border-t bg-secondary py-20 sm:py-24">
          <div className="container mx-auto grid max-w-6xl grid-cols-1 gap-12 px-4 lg:grid-cols-[1fr_1.6fr] lg:gap-16">
            <div>
              <h2 className="text-3xl font-bold text-balance sm:text-4xl">You throw the party. Regibee keeps track.</h2>
              <Button size="lg" variant="outline" className="mt-8" asChild>
                <Link href="/demo/dashboard">See the host&apos;s side</Link>
              </Button>
            </div>
            <div className="grid gap-x-10 gap-y-10 sm:grid-cols-2">
              {KEEPS_TRACK.map(({ icon: Icon, tint, title, text }) => (
                <div key={title}>
                  <span className={`flex size-12 items-center justify-center rounded-full ${tint}`}>
                    <Icon aria-hidden="true" className="size-5.5" />
                  </span>
                  <h3 className="mt-4 font-display text-xl font-semibold">{title}</h3>
                  <p className="mt-1.5 text-tertiary">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="overflow-hidden border-t py-20 sm:py-24">
          <div className="container mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
            {/* A phone draws the pair smaller, so both fit. The negative margins take up the room that leaves. */}
            <div aria-hidden="true" className="relative flex items-start justify-center max-lg:order-last max-sm:-my-12 max-[379px]:scale-90 max-[339px]:scale-80">
              <div className="landing-float mt-10 w-68 shrink-0 -rotate-2 max-sm:-mx-10 max-sm:scale-70">
                <Shot id="friend" />
              </div>
              <div className="landing-float relative -ml-6 w-68 shrink-0 rotate-2 [animation-duration:8.2s] max-sm:-mr-10 max-sm:-ml-17 max-sm:scale-70">
                <Shot id="giftIdeas" className="shadow-[0_24px_56px_rgba(35,27,24,0.2)]" />
              </div>
              <img src="/hero/star-teal-left.svg" alt="" className="landing-sway absolute bottom-8 left-2 w-11 -rotate-12 sm:-bottom-7 sm:left-[2%] sm:w-14" />
              <img src="/hero/heart-yellow.svg" alt="" className="landing-sway absolute top-8 right-2 w-9 rotate-12 [animation-delay:-2s] sm:-top-6 sm:right-[4%] sm:w-13" />
            </div>
            <div>
              <h2 className="text-3xl font-bold text-balance sm:text-4xl">And for the people you love, all year</h2>
              <p className="mt-4 text-lg text-tertiary">
                Follow friends and family on Regibee. You&apos;ll hear before a birthday, see what they&apos;d like, and keep your own gift ideas secret.
              </p>
              <Button size="lg" variant="outline" className="mt-8" asChild>
                <Link href={signedIn ? "/dashboard/following" : "/signup"}>Find your people</Link>
              </Button>
            </div>
          </div>
        </section>

        {/* The occasion pages. Search engines find them from here and the footer. */}
        <section className="border-t py-20 sm:py-24">
          <div className="container mx-auto px-4">
            <h2 className="text-center text-3xl font-bold sm:text-4xl">Made for every occasion</h2>
            <OccasionLinks pages={OCCASION_PAGES} className="mt-12" />
          </div>
        </section>

        <section className="relative overflow-hidden bg-mint-100 py-20 dark:bg-mint-500/10">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 mx-auto max-w-[1440px]">
            <img src="/hero/heart-yellow.svg" alt="" className="landing-sway absolute top-14 left-[8%] w-10 -rotate-12 md:top-16 md:left-[14%] md:w-[54px]" />
            <img src="/hero/heart-red.svg" alt="" className="landing-sway absolute top-24 right-[8%] w-10 rotate-12 [animation-delay:-2s] md:right-[15%] md:w-[58px]" />
            <img src="/hero/star-teal-right.svg" alt="" className="landing-sway absolute bottom-10 left-[10%] w-9 rotate-6 [animation-delay:-3s] md:left-[22%] md:w-12" />
          </div>
          <div className="relative container mx-auto px-4 text-center">
            <img src="/hero/panda.svg" alt="" aria-hidden="true" className="mx-auto h-24 w-auto" />
            {signedIn ? (
              <>
                <h2 className="mt-5 text-3xl font-bold sm:text-5xl">Pick up where you left off</h2>
                <DashboardButton className="mt-8" />
              </>
            ) : (
              <>
                <h2 className="mt-5 text-3xl font-bold sm:text-5xl">What&apos;s your next big day?</h2>
                <p className="mt-4 text-lg text-secondary">It&apos;s free, and guests don&apos;t need an account.</p>
                <Button size="lg" className="mt-8" asChild>
                  <Link href="/signup">Start planning</Link>
                </Button>
              </>
            )}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
