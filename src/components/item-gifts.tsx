"use client";

import { useRef, useState, useTransition } from "react";
import { Mail01 } from "@untitledui/icons";
import { PencilLine, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { QuantityField } from "@/components/base/input/quantity-field";
import { TextArea } from "@/components/base/textarea/textarea";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { GiftThanksLine, SayThanksButton, SayThanksDialog, type ThanksActions } from "@/components/gift-thanks";
import { RowActionsMenu, type RowAction } from "@/components/row-actions-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { answerFrom } from "@/lib/action-answer";
import { cancelReservation, updateGift } from "@/lib/actions/registry";
import { deletePhrase } from "@/lib/delete-confirmation";
import { canThankGift, type GiftThanks } from "@/lib/gift-thanks";
import {
  canEditGift,
  canRemoveGift,
  checkGiftEdit,
  formatGiftDate,
  formatReservedUntil,
  giftDay,
  giftDayToIso,
  giftEditChanges,
  giftNoteLabel,
  giverNameForOwner,
  isHeldUntilBought,
  isOpenReservation,
  mostForGift,
  RECORDED_GIFT_LIMITS,
  removeGiftText,
  type GiftEditInput,
} from "@/lib/gifts";
import { formatPrice } from "@/lib/money";
import { cx } from "@/lib/utils/cx";

// An item's gifts, for the people who manage its list: who gave it, their
// email, when, and what they wrote. The edit item dialog and the "Gifts for …"
// window both show them, each with a button to say thanks, or the thank-you
// once it's sent. Each gift's "…" menu can fix its details or remove it, for
// when a guest made a mistake and asked. The rules are in
// src/lib/gifts.ts. The app's are in mobile/src/components/item-gifts.tsx.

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
  /** The thank-you a manager sent for it (src/lib/gift-thanks.ts). */
  thanks?: GiftThanks | null;
}

/** Server actions can't run in Storybook, so stories pass their own. */
export interface GiftActions {
  update: (purchaseId: string, registryId: string, input: GiftEditInput) => Promise<{ error: string } | { success: true }>;
  remove: (purchaseId: string, registryId: string) => Promise<{ error?: string }>;
  thanks?: ThanksActions;
}

const GIFT_ACTIONS: GiftActions = { update: updateGift, remove: cancelReservation };

/** A gift whose "…" menu or thanks button was used, and what was picked. */
export type GiftChange = { kind: "edit" | "remove" | "thank"; gift: Purchase };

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

/** One gift. `onChange` adds its "…" menu and its thanks button. */
export function GiftDetails({ gift, onChange }: { gift: Purchase; onChange?: (change: GiftChange) => void }) {
  const tag = getTagStyle(gift);
  const name = giverNameForOwner(gift);
  const amount = gift.cash_fund_id ? gift.amount : gift.registry_items?.price;
  const actions: RowAction[] = [
    ...(canEditGift(gift) ? [{ id: "edit", label: "Edit gift details", icon: PencilLine }] : []),
    ...(canRemoveGift(gift)
      ? [{ id: "remove", label: isOpenReservation(gift) ? "Cancel reservation" : "Remove gift", icon: Trash2, destructive: true }]
      : []),
  ];

  return (
    <div className={cx("space-y-2 rounded-lg border border-secondary p-3", gift.status === "cancelled" && "opacity-50")}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="min-w-0 text-sm font-medium break-words text-primary">{name}</span>
          <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${tag.className}`}>
            {tag.label}
          </span>
        </div>
        {onChange && actions.length > 0 && (
          <RowActionsMenu
            label={`Change ${name}'s gift`}
            actions={actions}
            onAction={(id) => onChange({ kind: id as GiftChange["kind"], gift })}
            className="-my-1 -mr-1 shrink-0"
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-secondary">
        {amount != null && <span className="text-sm font-semibold">{formatPrice(Number(amount))}</span>}
        {gift.quantity > 1 && <span>× {gift.quantity}</span>}
        {gift.buyer_email && !gift.hide_giver && <span className="break-all">{gift.buyer_email}</span>}
        <span>{formatGiftDate(gift.created_at)}</span>
      </div>
      {gift.message && (
        <p className="text-sm break-words whitespace-pre-line text-secondary">
          {gift.recorded ? gift.message : <>&ldquo;{gift.message}&rdquo;</>}
        </p>
      )}
      {gift.thanks ? (
        <GiftThanksLine thanks={gift.thanks} />
      ) : onChange && canThankGift(gift) ? (
        <SayThanksButton name={name} onClick={() => onChange({ kind: "thank", gift })} />
      ) : null}
    </div>
  );
}

