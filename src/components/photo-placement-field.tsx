"use client";

import { useId } from "react";
import { PHOTO_PLACEMENTS, type PhotoPlacement } from "@/lib/event-design";
import { cx } from "@/lib/utils/cx";

// Where the host's photo goes on the invitation (photo_placement in
// src/lib/event-design.ts): on top, behind it all, or in a frame on the
// cover. Three choices, each with a small picture of an invitation that
// shows where the photo sits. The invitation designer shows it
// once the host has a photo.

const chip =
  "cursor-pointer rounded-xl ring-1 transition outline-none focus-visible:ring-2 focus-visible:ring-brand-solid";

/** The host's photo in a small picture, or a stand-in when there isn't one yet. */
function Photo({ src, className }: { src: string | null; className?: string }) {
  if (!src) {
    return <span className={cx("block bg-linear-to-br from-sunshine-200 via-blush-300 to-mint-400", className)} />;
  }
  // eslint-disable-next-line @next/next/no-img-element -- the host's own upload, shown small
  return <img src={src} alt="" className={cx("block object-cover", className)} />;
}

/** Two gray lines, standing in for the sections. */
function Lines({ light = false }: { light?: boolean }) {
  return (
    <span className={cx("flex flex-col gap-1 rounded-sm p-1", light ? "bg-white/90 dark:bg-gray-900/90" : "")}>
      <span className="block h-1 w-4/5 rounded-full bg-quaternary" />
      <span className="block h-1 w-3/5 rounded-full bg-quaternary" />
    </span>
  );
}

/** A small invitation with the photo where this choice puts it. */
function PlacementPicture({ placement, picture }: { placement: PhotoPlacement; picture: string | null }) {
  const frame = "relative flex h-16 w-12 shrink-0 flex-col overflow-hidden rounded-md bg-primary ring-1 ring-secondary";
  if (placement === "behind") {
    return (
      <span aria-hidden="true" className={frame}>
        <Photo src={picture} className="absolute inset-0 size-full" />
        <span className="absolute inset-0 bg-black/25" />
        <span className="relative flex flex-1 flex-col gap-1 p-1.5">
          <span className="mx-auto block h-1 w-3/4 rounded-full bg-white" />
          <span className="mx-auto block h-0.5 w-1/2 rounded-full bg-white/90" />
          <span className="mt-auto">
            <Lines light />
          </span>
        </span>
      </span>
    );
  }
  if (placement === "frame") {
    return (
      <span aria-hidden="true" className={frame}>
        <span className="flex h-8 shrink-0 flex-col items-center justify-center gap-0.5 bg-brand-secondary">
          <span className="rounded-full bg-primary p-px">
            <Photo src={picture} className="size-4 rounded-full" />
          </span>
          <span className="block h-0.5 w-1/2 rounded-full bg-fg-secondary/60" />
        </span>
        <span className="p-0.5">
          <Lines />
        </span>
      </span>
    );
  }
  return (
    <span aria-hidden="true" className={frame}>
      <Photo src={picture} className="h-8 w-full shrink-0" />
      <span className="p-0.5">
        <span className="mx-1 mt-0.5 block h-1 w-1/2 rounded-full bg-fg-secondary/60" />
        <Lines />
      </span>
    </span>
  );
}

export function PhotoPlacementField({
  value,
  onChange,
  picture,
  label = "Photo",
}: {
  value: PhotoPlacement;
  onChange: (placement: PhotoPlacement) => void;
  /** The host's photo, for the small pictures. */
  picture: string | null;
  label?: string;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-2">
      <p id={id} className="text-sm font-medium text-secondary">
        {label}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {PHOTO_PLACEMENTS.map((placement) => {
          const selected = value === placement.id;
          return (
            <button
              key={placement.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(placement.id)}
              className={cx(
                chip,
                "flex flex-col items-center gap-2 px-2 py-3 text-sm font-medium",
                selected ? "bg-brand-primary text-primary ring-2 ring-brand-solid" : "text-secondary ring-secondary hover:ring-primary",
              )}
            >
              <PlacementPicture placement={placement.id} picture={picture} />
              {placement.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
