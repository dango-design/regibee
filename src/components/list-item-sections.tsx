"use client";

import { createContext, useContext, useOptimistic, type ReactNode } from "react";
import { toast } from "sonner";
import { DragSort } from "@/components/drag-sort";
import { answerFrom } from "@/lib/action-answer";
import { moveListItem } from "@/lib/actions/item-order";
import { dropTargetIn } from "@/lib/manual-order";

/**
 * Takes an item off the page at once, while its delete runs. Call it inside
 * the transition that awaits the delete: the item stays hidden until that
 * transition ends, when the page's new items arrive without it. If the
 * delete fails, the item comes back. Null outside a list's sections.
 */
const HideListItem = createContext<((itemId: string) => void) | null>(null);

export function useHideListItem() {
  return useContext(HideListItem);
}

/** The section for items with no category. Category ids are uuids, so this can't clash. */
const OTHER = "other";

export interface ItemSection {
  /** The category's id, or null for Other. */
  categoryId: string | null;
  /** The section's id on the page, which the category sidebar links to. */
  anchorId: string;
  header: ReactNode;
  items: { id: string; label: string; node: ReactNode }[];
}

/**
 * The items on a list's page for its managers, in their categories. A manager
 * drags an item to put it in a new place (holding it first on a touch
 * screen), and drops it in another category's section to move it there. The
 * order is the list's own (src/lib/manual-order.ts): guests see it too.
 */
export function ListItemSections({
  registryId,
  sections,
  /** The demo passes one that saves nothing. */
  save = moveListItem,
  readOnly = false,
}: {
  registryId: string;
  sections: ItemSection[];
  save?: typeof moveListItem;
  /** The support team's copy: the items can't be dragged. */
  readOnly?: boolean;
}) {
  const [hidden, hide] = useOptimistic(new Set<string>(), (ids, itemId: string) => new Set(ids).add(itemId));
  const byId = new Map(sections.map((section) => [section.categoryId ?? OTHER, section]));
  const shown = sections.map((section) => ({
    id: section.categoryId ?? OTHER,
    items: hidden.size > 0 ? section.items.filter((item) => !hidden.has(item.id)) : section.items,
  }));
  const itemCount = shown.reduce((total, section) => total + section.items.length, 0);

  return (
    <HideListItem.Provider value={hide}>
      <DragSort
        sections={shown}
        gridClassName="grid grid-cols-1 gap-3 md:grid-cols-2"
        disabled={readOnly || itemCount < 2}
        renderSection={(section, cards) => {
          const info = byId.get(section.id);
          if (!info) return null;
          return (
            <div id={info.anchorId} className="scroll-mt-20">
              {info.header}
              {cards}
            </div>
          );
        }}
        onMove={async ({ id, from, to, layout }) => {
          const result = await answerFrom(save(
            registryId,
            id,
            dropTargetIn(layout[to], id),
            from === to ? undefined : to === OTHER ? null : to,
          ));
          if (result.error) {
            toast.error(result.error);
            return { error: result.error };
          }
        }}
      />
    </HideListItem.Provider>
  );
}
