import type { ReactNode } from "react";
import { INVITATION_STYLES, SCENE_DESIGNS, withStyle, type EventDesign } from "@/lib/event-design";
import { designFromHeader, type ListDesign } from "@/lib/list-design";
import { listHeader } from "@/lib/list-headers";
import { listPreview, type ListPreview } from "@/lib/list-preview";
import { OwnerChip } from "./owner-chip";
import { PublicRegistryGrid } from "./public-registry-grid";

// Lists and designs for the stories of a designed list's page
// (guest-list-layout.stories.tsx) and of the designer (list-designer.stories.tsx).

type Raw = [title: string, price: number, category: string, wanted?: boolean];

function list(
  details: Omit<Parameters<typeof listPreview>[0], "items" | "categories">,
  raw: Raw[],
): ListPreview {
  return listPreview({
    ...details,
    items: raw.map(([title, price, category_id, is_essential = false], i) => ({
      id: String(i + 1),
      title,
      price,
      category_id,
      is_essential,
      image_url: null,
    })),
    categories: [...new Set(raw.map((item) => item[2]))].map((name, sort_order) => ({ id: name, name, sort_order })),
  });
}

export const BABY_LIST = list(
  {
    title: "Remi & Max's Baby Registry",
    kind: "Baby registry",
    isBaby: true,
    eventDate: "2027-06-15",
    description:
      "We can't wait to meet our little one! Secondhand is wonderful, and so are hand-me-downs. Books are always welcome, especially your own childhood favorites with a note inside.",
    ownerName: "Remi & Max",
    names: "Remi & Max",
    fulfilledItems: 2,
  },
  [
    ["Convertible crib", 399, "Nursery", true],
    ["Everyday stroller", 249, "Nursery"],
    ["Baby blanket", 58, "Nursery"],
    ["Baby bottles", 25, "Feeding"],
    ["High chair", 180, "Feeding", true],
    ["Board books", 25, "Play"],
  ],
);

export const CHRISTMAS_LIST = list(
  {
    title: "Ellie's Christmas List",
    kind: "Wishlist",
    isBaby: false,
    description: "Ellie is into building, scooters and anything with a fox on it.",
    ownerName: "Dorothy Gale",
    fulfilledItems: 2,
  },
  [
    ["Building blocks", 40, "Toys"],
    ["Fox stuffed animal", 24, "Toys", true],
    ["Board game", 32, "Toys"],
    ["Scooter", 55, "Outdoors", true],
  ],
);

export const WEDDING_LIST = list(
  {
    title: "Nessa & Oz",
    kind: "Wedding registry",
    isBaby: false,
    description:
      "Your company is the only present we need. If you'd like to give something, here are a few things for our first home together.",
    ownerName: "Nessa & Oz",
    fulfilledItems: 1,
  },
  [
    ["Dutch oven", 120, "Kitchen", true],
    ["Coffee maker", 89, "Kitchen"],
    ["Wine glasses, set of 4", 48, "Kitchen"],
    ["Linen sheets", 210, "Home"],
  ],
);

/** A ready-made design on a list, as picking it in the designer leaves it. */
export function pickedDesign(id: string, more: Partial<EventDesign> = {}): ListDesign {
  const style = [...INVITATION_STYLES, ...SCENE_DESIGNS].find((s) => s.id === id)!;
  const { design } = designFromHeader(listHeader());
  return {
    color: style.color,
    pattern: style.pattern,
    font: style.font,
    design: { ...withStyle(design, style), ...more },
  };
}

const doNothing = async () => ({ success: true });

export function sampleOwnerChip(name: string): ReactNode {
  return (
    <OwnerChip name={name} path="/u/x" publicId="x" state="none" returnTo="/r/x" requestAction={doNothing} cancelAction={doNothing} />
  );
}

/** `boughtEarly` lists the titles of the items the parents already bought. `fund` adds a gift fund with that title. */
export function sampleGifts(
  { items, categories, title }: ListPreview,
  { boughtEarly = [], fund }: { boughtEarly?: string[]; fund?: string } = {},
): ReactNode {
  return (
    <PublicRegistryGrid
      items={items.map((item, i) => ({
        ...item,
        external_url: null,
        quantity_needed: 1,
        quantity_fulfilled: i === 2 || boughtEarly.includes(item.title) ? 1 : 0,
        is_parent_purchased: boughtEarly.includes(item.title),
        is_open_to_used: false,
        minimum_condition: null,
        notes: null,
      }))}
      categories={categories}
      cashFunds={fund ? [{ id: "fund", title: fund, description: null, goal_amount: 500, current_amount: 150 }] : []}
      parentName={title}
      myGifts={{}}
      coverCounts={{}}
      selfPurchasedLabel={boughtEarly.length > 0 ? "Bought early for baby" : undefined}
      suggestButton={null}
    />
  );
}
