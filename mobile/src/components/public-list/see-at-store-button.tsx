// Opens an item's page at its store, for looking and not for giving: on an item
// that's already bought, and in a guest's "Your gift". It never asks "Did you
// buy it?" afterwards, as the gift sheet's Shop button does. The website's is
// src/components/see-at-store-link.tsx.

import * as WebBrowser from "expo-web-browser";

import type { PublicListItem } from "@shared/public-list-page-types";

import { Button } from "@/components/ui";

import type { ItemShop } from "./gift-sheet";

export function seeAtStore(url: string) {
  void WebBrowser.openBrowserAsync(url).catch(() => {});
}

/** Nothing for an item with no link. */
export function SeeAtStoreButton({
  item,
  shop,
  size = "medium",
}: {
  item: Pick<PublicListItem, "title" | "external_url">;
  shop: ItemShop;
  size?: "medium" | "small";
}) {
  const url = item.external_url;
  if (!url || !shop.shopName) return null;
  const label = `See it at ${shop.shopName}`;
  return (
    <Button title={label} icon="external" variant="ghost" size={size} accessibilityLabel={`${label}: ${item.title}`} onPress={() => seeAtStore(url)} />
  );
}
