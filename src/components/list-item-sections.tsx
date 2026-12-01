"use client";

import type { ReactNode } from "react";
import { toast } from "sonner";
import { DragSort } from "@/components/drag-sort";
import { moveListItem } from "@/lib/actions/item-order";
import { dropTargetIn } from "@/lib/manual-order";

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
}: {
  registryId: string;
  sections: ItemSection[];
  save?: typeof moveListItem;
}) {
  const byId = new Map(sections.map((section) => [section.categoryId ?? OTHER, section]));
  const itemCount = sections.reduce((total, section) => total + section.items.length, 0);

  return (
    <DragSort
      sections={sections.map((section) => ({ id: section.categoryId ?? OTHER, items: section.items }))}
      gridClassName="grid grid-cols-1 gap-3 md:grid-cols-2"
      disabled={itemCount < 2}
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
        const result = await save(
          registryId,
          id,
          dropTargetIn(layout[to], id),
          from === to ? undefined : to === OTHER ? null : to,
        );
        if (result.error) {
          toast.error(result.error);
          return { error: result.error };
        }
      }}
    />
  );
}
