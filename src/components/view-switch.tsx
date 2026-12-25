"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/lib/utils/cx";

/**
 * The switch between a tab's views, such as Saved's For me, Gift ideas and
 * Given. Each view is its own page. On a page below a view, like one person's
 * gifts, it isn't shown: that page has a link back.
 */
export function ViewSwitch({ label, views }: { label: string; views: { href: string; label: string }[] }) {
  const pathname = usePathname() ?? "";
  if (!views.some((view) => view.href === pathname)) return null;
  return (
    <div className="container mx-auto px-4 pt-6">
      <nav aria-label={label}>
        <ul className="inline-flex rounded-lg bg-secondary_alt p-0.5 ring-1 ring-secondary ring-inset max-sm:flex max-sm:w-full">
          {views.map((view) => {
            const current = pathname === view.href;
            return (
              <li key={view.href} className="max-sm:flex-1">
                <Link
                  href={view.href}
                  aria-current={current ? "page" : undefined}
                  className={cx(
                    "flex min-h-9 items-center justify-center rounded-md px-3 max-sm:px-1.5 text-sm font-semibold whitespace-nowrap outline-focus-ring transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2",
                    current
                      ? "bg-primary_alt text-secondary shadow-xs ring-1 ring-primary ring-inset"
                      : "text-tertiary hover:text-secondary",
                  )}
                >
                  {view.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
