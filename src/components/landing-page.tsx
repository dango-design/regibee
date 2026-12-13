import Link from "next/link";
import { ClipboardList, Gift, Heart, Users } from "lucide-react";
import { DashboardButton } from "@/components/dashboard-button";
import { LandingHero } from "@/components/landing-hero";
import { LandingClosing } from "@/components/landing-decor";
import { PicturePair } from "@/components/landing-stage";
import { OccasionLinks } from "@/components/occasion-landing";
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
              <h2 className="text-3xl font-bold text-balance sm:text-4xl">Keep track of guests, gifts and sign-ups</h2>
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
            <PicturePair shots={["friend", "giftIdeas"]} className="max-lg:order-last" />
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

        <LandingClosing>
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
        </LandingClosing>
      </main>

      <SiteFooter />
    </div>
  );
}