interface GiftChangeDialogsProps {
  /** What was picked from a gift's menu, or null. */
  change: GiftChange | null;
  onClose: () => void;
  registryId: string;
  /** How many of the item are left to give (leftToMarkGifted). */
  left: number;
  /** Gifts on the list are hidden from its owner, so the count and the day can't change (checkGiftEdit). */
  detailsOnly?: boolean;
  actions?: GiftActions;
}

/**
 * The dialogs a gift's "…" menu and thanks button open. Put this outside any form: a form in a
 * dialog still counts as inside the form around it.
 */
export function GiftChangeDialogs({
  change,
  onClose,
  registryId,
  left,
  detailsOnly = false,
  actions = GIFT_ACTIONS,
}: GiftChangeDialogsProps) {
  // The last gift picked stays while its dialog fades out.
  const [last, setLast] = useState(change);
  if (change && change !== last) setLast(change);
  if (!last) return null;
  if (last.kind === "thank") {
    return (
      <SayThanksDialog
        // A fresh form for each gift.
        key={last.gift.id}
        open={change !== null}
        gift={last.gift}
        onClose={onClose}
        registryId={registryId}
        actions={actions.thanks}
      />
    );
  }
  return last.kind === "edit" ? (
    <EditGiftDialog
      // A fresh form each time it opens.
      key={last.gift.id}
      open={change !== null}
      gift={last.gift}
      onClose={onClose}
      registryId={registryId}
      left={left}
      detailsOnly={detailsOnly}
      action={actions.update}
    />
  ) : (
    <RemoveGiftDialog open={change !== null} gift={last.gift} onClose={onClose} registryId={registryId} action={actions.remove} />
  );
}

/**
 * Fixes a gift's details in two steps: the form, then what's about to change,
 * before and after. The second step makes changing someone's gift a choice
 * rather than a slip.
 */
