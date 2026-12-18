"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { GiftChangeDialogs, GiftDetails, type GiftActions, type GiftChange, type Purchase } from "@/components/item-gifts";
import { cx } from "@/lib/utils/cx";

export type { Purchase } from "@/components/item-gifts";

interface GiftDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemTitle: string;
  purchases: Purchase[];
  /** The list, so a manager can say thanks for a gift, fix it or remove it. Without it, the gifts only show. */
  registryId?: string;
  /** How many of the item are left to give (leftToMarkGifted). */
  left?: number;
  /** Gifts on the list are hidden from its owner (GiftChangeDialogs). */
  detailsOnly?: boolean;
  /** Stories pass their own. */
  actions?: GiftActions;
  /** The support pages pass `ph-no-capture`, since the dialog draws outside the page (.claude/rules/analytics.md). */
  className?: string;
}

export function GiftDetailModal({
  open,
  onOpenChange,
  itemTitle,
  purchases,
  registryId,
  left = 0,
  detailsOnly,
  actions,
  className,
}: GiftDetailModalProps) {
  const [change, setChange] = useState<GiftChange | null>(null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cx("sm:max-w-lg", className)} showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Gifts for &ldquo;{itemTitle}&rdquo;</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 max-h-[60vh] overflow-y-auto">
          {purchases.map((purchase) => (
            <GiftDetails key={purchase.id} gift={purchase} onChange={registryId ? setChange : undefined} />
          ))}
        </div>
      </DialogContent>
      {registryId && (
        <GiftChangeDialogs
          change={change}
          onClose={() => setChange(null)}
          registryId={registryId}
          left={left}
          detailsOnly={detailsOnly}
          actions={actions}
        />
      )}
    </Dialog>
  );
}
