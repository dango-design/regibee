import Link from "next/link";
import { OCCASION_PAGES } from "@/lib/occasion-pages";
import { cx } from "@/lib/utils/cx";

const linkClass = "font-medium text-brand-tertiary hover:underline";

/**
 * The footer on the home page, the occasion pages, the privacy policy and the
 * terms. Its links to the occasion pages help search engines find them.
 */
export function SiteFooter() {
  return (
    <footer className="border-t py-8">
      <nav aria-label="Footer" className="container mx-auto px-4 text-center text-sm text-tertiary">
        <ul className="flex flex-wrap justify-center gap-x-4 gap-y-2">
          {OCCASION_PAGES.map((page) => (
            <li key={page.path}>
              <Link href={page.path} className={linkClass}>
                {page.label}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/privacy" className={linkClass}>
              Privacy policy
            </Link>
          </li>
          <li>
            <Link href="/terms" className={linkClass}>
              Terms of use
            </Link>
          </li>
        </ul>
        <p className="mt-3">&copy; {new Date().getFullYear()} Regibee. All rights reserved.</p>
      </nav>
    </footer>
  );
}

/**
 * The footer on pages guests open from a shared link: registries, events and
 * profiles. Guests give their name and email there, so it links the privacy
 * policy too. `solid` gives it a background of its own, to read over a
 * picture behind the page.
 */
export function PoweredByFooter({
  solid = false,
  report,
}: {
  solid?: boolean;
  /** "Report", in quiet gray, for an invitation or a list (ReportLink). */
  report?: React.ReactNode;
}) {
  return (
    <footer className={cx("mt-8 border-t py-6", solid && "border-secondary bg-primary/90")}>
      <div className="container mx-auto px-4 text-center text-sm text-tertiary">
        Powered by{" "}
        <Link href="/" className={linkClass}>
          Regibee
        </Link>
        <span aria-hidden="true"> · </span>
        <Link href="/privacy" className={linkClass}>
          Privacy
        </Link>
        {report && (
          <>
            <span aria-hidden="true"> · </span>
            {report}
          </>
        )}
      </div>
    </footer>
  );
}