function EditGiftDialog({
  open,
  gift,
  onClose,
  registryId,
  left,
  detailsOnly,
  action,
}: {
  open: boolean;
  gift: Purchase;
  onClose: () => void;
  registryId: string;
  left: number;
  detailsOnly: boolean;
  action: GiftActions["update"];
}) {
  const day = giftDay(gift.created_at);
  const saved = () => ({
    name: gift.buyer_name,
    email: gift.buyer_email ?? "",
    note: gift.message ?? "",
    quantity: gift.quantity || 1,
    day,
  });
  const [form, setForm] = useState(saved);
  const [reviewing, setReviewing] = useState(false);
  // When the review showed. A double-click on Review changes clicks again
  // where that button was: on Save changes, or outside the review, which is
  // shorter than the form. Neither should save or close it.
  const reviewedAt = useRef(0);
  const justReviewed = () => Date.now() - reviewedAt.current < 600;
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setForm(saved());
      setReviewing(false);
      setError("");
    }
  }

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setError("");
    setForm((f) => ({ ...f, [key]: value }));
  };

  const most = mostForGift(gift, left);
  const input: GiftEditInput = {
    name: form.name,
    email: form.email,
    note: form.note,
    ...(detailsOnly ? {} : { quantity: form.quantity }),
    // An emptied day isn't one, and checkGiftEdit says so.
    ...(form.day === day ? {} : { givenAt: giftDayToIso(form.day) ?? "" }),
  };
  const checked = checkGiftEdit(gift, input, { most, detailsOnly });
  const changes = "edit" in checked ? giftEditChanges(gift, checked.edit) : [];

  const review = () => {
    if ("error" in checked) setError(checked.error);
    else if (changes.length === 0) setError("Nothing has changed.");
    else {
      setError("");
      reviewedAt.current = Date.now();
      setReviewing(true);
    }
  };

  const save = () => {
    if (justReviewed()) return;
    setError("");
    startSaving(async () => {
      const result = await answerFrom(action(gift.id, registryId, input));
      if ("error" in result) setError(result.error);
      else onClose();
    });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !saving && !justReviewed() && onClose()}>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (saving) return;
            if (reviewing) save();
            else review();
          }}
          className="space-y-4"
        >
          <DialogHeader>
            <DialogTitle>{reviewing ? "Save these changes?" : "Edit gift details"}</DialogTitle>
            {/* Nobody else hears about it, which a guest who asked may expect. */}
            {reviewing && <DialogDescription>Nobody is emailed.</DialogDescription>}
          </DialogHeader>

          {reviewing ? (
            <dl className="space-y-3 rounded-lg bg-secondary p-3">
              {changes.map((line) => (
                <div key={line.label} className="text-sm">
                  <dt className="font-medium text-secondary">{line.label}</dt>
                  <dd className="break-words whitespace-pre-line text-tertiary line-through">{line.before || "None"}</dd>
                  <dd className="font-medium break-words whitespace-pre-line text-primary">{line.after || "None"}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <>
              <Input
                label="From"
                value={form.name}
                onChange={(value) => set("name", value)}
                autoComplete="off"
                maxLength={RECORDED_GIFT_LIMITS.name}
                isRequired
              />
              <Input
                label="Their email (optional)"
                type="email"
                value={form.email}
                onChange={(value) => set("email", value)}
                autoComplete="off"
                icon={Mail01}
                maxLength={RECORDED_GIFT_LIMITS.email}
                hint={gift.recorded ? "Only emailed if you say thanks." : "Emails about this gift go here."}
              />
              {!detailsOnly && most > 1 && (
                <QuantityField label="How many" max={most} value={form.quantity} onChange={(value) => set("quantity", value)} />
              )}
              {!detailsOnly && !isOpenReservation(gift) && (
                <Input
                  label="Given on"
                  type="date"
                  value={form.day}
                  onChange={(value) => set("day", value)}
                  max={giftDay(new Date().toISOString())}
                />
              )}
              <TextArea
                label={`${giftNoteLabel(gift)} (optional)`}
                value={form.note}
                onChange={(value) => set("note", value)}
                rows={3}
                maxLength={RECORDED_GIFT_LIMITS.note}
              />
            </>
          )}

          {error && (
            <p role="alert" className="text-sm text-error-primary">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => {
                setError("");
                if (reviewing) setReviewing(false);
                else onClose();
              }}
            >
              {reviewing ? "Back" : "Cancel"}
            </Button>
            <Button type="submit" disabled={saving}>
              {!reviewing ? "Review changes" : saving ? "Saving..." : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Asks before a gift comes off its item. One that was given asks for a typed sentence. */
function RemoveGiftDialog({
  open,
  gift,
  onClose,
  registryId,
  action,
}: {
  open: boolean;
  gift: Purchase;
  onClose: () => void;
  registryId: string;
  action: GiftActions["remove"];
}) {
  const [error, setError] = useState("");
  const [removing, startRemoving] = useTransition();
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setError("");
  }
  const text = removeGiftText(gift);
  return (
    <ConfirmDeleteDialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={text.title}
      description={text.message}
      phrase={text.typed ? deletePhrase("gift") : null}
      confirmLabel={text.button}
      cancelLabel="Keep it"
      working={removing}
      workingLabel={text.typed ? "Removing…" : "Cancelling…"}
      error={error}
      onConfirm={() => {
        setError("");
        startRemoving(async () => {
          const result = await answerFrom(action(gift.id, registryId));
          if (result?.error) setError(result.error);
          else onClose();
        });
      }}
    />
  );
}
