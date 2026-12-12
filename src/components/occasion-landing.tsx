import Link from "next/link";
import {
  ArrowRight,
  Baby,
  Cake,
  CalendarClock,
  EyeOff,
  Gift,
  Heart,
  Link2,
  ListChecks,
  Mail,
  MessageCircle,
  Palette,
  PiggyBank,
  Shuffle,
  Users,
  type LucideIcon,
} from "lucide-react";
import { ProductShot } from "@/components/product-shots";
import { SiteFooter } from "@/components/site-footer";
import { Button } from "@/components/ui/button";
import { OCCASION_PAGES, type OccasionPage, type OccasionPageIcon } from "@/lib/occasion-pages";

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

// The same tints as the occasion pills on the home page.
const TINTS: Record<OccasionPage["tint"], string> = {
  blush: "bg-blush-100 text-blush-700 dark:bg-blush-300/15 dark:text-blush-200",
  sunshine: "bg-sunshine-100 text-sunshine-900 dark:bg-sunshine-400/15 dark:text-sunshine-200",
  mint: "bg-mint-100 text-mint-800 dark:bg-mint-500/15 dark:text-mint-300",
  teal: "bg-brand-secondary text-brand-secondary",
};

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
 * /baby-registry. The words are in src/lib/occasion-pages.ts. The nav is passed
 * in, as on the home page, since the real one is a server component.
 */
export function OccasionLanding({ page, nav }: { page: OccasionPage; nav: React.ReactNode }) {
  const others = OCCASION_PAGES.filter((p) => p.path !== page.path);
  return (
    <div className="flex min-h-screen flex-col">
      {nav}
      <main id="main-content" className="flex-1">
        {/* The words and a picture of the thing, side by side from lg up. */}
        <section className="container mx-auto px-4 py-16 sm:py-20">
          <div className="mx-auto grid max-w-5xl items-center gap-12 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div className="text-center lg:text-left">
              <span className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${TINTS[page.tint]}`}>
                {page.label}
              </span>
              <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-bold tracking-tight text-balance sm:text-5xl lg:mx-0">
                {page.headline}
              </h1>
              <p className="mx-auto mt-6 max-w-2xl text-lg text-tertiary lg:mx-0">{page.intro}</p>
              <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row sm:justify-center lg:justify-start">
                <Button size="lg" asChild>
                  <Link href="/signup">{page.cta}</Link>
                </Button>
                <Button size="lg" variant="outline" asChild>
                  <Link href={page.demo.href}>{page.demo.label}</Link>
                </Button>
              </div>
              <p className="mt-4 text-sm text-tertiary">Free. Guests don&apos;t need an account.</p>
            </div>
            <ProductShot id={page.shot} />
          </div>
        </section>

        <section className="border-t bg-secondary py-20">
          <div className="container mx-auto px-4">
            <h2 className="text-center text-3xl font-bold">What you get</h2>
            <div className="mx-auto mt-12 grid max-w-5xl gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {page.features.map((feature) => {
                const Icon = ICONS[feature.icon];
                return (
                  <div key={feature.title} className="rounded-2xl border bg-primary p-6">
                    <span className={`inline-flex h-10 w-10 items-center justify-center rounded-full ${TINTS[page.tint]}`}>
                      <Icon aria-hidden="true" className="h-5 w-5" />
                    </span>
                    <h3 className="mt-4 font-display font-semibold">{feature.title}</h3>
                    <p className="mt-2 text-sm text-tertiary">{feature.text}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="py-20">
          <div className="container mx-auto px-4">
            <h2 className="text-center text-3xl font-bold">How it works</h2>
            <ol className="mx-auto mt-12 grid max-w-4xl gap-8 md:grid-cols-3">
              {page.steps.map((step, i) => (
                <li key={step} className="text-center">
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-solid font-display text-lg font-semibold text-primary_on-brand">
                    {i + 1}
                  </span>
                  <p className="mt-4 text-secondary">{step}</p>
                </li>
              ))}
            </ol>
            <div className="mt-12 text-center">
              <Button size="lg" asChild>
                <Link href="/signup">{page.cta}</Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="border-t bg-secondary py-16">
          <div className="container mx-auto px-4">
            <h2 className="text-center text-2xl font-bold">More from Regibee</h2>
            <OccasionLinks pages={others} className="mt-8" />
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
