import Link from "next/link";
import { Eye, Pencil } from "lucide-react";
import { cx } from "@/lib/utils/cx";

/**
 * A line above a list's public page for its owner and co-managers, with a
 * link to the page where they edit it. Without it, the page looks like the
 * list can't be edited. Guests never see it.
 */
export function GuestViewBar({ registryId, className }: { registryId: string; className?: string }) {
  return (
    <div className={cx("flex items-center justify-between gap-4 text-sm", className)}>
      <p className="inline-flex items-center gap-1.5 text-tertiary">
        <Eye className="size-4 shrink-0" aria-hidden="true" />
        Guest view
      </p>
      <Link
        href={`/dashboard/registry/${registryId}`}
        className="inline-flex items-center gap-1.5 font-medium text-brand-tertiary hover:underline max-sm:min-h-11"
      >
        <Pencil className="size-4 shrink-0" aria-hidden="true" />
        Edit list
      </Link>
    </div>
  );
}
