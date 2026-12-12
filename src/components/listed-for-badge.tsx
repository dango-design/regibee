"use client";

import { AUDIENCE_ICONS } from "@/components/audience-button";
import { audienceIcon } from "@/lib/audience-icons";
import { LISTED_FOR_LABELS, type ListedFor } from "@/lib/registry-listing";
import { cx } from "@/lib/utils/cx";

/**
 * Who a list that isn't for everyone shows to: "Friends", "Followers" or
 * "Your group". Profiles are drawn on the server, which can't read
 * AUDIENCE_ICONS from its client file, so this is a client component.
 */
export function ListedForBadge({ listedFor, className }: { listedFor: ListedFor; className?: string }) {
  // Two people also marks a group, which isn't one of the audience choices.
  const Icon = AUDIENCE_ICONS[listedFor === "group" ? "users" : audienceIcon(listedFor)];
  return (
    <span
      className={cx(
        "inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-secondary",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3" />
      <span className="sr-only">Shown to: </span>
      {LISTED_FOR_LABELS[listedFor]}
    </span>
  );
}
