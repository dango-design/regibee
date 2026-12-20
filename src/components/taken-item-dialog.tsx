"use client";

import { ExternalLink } from "lucide-react";
import { ItemPhotoPanel } from "@/components/item-image";
import { seeAtStoreLabel } from "@/components/see-at-store-link";
import { buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { takenItemText, type GuestItemTagKind } from "@/lib/gifts";
import { formatPrice } from "@/lib/money";
import { classifyStoreLink } from "@/lib/retailers";

/**
 * An item with nothing left to give, in a window like the gift dialog's: its
 * photo, price and notes, and its store. A guest can look back at what they
 * bought, or look around for something like it. The store button never asks
 * "Did you buy it?" afterwards, as the gift dialog's Shop button does. The
 * app's is mobile/src/components/public-list/taken-sheet.tsx.
 */
export function TakenItemDialog({
  item,
  tagKind,
  parentName,
  open,
  onOpenChange,
}: {
  item: {
    title: string;
    price: number | null;
    image_url?: string | null;
    external_url?: string | null;
    notes?: string | null;
  };
  /** The card's tag, which says who has it (guestItemStatus). */
  tagKind?: GuestItemTagKind;
  parentName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const store = classifyStoreLink(item.external_url)?.store.name;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <div className="space-y-4">
          <DialogHeader className="pr-8">
            <DialogTitle>{item.title}</DialogTitle>
            <DialogDescription>{takenItemText(tagKind, parentName)}</DialogDescription>
          </DialogHeader>
          <ItemPhotoPanel imageUrl={item.image_url} title={item.title}>
            {item.price || store ? (
              <p className="px-3 py-2 text-sm text-secondary">
                {item.price ? <span className="font-semibold text-primary">{formatPrice(item.price)}</span> : null}
                {item.price && store ? " · " : null}
                {store ? `From ${store}` : null}
              </p>
            ) : null}
          </ItemPhotoPanel>
          {item.notes && <p className="text-sm break-words whitespace-pre-line text-secondary">{item.notes}</p>}
          {item.external_url && (
            <a
              href={item.external_url}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ className: "w-full" })}
            >
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                {seeAtStoreLabel(item.external_url)}
              </span>
            </a>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
