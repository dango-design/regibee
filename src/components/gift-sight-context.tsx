"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useGuestPrefill } from "@/components/guest-prefill-context";
import type { GiftSight } from "@/lib/gift-sight";

// What the list's owner sees of a gift, for the sentence in the gift dialogs
// (giftSightText in src/lib/gift-sight.ts). The list's page passes it here.
// With no provider, as on the demo pages, the owner sees everything.

export interface ListGiftSights {
  /** A new gift on the list. Null when it couldn't be read, and the dialogs then leave the sentence out. */
  list: GiftSight | null;
  /** Items where it differs, and the guest's own gifts, by item id. */
  items: Record<string, GiftSight>;
}

const GiftSightContext = createContext<ListGiftSights | null>(null);

export function GiftSightProvider({ value, children }: { value: ListGiftSights; children: ReactNode }) {
  return <GiftSightContext.Provider value={value}>{children}</GiftSightContext.Provider>;
}

/** What the owner sees of a gift of this item, or of money to a gift fund when there's no item. */
export function useGiftSight(itemId?: string): GiftSight | null {
  const sights = useContext(GiftSightContext);
  const secret = Boolean(useGuestPrefill()?.secretGiver);
  if (!sights) return { visibility: "full", eventTitle: null, secret };
  return (itemId ? sights.items[itemId] : undefined) ?? sights.list;
}
