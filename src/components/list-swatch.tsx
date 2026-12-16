"use client";

import { Check } from "lucide-react";
import { listFill } from "@/components/list-cover-fill";
import type { ListLook } from "@/lib/list-look";
import { cx } from "@/lib/utils/cx";

// How a list shows where someone picks one: a small square of its design or
// header (ListSwatch), for menus and dropdowns, or a card with a strip of it
// on top (ListPickCard), for a form with room. Both draw the list's photo
// instead, when it has one, as its card on Home does (listFill). Their data
// is a ListLook (src/lib/list-look.ts).

const SWATCH_SIZES = {
  sm: { box: "size-8 rounded-md", icon: "size-4" },
  md: { box: "size-10 rounded-lg", icon: "size-5" },
};

/** A small square of a list's design or header, with the icon for its kind, or its photo. */
export function ListSwatch({
  look,
  size = "md",
  className,
}: {
  /** Null for a list the loader sent no look for: the default band. */
  look?: ListLook | null;
  size?: keyof typeof SWATCH_SIZES;
  className?: string;
}) {
  const sizes = SWATCH_SIZES[size];
  const fill = listFill(look, { scale: 0.5, small: true });
  return (
    <span
      aria-hidden="true"
      className={cx(
        "relative flex shrink-0 items-center justify-center overflow-hidden ring-1 ring-black/5 ring-inset dark:ring-white/10",
        sizes.box,
        fill.className,
        className,
      )}
      style={fill.style}
    >
      {fill.layer}
      {fill.Icon && <fill.Icon className={cx("relative", sizes.icon, fill.ink)} />}
    </span>
  );
}

/**
 * A piece of a list's design or header for the left end of a link to it, such as a
 * list linked on an invitation: its pattern, with the icon for its kind in a
 * white circle, or its photo. It fills the height of the link.
 */
export function ListBand({ look, className }: { look?: ListLook | null; className?: string }) {
  const fill = listFill(look, { scale: 0.75, small: true });
  return (
    <span
      aria-hidden="true"
      className={cx("relative flex w-16 shrink-0 items-center justify-center overflow-hidden max-sm:w-12", fill.className, className)}
      style={fill.style}
    >
      {fill.layer}
      {fill.Icon && (
        <span className="relative flex size-8 items-center justify-center rounded-full bg-primary shadow-xs">
          <fill.Icon className={cx("size-4", fill.ink)} />
        </span>
      )}
    </span>
  );
}

/**
 * A list as a card to pick, for a form with room for a few: a strip of its
 * design or header, its title and its kind. A check marks the one picked.
 */
export function ListPickCard({
  title,
  look,
  selected,
  onSelect,
}: {
  title: string;
  look?: ListLook | null;
  selected: boolean;
  onSelect: () => void;
}) {
  const fill = listFill(look, { small: true });
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cx(
        "relative flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-primary text-left transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid",
        selected ? "border-brand-solid ring-1 ring-brand-solid" : "border-secondary hover:border-primary",
      )}
    >
      <span
        aria-hidden="true"
        className={cx("relative block h-16 overflow-hidden", fill.className)}
        style={fill.style}
      >
        {fill.layer}
        {fill.Icon && (
          <span className="absolute bottom-2 left-3 flex size-9 items-center justify-center rounded-full bg-primary">
            <fill.Icon className={cx("size-[18px]", fill.ink)} />
          </span>
        )}
      </span>
      {selected && (
        <span
          aria-hidden="true"
          className="absolute top-2 right-2 flex size-6 items-center justify-center rounded-full bg-brand-solid text-primary_on-brand"
        >
          <Check className="size-3.5" strokeWidth={3} />
        </span>
      )}
      <span className="flex min-w-0 flex-col gap-0.5 px-3 pt-2.5 pb-3">
        <span className="truncate font-medium text-primary">{title}</span>
        {look && <span className="truncate text-sm text-tertiary">{look.kind}</span>}
      </span>
    </button>
  );
}
