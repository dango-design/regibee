import { ArrowDownLeft, ArrowUpRight } from "lucide-react";

/** Which way a gift went: in for one that came to the viewer, out for one they gave. Words always say it too. */
export function WayArrow({ way, className = "size-4" }: { way: "in" | "out"; className?: string }) {
  return way === "in" ? (
    <ArrowDownLeft aria-hidden="true" className={`${className} shrink-0 text-mint-700 dark:text-mint-300`} />
  ) : (
    <ArrowUpRight aria-hidden="true" className={`${className} shrink-0 text-brand-tertiary`} />
  );
}
