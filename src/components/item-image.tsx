import type { CSSProperties, ReactNode } from "react";
import {
  GIFT_ART_CSS_COLORS,
  giftArtColors,
  giftArtFor,
  giftArtShapes,
  type GiftArtKey,
} from "@/lib/gift-art";
import { cn } from "@/lib/utils";

// A picture for an item with no photo (src/lib/gift-art.ts). The drawing's
// colors are CSS variables, set here for light and dark mode, so one copy of
// the drawing works in both.
const GIFT_ART_TILE =
  "bg-(--gift-art-paper) [--gift-art-paper:var(--ga-paper-l)] [--gift-art-ink:var(--ga-ink-l)] [--gift-art-main:var(--ga-main-l)] [--gift-art-soft:var(--ga-soft-l)] " +
  "dark:[--gift-art-paper:var(--ga-paper-d)] dark:[--gift-art-ink:var(--ga-ink-d)] dark:[--gift-art-main:var(--ga-main-d)] dark:[--gift-art-soft:var(--ga-soft-d)]";

function giftArtVars(art: GiftArtKey): CSSProperties {
  const light = giftArtColors(art, "light");
  const dark = giftArtColors(art, "dark");
  return {
    "--ga-paper-l": light.paper,
    "--ga-ink-l": light.ink,
    "--ga-main-l": light.main,
    "--ga-soft-l": light.soft,
    "--ga-paper-d": dark.paper,
    "--ga-ink-d": dark.ink,
    "--ga-main-d": dark.main,
    "--ga-soft-d": dark.soft,
  } as CSSProperties;
}

/** A gift picture on its paper, filling the box it's given. Give it a size with className. */
export function GiftArt({ art, className }: { art: GiftArtKey; className?: string }) {
  return (
    <div className={cn("flex items-center justify-center overflow-hidden", GIFT_ART_TILE, className)} style={giftArtVars(art)} aria-hidden="true">
      {/* The drawing comes from our own constants in gift-art.ts, never from what anyone typed. */}
      <svg
        viewBox="0 0 100 100"
        className="h-full w-full"
        dangerouslySetInnerHTML={{ __html: giftArtShapes(art, GIFT_ART_CSS_COLORS) }}
      />
    </div>
  );
}

interface ItemImageProps {
  imageUrl?: string | null;
  title: string;
  categoryName?: string | null;
  /** The picture its owner picked for when there's no photo (registry_items.gift_art). Without one, it's guessed. */
  giftArt?: string | null;
  /** "fill" takes the full width. Give it a height with className, like "h-48". */
  size?: "sm" | "md" | "fill";
  className?: string;
}

export function ItemImage({
  imageUrl,
  title,
  categoryName,
  giftArt,
  size = "sm",
  className = "",
}: ItemImageProps) {
  if (size === "fill") {
    return <FillImage imageUrl={imageUrl} title={title} categoryName={categoryName} giftArt={giftArt} className={className} />;
  }

  const sizeClass = size === "md" ? "size-20" : "size-16";

  if (imageUrl) {
    return (
      <div className={`relative flex ${sizeClass} shrink-0 items-center justify-center rounded-md bg-[#fdfdfd] ${className}`}>
        {/* Registries can list hundreds of items, and store photos are often
            large, so photos load as they near the screen. */}
        <img
          src={imageUrl}
          alt={title}
          loading="lazy"
          decoding="async"
          className={`${sizeClass} rounded-md object-cover`}
        />
      </div>
    );
  }

  return (
    <GiftArt
      art={giftArtFor({ gift_art: giftArt, title, categoryName })}
      className={`relative ${sizeClass} shrink-0 rounded-md ${className}`}
    />
  );
}

/**
 * An item's photo in a gift dialog, so guests still see what they're giving
 * after they open it. `children` is a line under the photo, like the price.
 * Shows nothing when there's neither.
 */
export function ItemPhotoPanel({
  imageUrl,
  title,
  children,
}: {
  imageUrl?: string | null;
  title: string;
  children?: ReactNode;
}) {
  if (!imageUrl && !children) return null;
  return (
    <div className="overflow-hidden rounded-lg bg-secondary">
      {imageUrl && <FillImage imageUrl={imageUrl} title={title} className="h-44 sm:h-56" />}
      {children}
    </div>
  );
}

/**
 * A full-width photo. The whole photo shows, never cropped, because store
 * photos come in every shape and cropping can cut off the product.
 */
function FillImage({
  imageUrl,
  title,
  categoryName,
  giftArt,
  className,
}: Pick<ItemImageProps, "imageUrl" | "title" | "categoryName" | "giftArt" | "className">) {
  if (imageUrl) {
    return (
      <div className={`flex w-full items-center justify-center overflow-hidden rounded-lg bg-secondary p-3 dark:bg-gray-50 ${className}`}>
        {/* Most store photos have a white background. Multiply blends that
            white into the box's colour, so the photo doesn't sit in a white
            rectangle. On a dark box multiply would turn the photo almost
            black, so in dark mode the box stays light, like a store's. */}
        <img
          src={imageUrl}
          alt={title}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-contain mix-blend-multiply"
        />
      </div>
    );
  }

  return (
    <GiftArt
      art={giftArtFor({ gift_art: giftArt, title, categoryName })}
      className={`w-full rounded-lg ${className}`}
    />
  );
}
