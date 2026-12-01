// The "Finish setting up" card's "Show me" asks one item's card to scroll
// into view and open its edit dialog on what the guest options mean
// (src/components/list-setup-card.tsx asks, src/components/item-card.tsx
// answers). A browser event, since the two sit far apart on the page.

const SHOW_ITEM_EVENT = "regibee:show-item";

export function showItem(itemId: string) {
  window.dispatchEvent(new CustomEvent(SHOW_ITEM_EVENT, { detail: itemId }));
}

/** Calls `onShow` when this item is asked for. Returns the cleanup. */
export function onShowItem(itemId: string, onShow: () => void): () => void {
  const listener = (event: Event) => {
    if ((event as CustomEvent<string>).detail === itemId) onShow();
  };
  window.addEventListener(SHOW_ITEM_EVENT, listener);
  return () => window.removeEventListener(SHOW_ITEM_EVENT, listener);
}
