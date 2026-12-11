"use client";

import { useId, useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GiftArt } from "@/components/item-image";
import { GIFT_ART_KEYS, giftArtLabel, guessGiftArt, type GiftArtKey } from "@/lib/gift-art";
import { cn } from "@/lib/utils";

/** Every gift picture as a button, with the chosen one marked. */
export function GiftArtChoices({
  value,
  onChange,
  labelledBy,
}: {
  value: GiftArtKey;
  onChange: (art: GiftArtKey) => void;
  labelledBy?: string;
}) {
  return (
    <div role="group" aria-labelledby={labelledBy} className="flex flex-wrap gap-1.5 p-0.5">
      {GIFT_ART_KEYS.map((art) => {
        const selected = art === value;
        return (
          <button
            key={art}
            type="button"
            onClick={() => onChange(art)}
            aria-label={giftArtLabel(art)}
            title={giftArtLabel(art)}
            aria-pressed={selected}
            className={cn(
              "relative size-12 shrink-0 cursor-pointer overflow-hidden rounded-md ring-2 transition duration-100 active:scale-[0.97]",
              selected ? "ring-brand-solid" : "ring-transparent hover:ring-border-primary",
            )}
          >
            <GiftArt art={art} className="size-full" />
            {selected && (
              <span className="absolute right-0.5 bottom-0.5 flex size-4 items-center justify-center rounded-full bg-brand-solid text-primary_on-brand">
                <Check className="size-3" strokeWidth={3} aria-hidden="true" />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * The picture a new item shows while it has no photo: the guess from its name
 * and category, until the owner picks another. Submits the pick as the form's
 * giftArt field, or nothing to keep guessing.
 */
export function GiftArtField({
  title,
  categoryName,
  value,
  onChange,
}: {
  title: string;
  categoryName?: string | null;
  value: GiftArtKey | null;
  onChange: (art: GiftArtKey | null) => void;
}) {
  const uid = useId();
  const [open, setOpen] = useState(false);
  const shown = value ?? guessGiftArt({ title, categoryName });
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <GiftArt art={shown} className="size-14 shrink-0 rounded-md" />
        <div className="min-w-0 flex-1">
          <p id={`${uid}-label`} className="text-sm font-medium text-secondary">
            Picture
          </p>
          <p className="text-xs text-tertiary">Shows until the item has a photo.</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? "Done" : "Change"}
        </Button>
      </div>
      {open && <GiftArtChoices value={shown} onChange={onChange} labelledBy={`${uid}-label`} />}
      <input type="hidden" name="giftArt" value={value ?? ""} />
    </div>
  );
}
