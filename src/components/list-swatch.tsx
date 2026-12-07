"use client";

import { Check } from "lucide-react";
import { eventIconComponent } from "@/lib/event-icons";
import { HEADER_BAND, HEADER_INK, listHeaderVars } from "@/lib/list-header-style";
import { listHeader } from "@/lib/list-headers";
import type { ListLook } from "@/lib/list-look";
import { cx } from "@/lib/utils/cx";

// How a list shows where someone picks one: a small square of its header
// (ListSwatch), for menus and dropdowns, or a card with a strip of its header
// on top (ListPickCard), for a form with room. Both draw the list's photo
// instead, when it has one, as its card on Home does. Their data is a
// ListLook (src/lib/list-look.ts).

const SWATCH_SIZES = {
  sm: { box: "size-8 rounded-md", icon: "size-4" },
  md: { box: "size-10 rounded-lg", icon: "size-5" },
};

/** A small square of a list's header, with the icon for its kind, or its photo. */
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
  const Icon = eventIconComponent(look?.icon ?? "gift");
  return (
    <span
      aria-hidden="true"
      className={cx(
        "relative flex shrink-0 items-center justify-center overflow-hidden ring-1 ring-black/5 ring-inset dark:ring-white/10",
        sizes.box,
        !look?.photoUrl && HEADER_BAND,
        className,
      )}
      style={look?.photoUrl ? undefined : listHeaderVars(listHeader(look?.header), 0.5)}
    >
      {look?.photoUrl ? (
        <img src={look.photoUrl} alt="" className="absolute inset-0 size-full object-cover" />
      ) : (
        <Icon className={cx(sizes.icon, HEADER_INK)} />
      )}
    </span>
  );
}

/**
 * A piece of a list's header for the left end of a link to it, such as a
 * list linked on an invitation: its pattern, with the icon for its kind in a
 * white circle, or its photo. It fills the height of the link.
 */
export function ListBand({ look, className }: { look?: ListLook | null; className?: string }) {
  const Icon = eventIconComponent(look?.icon ?? "gift");
  return (
    <span
      aria-hidden="true"
      className={cx("relative flex w-16 shrink-0 items-center justify-center overflow-hidden max-sm:w-12", !look?.photoUrl && HEADER_BAND, className)}
      style={look?.photoUrl ? undefined : listHeaderVars(listHeader(look?.header), 0.75)}
    >
      {look?.photoUrl ? (
        <img src={look.photoUrl} alt="" className="absolute inset-0 size-full object-cover" />
      ) : (
        <span className="flex size-8 items-center justify-center rounded-full bg-primary shadow-xs">
          <Icon className={cx("size-4", HEADER_INK)} />
        </span>
      )}
    </span>
  );
}

/**
 * A list as a card to pick, for a form with room for a few: a strip of its
 * header, its title and its kind. A check marks the one picked.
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
  const Icon = eventIconComponent(look?.icon ?? "gift");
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
        className={cx("relative block h-16 overflow-hidden", !look?.photoUrl && HEADER_BAND)}
        style={look?.photoUrl ? undefined : listHeaderVars(listHeader(look?.header))}
      >
        {look?.photoUrl ? (
          <img src={look.photoUrl} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          <span className="absolute bottom-2 left-3 flex size-9 items-center justify-center rounded-full bg-primary">
            <Icon className={cx("size-[18px]", HEADER_INK)} />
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
