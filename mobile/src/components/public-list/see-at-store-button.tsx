// Opens an item's page at its store, for looking and not for giving. It never
// asks "Did you buy it?" afterwards, as the gift sheet's Shop button does. The
// website's is src/components/see-at-store-link.tsx.

import * as WebBrowser from "expo-web-browser";

import type { PublicListItem } from "@shared/public-list-page-types";

import { Button } from "@/components/ui";

import type { ItemShop } from "./gift-sheet";

/** Nothing for an item with no link. */
export function SeeAtStoreButton({
  item,
  shop,
  variant = "ghost",
}: {
  item: Pick<PublicListItem, "title" | "external_url">;
  shop: ItemShop;
  /** "primary" when it's the sheet's main button. */
  variant?: "ghost" | "primary";
}) {
  const url = item.external_url;
  if (!url || !shop.shopName) return null;
  const label = `See it at ${shop.shopName}`;
  return (
    <Button title={label} icon="external" variant={variant} size={variant === "primary" ? "large" : "medium"} accessibilityLabel={`${label}: ${item.title}`} onPress={() => void WebBrowser.openBrowserAsync(url).catch(() => {})} />
  );
}
