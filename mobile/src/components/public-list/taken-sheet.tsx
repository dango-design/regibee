// An item with nothing left to give, in a sheet like the gift sheet: its
// photo, price and notes, and its store. The website's is
// src/components/taken-item-dialog.tsx, with the same words.

import { takenItemText, type GuestItemTagKind } from "@shared/gifts";
import type { PublicListItem } from "@shared/public-list-page-types";

import { Text } from "@/components/ui";
import { formatPrice } from "@/lib/format";

import { ItemPhoto } from "./cover-sheet";
import type { ItemShop } from "./gift-sheet";
import { SeeAtStoreButton } from "./see-at-store-button";
import { SheetFrame } from "./sheet-frame";

export function TakenSheet({
  item,
  shop,
  tagKind,
  parentName,
  onClose,
}: {
  item: PublicListItem;
  shop: ItemShop;
  /** The card's tag, which says who has it (guestItemStatus). */
  tagKind?: GuestItemTagKind;
  parentName: string;
  onClose: () => void;
}) {
  const line = [item.price ? formatPrice(item.price) : null, item.external_url && shop.shopName ? `From ${shop.shopName}` : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <SheetFrame title={item.title} onClose={onClose}>
      <Text variant="callout" tone="secondary">
        {takenItemText(tagKind, parentName)}
      </Text>
      <ItemPhoto item={item} />
      {line ? (
        <Text variant="subhead" style={{ fontWeight: "600" }}>
          {line}
        </Text>
      ) : null}
      {item.notes ? <Text variant="callout">{item.notes}</Text> : null}
      <SeeAtStoreButton item={item} shop={shop} variant="primary" />
    </SheetFrame>
  );
}
