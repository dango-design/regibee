import { SiteFooter } from "@/components/site-footer";

// The layout the privacy policy and the terms share: a title and date, a short
// version, links to each section, then the sections.

export const policyLinkClass =
  "rounded-sm font-medium text-brand-tertiary underline underline-offset-4 outline-focus-ring hover:text-brand-secondary focus-visible:outline-2 focus-visible:outline-offset-2";

/**
 * The page around a policy's sections. The nav is passed in because the real
 * one is a server component, which Storybook can't render.
 */
export function PolicyPage({
  nav,
  title,
  effectiveDate,
  intro,
  short,
  sections,
  children,
}: {
  nav: React.ReactNode;
  title: string;
  effectiveDate: string;
  intro: React.ReactNode;
  /** The short version's points, as <li>s. */
  short: React.ReactNode;
  sections: readonly { id: string; title: string }[];
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      {nav}
      <main id="main-content" className="flex-1">
        <article className="container mx-auto max-w-3xl px-4 py-12 sm:py-16">
          <header>
            <h1 className="font-display text-display-sm font-semibold text-primary sm:text-display-md">{title}</h1>
            <p className="mt-3 text-sm text-tertiary">Effective {effectiveDate}</p>
            <p className="mt-6 text-lg text-secondary">{intro}</p>
          </header>

          <div className="mt-8 rounded-2xl border bg-secondary p-6">
            <h2 className="font-display text-lg font-semibold text-primary">The short version</h2>
            <PolicyList>{short}</PolicyList>
          </div>

          <nav aria-label="On this page" className="mt-10">
            <h2 className="text-sm font-semibold text-primary">On this page</h2>
            <ol className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className={policyLinkClass}>
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          {children}
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}

export function PolicySection({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-12">
      <h2 id={id} className="scroll-mt-24 font-display text-display-xs font-semibold text-primary">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function PolicyText({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 text-secondary">{children}</p>;
}

export function PolicyList({ children }: { children: React.ReactNode }) {
  return <ul className="mt-3 list-disc space-y-2 pl-5 text-secondary marker:text-quaternary">{children}</ul>;
}
