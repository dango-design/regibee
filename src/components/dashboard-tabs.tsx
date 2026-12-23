"use client";

import Link, * as nextLink from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cx } from "@/lib/utils/cx";

// Storybook swaps next/link for a mock that has no useLinkStatus, so stories
// fall back to "never pending". In the app this is Next's own hook.
const useLinkStatus: () => { pending: boolean } =
  nextLink.useLinkStatus ?? (() => ({ pending: false }));

// Guests (anonymous sessions from reserving a gift) only get Home.
// `inDemo: false` leaves a tab out of the demo (/demo), which has no page for it.
// `hasViews: true` keeps the tab current on its pages below it, like Saved's
// Gift ideas view at /dashboard/saved/ideas and Friends' Gifts view.
// The phone app's tabs are the same five (mobile/src/app/(tabs)/_layout.tsx).
// Friends is the page of people you follow; it keeps its old address.
const TABS = [
  { href: "/dashboard", label: "Home", accountOnly: false, inDemo: true, hasViews: false },
  { href: "/dashboard/lists", label: "Gift lists", accountOnly: true, inDemo: false, hasViews: false },
  { href: "/dashboard/saved", label: "Saved", accountOnly: true, inDemo: false, hasViews: true },
  { href: "/dashboard/events", label: "Events", accountOnly: true, inDemo: true, hasViews: false },
  { href: "/dashboard/following", label: "Friends", accountOnly: true, inDemo: true, hasViews: true },
];

/**
 * One tab's label. The current tab is underlined. `pending` means you clicked
 * it and its page hasn't appeared yet, so the underline pulses to show the
 * click registered.
 */
function TabLabel({ label, current, pending }: { label: string; current: boolean; pending: boolean }) {
  return (
    <>
      {label}
      {current && (
        <span
          aria-hidden="true"
          className={cx(
            // A list that scrolls clips anything below it, so on phones the
            // underline sits just above the border instead of over it.
            "absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-brand-solid max-sm:bottom-0",
            pending && "animate-pulse",
          )}
        />
      )}
    </>
  );
}

// useLinkStatus only works inside a <Link>, so it lives in a child component.
function TabStatus({ label, current }: { label: string; current: boolean }) {
  const { pending } = useLinkStatus();
  return <TabLabel label={label} current={current} pending={pending} />;
}

/**
 * The New button for a tab, or null for a tab without one. Home and Gift
 * lists open "Start something new", and Events opens it with events first.
 * The demo has no picker: its Home tab sends people to sign up, and its
 * Events tab opens the demo's event form.
 */
function newButtonFor(tabHref: string, basePath: string): { label: string; href: string } | null {
  if (tabHref === `${basePath}/dashboard` || tabHref === `${basePath}/dashboard/lists`) {
    return basePath ? { label: "New Registry", href: "/signup" } : { label: "New", href: "/dashboard/new" };
  }
  if (tabHref === `${basePath}/dashboard/events`) {
    return { label: "New", href: basePath ? `${basePath}/dashboard/events/new` : "/dashboard/new?first=events" };
  }
  return null;
}

/**
 * The Home, Gift lists, Saved, Events and Friends tabs at the top of the
 * dashboard. Each tab is its own page with its own URL and data, but the tabs
 * stay on screen while you switch. Guests have no lists of their own, can't
 * plan events and can't follow anyone, so they only get Home. The account
 * settings are in the account menu at the top right (account-menu.tsx).
 *
 * On a screen wider than a phone, the New button for Home, Gift lists and
 * Events sits at the right end of the tab row. A phone's tabs fill the row,
 * so there each page draws its own button under them (`sm:hidden`).
 */
export function DashboardTabs({
  hasAccount,
  basePath = "",
}: {
  hasAccount: boolean;
  /** Put in front of every tab's link. The demo passes "/demo". */
  basePath?: string;
}) {
  const pathname = usePathname() ?? "";

  // The tab you just clicked shows as current straight away, before the URL
  // changes. It's forgotten once the URL changes.
  const [clickedHref, setClickedHref] = useState<string | null>(null);
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setClickedHref(null);
  }
  const currentHref = clickedHref ?? pathname;
  const tabs = TABS.filter((tab) => (hasAccount || !tab.accountOnly) && (!basePath || tab.inDemo)).map((tab) => ({
    ...tab,
    href: `${basePath}${tab.href}`,
  }));

  const currentTab = tabs.find(
    (tab) => currentHref === tab.href || (tab.hasViews && currentHref.startsWith(`${tab.href}/`)),
  );
  const newButton = currentTab ? newButtonFor(currentTab.href, basePath) : null;

  return (
    // The line under the tabs runs under the button too. On phones it stays
    // on the list, which scrolls.
    <div className="container mx-auto px-4 pt-6">
      <div className="flex items-center justify-between gap-4 border-secondary sm:border-b">
      <nav aria-label="Dashboard" className="min-w-0 flex-1">
        {/* On phones the five tabs share the width by the length of their
            labels, in a smaller size and closer together, so all five fit on
            a 320px phone and "Gift lists" stays on one line. A narrower
            screen scrolls them sideways. */}
        <ul className="scrollbar-hide flex gap-2 border-secondary max-sm:overflow-x-auto max-sm:border-b sm:gap-8">
          {tabs.map((tab) => {
            const current = tab.href === currentTab?.href;
            return (
              <li key={tab.href} className="flex max-sm:flex-auto">
                <Link
                  href={tab.href}
                  onNavigate={() => setClickedHref(tab.href)}
                  aria-current={current ? "page" : undefined}
                  className={cx(
                    "relative flex min-h-12 w-full items-center justify-center font-display text-[15px] font-semibold max-[359px]:text-sm whitespace-nowrap outline-focus-ring sm:text-lg transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 sm:justify-start",
                    current ? "text-primary" : "text-tertiary hover:text-primary",
                  )}
                >
                  <TabStatus label={tab.label} current={current} />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {newButton && (
        <Button asChild className="max-sm:hidden">
          <Link href={newButton.href}>
            <span className="inline-flex items-center gap-1.5">
              <Plus className="h-4 w-4 shrink-0" />
              {newButton.label}
            </span>
          </Link>
        </Button>
      )}
      </div>
    </div>
  );
}
