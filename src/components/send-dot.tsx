import type { SendCell } from "@/lib/guest-table";
import { cx } from "@/lib/utils/cx";

/** The dot for how one email went for a guest: the further it got, the stronger. A bounce stands out. */
export const CELL_DOTS: Record<Exclude<SendCell, null>, string> = {
  opened: "bg-fg-brand-secondary",
  delivered: "bg-utility-brand-200",
  sent: "ring-1 ring-inset ring-fg-quaternary",
  bounced: "bg-error-solid rounded-[3px]",
  skipped: "border border-dashed border-fg-quaternary",
  scheduled: "ring-2 ring-inset ring-fg-brand-secondary",
};

export function Dot({ className }: { className: string }) {
  return <span aria-hidden="true" className={cx("inline-block size-2.5 shrink-0 rounded-full", className)} />;
}
