// Cleaning the names the extension reads from a store's registry page
// (extension/src/reader.ts). The server cleans them again when they arrive
// (parseStoreItem in src/lib/extension.ts), for extensions already installed.
// No imports, so the unit tests can load it.

// Prices a store adds to the end of an item's name, as Pottery Barn Kids
// does in its links' aria-label: "Crib Sheet . Price:$29" or "Pillow Cover .
// Sugg. Price $49 . Sale $13.97". A word like "price" or "sale" must come
// right before the "$", so a name such as "Fisher-Price Play Gym" stays whole.
const PRICE_TAIL =
  /\s*(?:[.|·•,:;–—-]\s*)?(?:(?:sugg(?:ested)?|reg(?:ular)?|orig(?:inal)?|list|retail|our|your)\.?\s*)?(?:price|sale|now|was)\s*:?\s*\$.*$/i;

/** A name with any price the store added to its end taken off. */
export function withoutPriceTail(name: string): string {
  return name.replace(PRICE_TAIL, "").replace(/[\s.|·•,:;–—-]+$/, "").trim();
}
