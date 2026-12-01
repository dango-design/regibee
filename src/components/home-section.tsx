import Link from "next/link";
import type { ReactNode } from "react";

/**
 * One section of Home or the Gift lists tab: a heading, maybe a link to see more,
 * and what's under it. Home is a stack of these, so it can show whatever
 * matters most to the person right now (dashboard-home.tsx). A new kind of
 * update is one more of these.
 * The phone app's home screen has the same parts (mobile/src/components/home).
 */
export function HomeSection({
  id,
  title,
  more,
  action,
  className,
  children,
}: {
  /** Names the section for screen readers, as `${id}-heading`. */
  id: string;
  title: string;
  /** A link at the heading's right, like "All events". */
  more?: { title: string; href: string };
  /** A button at the heading's right instead, like Reorder. */
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-heading`} className={className}>
      <div className="flex items-baseline justify-between gap-4 px-1">
        {/* tracking-normal: the base h2 style tightens letter spacing. */}
        <h2 id={`${id}-heading`} className="font-display text-xl font-bold tracking-normal">
          {title}
        </h2>
        {more && (
          <Link href={more.href} className="text-sm font-semibold text-brand-tertiary hover:underline">
            {more.title}
          </Link>
        )}
        {action}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}
