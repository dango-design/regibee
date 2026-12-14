// What the list designer's preview draws (src/components/list-designer.tsx):
// the list's guest page with its first items. It carries nothing about who
// gave what, so it's safe to show a list's owner whose gifts are hidden.

/** An item on the preview: what its card shows. */
export interface PreviewItem {
  id: string;
  title: string;
  price: number | null;
  image_url: string | null;
  gift_art?: string | null;
  category_id: string | null;
  is_essential: boolean;
}

export interface PreviewCategory {
  id: string;
  name: string;
  sort_order: number;
}

export interface ListPreview {
  title: string;
  /** "Wishlist", "Wedding registry" or "Baby registry": listKindLabel. */
  kind: string;
  isBaby: boolean;
  /** Only for a baby registry. */
  eventDate: string | null;
  description: string | null;
  /** Who shared it, while it's on their profile. */
  ownerName: string | null;
  names: string | null;
  /** None while it's hidden from the viewer. */
  fulfilledItems: number;
  totalItems: number;
  items: PreviewItem[];
  categories: PreviewCategory[];
}

/** Enough items to fill a screen or two. */
const PREVIEW_ITEMS = 12;

/** The preview of a list, with only the fields and the items it draws. */
export function listPreview({
  items,
  categories,
  ...list
}: {
  title: string;
  kind: string;
  isBaby: boolean;
  eventDate?: string | null;
  description?: string | null;
  ownerName?: string | null;
  names?: string | null;
  fulfilledItems: number;
  items: PreviewItem[];
  categories: PreviewCategory[];
}): ListPreview {
  const shown = items.slice(0, PREVIEW_ITEMS).map(({ id, title, price, image_url, gift_art, category_id, is_essential }) => ({
    id,
    title,
    price,
    image_url,
    gift_art,
    category_id,
    is_essential,
  }));
  return {
    title: list.title,
    kind: list.kind,
    isBaby: list.isBaby,
    eventDate: list.isBaby ? (list.eventDate ?? null) : null,
    description: list.description ?? null,
    ownerName: list.ownerName ?? null,
    names: list.names ?? null,
    fulfilledItems: list.fulfilledItems,
    totalItems: items.length,
    items: shown,
    categories: categories
      .filter((category) => shown.some((item) => item.category_id === category.id))
      .map(({ id, name, sort_order }) => ({ id, name, sort_order })),
  };
}
