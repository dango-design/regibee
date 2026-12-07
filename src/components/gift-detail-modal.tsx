"use client";

import { useState, useTransition } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatPrice } from "@/lib/money";
import { cancelReservation } from "@/lib/actions/registry";
import { formatReservedUntil, giverNameForOwner, isHeldUntilBought, isOpenReservation } from "@/lib/gifts";

export interface Purchase {
  id: string;
  buyer_name: string;
  buyer_email: string | null;
  quantity: number;
  amount: number | null;
  message: string | null;
  status: string;
  /** Set while a guest's reservation waits for them to buy the item. */
  reserved_until?: string | null;
  created_at: string;
  registry_item_id: string | null;
  cash_fund_id: string | null;
  registry_items?: { is_parent_purchased?: boolean; price?: number | null } | null;
  /** A Secret Santa's gift: shown as "Secret Santa", with no email. */
  hide_giver?: boolean | null;
  /** A list manager marked the item as gifted and typed this in (src/lib/gifts.ts). */
  recorded?: boolean;
}

function getTagStyle(purchase: Purchase) {
  if (purchase.status === "cancelled") {
    return {
      className: "bg-error-primary/10 border-error-primary/20 text-error-primary",
      label: "Cancelled",
    };
  }
  if (purchase.cash_fund_id) {
    return {
      className: "bg-mint-500 border-mint-500 text-gray-900",
      label: "Contribution",
    };
  }
  if (purchase.recorded) {
    return {
      className: "bg-sunshine-100 dark:bg-sunshine-400/15 border-sunshine-100 dark:border-sunshine-900 text-primary",
      label: "Marked as gifted",
    };
  }
  if (isOpenReservation(purchase)) {
    return {
      className: "bg-sunshine-50 dark:bg-sunshine-400/10 border-sunshine-200 dark:border-sunshine-900 text-primary",
      label: isHeldUntilBought(purchase)
        ? "Reserved"
        : `Reserved until ${formatReservedUntil(purchase.reserved_until!, "short")}`,
    };
  }
  if (purchase.registry_items?.is_parent_purchased) {
    return {
      className: "bg-mint-200 dark:bg-mint-500/20 border-mint-200 dark:border-mint-800 text-primary",
      label: "Covered by guest",
    };
  }
  return {
    className: "bg-sunshine-100 dark:bg-sunshine-400/15 border-sunshine-100 dark:border-sunshine-900 text-primary",
    label: "Gifted by guest",
  };
}

interface GiftDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemTitle: string;
  purchases: Purchase[];
  /** The list, so a manager can remove a gift they marked themselves. Without it, nothing can be removed. */
  registryId?: string;
  /** Stories pass their own. */
  removeAction?: (purchaseId: string, registryId: string) => Promise<{ error?: string }>;
}

export function GiftDetailModal({ open, onOpenChange, itemTitle, purchases, registryId, removeAction = cancelReservation }: GiftDetailModalProps) {
  const [removing, startRemove] = useTransition();
  const [removingId, setRemovingId] = useState<string | null>(null);
  // The recorded gift whose Remove was clicked, asking to be sure.
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  // A gift a manager marked can be taken back. It shows as cancelled, and
  // nobody is emailed (cancelReservation only emails open reservations).
  const remove = (purchaseId: string) => {
    if (!registryId) return;
    setError("");
    setRemovingId(purchaseId);
    startRemove(async () => {
      const result = await removeAction(purchaseId, registryId);
      if (result?.error) setError(result.error);
      else setConfirmingId(null);
      setRemovingId(null);
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Gifts for &ldquo;{itemTitle}&rdquo;</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 max-h-[60vh] overflow-y-auto">
          {purchases.map((purchase) => {
            const tag = getTagStyle(purchase);
            const displayAmount = purchase.cash_fund_id
              ? purchase.amount
              : purchase.registry_items?.price;

            return (
              <div
                key={purchase.id}
                className={`rounded-lg border p-3 space-y-2 ${purchase.status === "cancelled" ? "opacity-50" : ""}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{giverNameForOwner(purchase)}</span>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${tag.className}`}
                  >
                    {tag.label}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-secondary">
                  {displayAmount != null && (
                    <span className="font-semibold text-sm">{formatPrice(Number(displayAmount))}</span>
                  )}
                  {purchase.buyer_email && !purchase.hide_giver && (
                    <span className="break-all">{purchase.buyer_email}</span>
                  )}
                  <span>
                    {new Date(purchase.created_at).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </span>
                </div>
                {purchase.message && (
                  <p className="text-sm text-secondary whitespace-pre-line">
                    {purchase.recorded ? purchase.message : <>&ldquo;{purchase.message}&rdquo;</>}
                  </p>
                )}
                {purchase.recorded && registryId && purchase.status !== "cancelled" && (
                  confirmingId === purchase.id ? (
                    <div role="group" aria-label="Remove this gift?" className="flex flex-wrap items-center gap-3 text-sm">
                      <span className="text-primary">Remove this gift?</span>
                      <button
                        type="button"
                        onClick={() => remove(purchase.id)}
                        disabled={removing}
                        className="font-medium text-error-primary underline-offset-2 hover:underline disabled:opacity-50"
                      >
                        {removingId === purchase.id ? "Removing..." : "Remove"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingId(null)}
                        disabled={removing}
                        className="font-medium text-tertiary underline-offset-2 hover:underline disabled:opacity-50"
                      >
                        Keep it
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmingId(purchase.id)}
                      disabled={removing}
                      className="text-sm font-medium text-tertiary underline-offset-2 hover:text-error-primary hover:underline disabled:opacity-50"
                    >
                      Remove
                    </button>
                  )
                )}
              </div>
            );
          })}
        </div>
        {error && <p className="text-sm text-error-primary">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}
