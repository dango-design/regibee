"use client";

import { useState, useRef, useEffect, useTransition } from "react";
import { CircleOff, ExternalLink, Gift, HandCoins, Share2, ShoppingBag, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { ItemImage } from "@/components/item-image";
import { RowActionsMenu, type RowAction } from "@/components/row-actions-menu";
import { Card, CardContent } from "@/components/ui/card";
import { Tag } from "@/components/ui/tag";
import { UsedConditionTag } from "@/components/ui/used-condition-tag";
import { MAY_HAVE_SAVED, answerFrom } from "@/lib/action-answer";
import { setBoughtItemChoice, toggleParentPurchased, type BoughtTax } from "@/lib/actions/registry";
import { EditItemDialog } from "@/components/edit-item-dialog";
import { GiftDetailModal, type Purchase } from "@/components/gift-detail-modal";
import { MarkGiftedDialog } from "@/components/mark-gifted-dialog";
import { StoreRegistryLine } from "@/components/store-registry-line";
import { shareItemLink, useCopiedNotice } from "@/components/share-item-button";
import { leftToMarkGifted, ownerItemStatus, takenQuantity, type StoreBought } from "@/lib/gifts";
import { onShowItem } from "@/lib/show-item-event";
import { copyFor } from "@/lib/registry-copy";
import type { RetailerRegistry, StoreId } from "@/lib/retailers";
import type { PickableList } from "@/lib/list-look";
import { formatPrice } from "@/lib/money";
import { cx } from "@/lib/utils/cx";

interface ItemCardProps {
  item: {
    id: string;
    title: string;
    external_url: string | null;
    image_url: string | null;
    price: number | null;
    quantity_needed: number;
    quantity_fulfilled: number;
    is_essential: boolean;
    is_parent_purchased: boolean;
    guests_can_cover?: boolean;
    marked_gifted?: boolean;
    is_open_to_used: boolean;
    minimum_condition: string | null;
    notes: string | null;
    category_id: string | null;
    checklist_entry?: string | null;
    /** The picture picked for it when it has no photo (src/lib/gift-art.ts). */
    gift_art?: string | null;
    /** How many the owner's store registry says were bought (src/lib/store-purchases.ts). */
    store_bought?: StoreBought | null;
    /** Its gifts are hidden from the viewer, so it doesn't offer "Mark as gifted". */
    giftsHidden?: boolean;
  };
  registryId: string;
  isOwner?: boolean;
  categories?: { id: string; name: string }[];
  zipCode?: string;
  /** The list has no zip code, so the edit dialog asks for one when the item is marked as bought. */
  askForZip?: boolean;
  highlightId?: string;
  purchases?: Purchase[];
  /** Who gave what is hidden from the list's owner. The gifts shown are ones that were revealed. */
  giftsHiddenFromOwner?: boolean;
  selfPurchaseButtonLabel?: string;
  registryType?: "baby" | "personal";
  eventType?: string | null;
  /** The owner's linked store registries, for baby registries. They name the
   *  store registry the item's link counts toward, and go to the edit
   *  dialog's store link notice. Leave unset to show neither. */
  linkedRegistries?: RetailerRegistry[];
  storesWithRegistryLinks?: StoreId[];
  /** The titles of the owner's other lists this item is on, if any. */
  otherLists?: string[];
  /** The ids of those lists. */
  otherListIds?: string[];
  /** The owner's other lists, to add the item to or move it to. Unset for co-managers. */
  ownerLists?: PickableList[];
  /**
   * The item's own link and the list's title, for "Share" in the "…" menu
   * (src/lib/item-share.ts). Unset on a private list, whose link opens for
   * nobody else.
   */
  share?: { path: string; listTitle: string };
  /**
   * The support team's copy: the title opens the store's page, the tag opens
   * who gave it, and the "…" menu holds only Share and Shop. Nothing on it
   * changes the item.
   */
  readOnly?: boolean;
}

/** The item's store link if it's a web address, which is all the support team's copy may open. */
function webLink(url: string | null): string | null {
  return url && /^https?:\/\//i.test(url.trim()) ? url.trim() : null;
}

export function ItemCard({ item, registryId, isOwner, categories = [], zipCode, askForZip, highlightId, purchases, giftsHiddenFromOwner, selfPurchaseButtonLabel = "Mark as already bought", registryType = "baby", eventType = null, linkedRegistries, storesWithRegistryLinks, otherLists, otherListIds, ownerLists, share, readOnly = false }: ItemCardProps) {
  const [toggling, startToggle] = useTransition();
  const [editOpen, setEditOpen] = useState(false);
  const [giftDetailOpen, setGiftDetailOpen] = useState(false);
  const [markGiftedOpen, setMarkGiftedOpen] = useState(false);
  // The setup card's "Show me" opened the dialog, on what the guest options mean.
  const [showGuestHelp, setShowGuestHelp] = useState(false);
  const [copied, showCopied] = useCopiedNotice();
  const [shareFailed, setShareFailed] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const isHighlighted = highlightId === item.id;
  const canEdit = isOwner && !readOnly;
  const storeUrl = readOnly ? webLink(item.external_url) : item.external_url;
  const isFulfilled = takenQuantity(item) >= item.quantity_needed;
  // The app's item row shows the same status (src/lib/gifts.ts).
  const status = ownerItemStatus(item, purchases, copyFor({ registryType, eventType: eventType as never }).selfPurchasedOwnerTag);
  const hasGifts = (purchases || []).some((p) => p.status !== "cancelled");
  // Any item with some left to give can be marked as gifted, bought or not.
  const leftToMark = item.giftsHidden ? 0 : leftToMarkGifted(item, purchases);
  const markGifted: RowAction[] = leftToMark > 0 ? [{ id: "gifted", label: "Mark as gifted", icon: Gift }] : [];

  useEffect(() => {
    if (isHighlighted && cardRef.current) {
      cardRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [isHighlighted]);

  useEffect(() => {
    if (!canEdit) return;
    return onShowItem(item.id, () => {
      cardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      setShowGuestHelp(true);
      setEditOpen(true);
    });
  }, [canEdit, item.id]);

  // The action returns before the page's updated item arrives. In a
  // transition, `toggling` stays true until the new item is on screen, so the
  // card doesn't show the old button again in between.
  // Marking it as bought here adds the list's estimated sales tax to the
  // price, as the dialogs do, and unmarking it here takes that tax off again.
  const [addedTax, setAddedTax] = useState<BoughtTax | null>(null);
  const handleToggleParentPurchased = () => {
    startToggle(async () => {
      if (item.is_parent_purchased) {
        const result = await answerFrom(toggleParentPurchased(item.id, registryId, false, { removeTax: addedTax }));
        if ("error" in result) toast.error(result.error);
        else setAddedTax(null);
      } else {
        // Trying again could add the tax to the price twice.
        const result = await answerFrom(
          toggleParentPurchased(item.id, registryId, true, { addTax: true }),
          MAY_HAVE_SAVED,
        );
        if ("error" in result) toast.error(result.error);
        setAddedTax("tax" in result && result.tax ? result.tax : null);
      }
    });
  };

  // For an item the owner bought: whether guests can cover it, and whether it
  // counts as gifted (src/lib/gifts.ts). Either can change at any time.
  const handleBoughtChoice = (choice: { guestsCanCover?: boolean; markedGifted?: boolean }) => {
    startToggle(async () => {
      const result = await answerFrom(setBoughtItemChoice(item.id, registryId, choice));
      if (result.error) toast.error(result.error);
    });
  };

  // What the card's "…" menu offers the owner. The app's item row offers the
  // same (mobile/src/components/item-row.tsx).
  const viewActions: RowAction[] = [
    ...(share ? [{ id: "share", label: "Share", icon: Share2 }] : []),
    ...(storeUrl ? [{ id: "shop", label: "Shop", icon: ExternalLink }] : []),
  ];
  const ownerActions: RowAction[] = readOnly ? viewActions : [
    ...viewActions,
    ...(item.is_parent_purchased
      ? [
          ...(item.marked_gifted
            ? [{ id: "not-gifted", label: "Mark as not gifted", icon: Undo2 }]
            : [
                ...markGifted,
                item.guests_can_cover === false
                  ? { id: "allow-cover", label: "Let guests cover it", icon: HandCoins }
                  : { id: "stop-cover", label: "Don't let guests cover it", icon: CircleOff },
              ]),
          { id: "unbought", label: "Mark as unpurchased", icon: Undo2 },
        ]
      : [
          ...markGifted,
          ...(!isFulfilled ? [{ id: "bought", label: selfPurchaseButtonLabel, icon: ShoppingBag }] : []),
        ]),
  ];

  // For the owner, a click anywhere on the card opens the item to edit. The
  // title is the button that does it, so keyboards can too (see
  // clickable-card in globals.css). On the support team's copy, the title is
  // a link to the store's page instead.
  return (
    <>
    <Card
      ref={cardRef}
      className={cx(
        "py-0 gap-0 rounded-2xl",
        (canEdit || (readOnly && storeUrl)) && "group/card clickable-card",
        item.is_parent_purchased && "bg-secondary",
      )}
      style={isHighlighted ? { animation: "highlight-pulse 1.5s ease-in-out 3" } : undefined}
    >
      <CardContent className="flex h-full flex-col justify-between gap-4 p-4">
        <div className="flex gap-3">
          {/* A fulfilled item fades its image, not the whole card, so its text keeps 4.5:1 contrast. */}
          <div className={`relative size-[106px] shrink-0 ${isFulfilled && !item.is_parent_purchased ? "opacity-60" : ""}`}>
            {item.image_url ? (
              <div className="flex size-[106px] items-center justify-center rounded-[10px] bg-tertiary">
                {/* Photos load as they near the screen (see item-image.tsx). */}
                <img
                  src={item.image_url}
                  alt={item.title}
                  loading="lazy"
                  decoding="async"
                  className="size-[106px] rounded-[10px] object-cover"
                />
              </div>
            ) : (
              <ItemImage
                imageUrl={null}
                title={item.title}
                categoryName={categories.find((c) => c.id === item.category_id)?.name}
                giftArt={item.gift_art}
                size="md"
                className="!size-[106px] !rounded-[10px]"
              />
            )}
          </div>

          <div className="flex-1 min-w-0 flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2 min-w-0">
              <h3 className="text-sm font-medium min-w-0 flex-1 break-words">
                {readOnly && storeUrl ? (
                  <a href={storeUrl} target="_blank" rel="noopener noreferrer" className="card-link block">
                    {item.title}
                  </a>
                ) : canEdit ? (
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => setEditOpen(true)}
                    className="card-link block w-full cursor-pointer text-left"
                  >
                    {item.title}
                  </button>
                ) : (
                  item.title
                )}
              </h3>
              <div className="min-w-0 max-w-[45%] shrink">
                {status.tag?.kind === "purchased-by-you" && (
                  <Tag variant="purchased-by-you" className="max-w-full overflow-hidden text-ellipsis block">{status.tag.label}</Tag>
                )}
                {status.tag && status.tag.kind !== "purchased-by-you" && (
                  hasGifts ? (
                    // Opens who gave it, not the editor.
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => setGiftDetailOpen(true)}
                      className="card-action block max-w-full cursor-pointer rounded-full outline-focus-ring hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      <Tag variant={status.tag.kind} className="max-w-full overflow-hidden text-ellipsis block">
                        {status.tag.label}
                      </Tag>
                    </button>
                  ) : (
                    <Tag variant="gifted">{status.tag.label}</Tag>
                  )
                )}
              </div>
            </div>

            {(item.is_essential || item.is_open_to_used) && (
              <div className="flex w-full min-w-0 gap-2.5 flex-wrap">
                {item.is_essential && (
                  <Tag variant="most-wanted">Most wanted</Tag>
                )}
                {item.is_open_to_used && (
                  <UsedConditionTag condition={item.minimum_condition} />
                )}
              </div>
            )}

            <div className="flex items-center gap-2.5">
              {item.price && (
                <span className="text-sm font-semibold">
                  {formatPrice(item.price)}
                </span>
              )}
              {status.quantity && <span className="text-xs">{status.quantity}</span>}
            </div>

            {/* Gifts of an item the owner bought go as money, not through the link. */}
            {linkedRegistries && !item.is_parent_purchased && (
              <StoreRegistryLine
                url={item.external_url}
                linkedStores={linkedRegistries.map((r) => r.store)}
              />
            )}

            {item.notes && (
              <p className="text-sm whitespace-pre-line">{item.notes}</p>
            )}

            {isOwner && otherLists && otherLists.length > 0 && (
              <p className="text-xs text-tertiary">
                Also on {otherLists.length <= 2 ? otherLists.join(" and ") : `${otherLists[0]} and ${otherLists.length - 1} more lists`}
              </p>
            )}
          </div>
        </div>

        {/* The store link and "bought it myself" are in a "…" menu, not
            buttons, so a list of items doesn't show the same two buttons on
            every card. The app has them in each item's long-press menu. */}
        {isOwner && ownerActions.length > 0 && (
          <div className="flex items-center justify-end gap-2">
            {toggling ? (
              <span className="text-xs text-tertiary">Saving…</span>
            ) : (
              <span role="status" className="text-xs">
                {copied ? (
                  <span className="font-medium text-success-primary">Link copied</span>
                ) : shareFailed ? (
                  <span className="text-error-primary">Couldn&apos;t copy the link</span>
                ) : null}
              </span>
            )}
            <RowActionsMenu
              label={`More actions for ${item.title}`}
              actions={ownerActions}
              disabled={toggling}
              className="card-action"
              onAction={(id) => {
                if (id === "share" && share) {
                  setShareFailed(false);
                  void shareItemLink(share.path, item.title, share.listTitle).then((result) => {
                    if (result === "copied") showCopied();
                    if (result === "failed") setShareFailed(true);
                  });
                }
                else if (id === "shop") window.open(storeUrl!, "_blank", "noopener,noreferrer");
                else if (id === "gifted") setMarkGiftedOpen(true);
                else if (id === "not-gifted") handleBoughtChoice({ markedGifted: false });
                else if (id === "allow-cover") handleBoughtChoice({ guestsCanCover: true });
                else if (id === "stop-cover") handleBoughtChoice({ guestsCanCover: false });
                else handleToggleParentPurchased();
              }}
            />
          </div>
        )}
      </CardContent>
    </Card>
    {canEdit && (
      <EditItemDialog
        item={item}
        registryId={registryId}
        categories={categories}
        zipCode={zipCode}
        askForZip={askForZip}
        showGuestHelp={showGuestHelp}
        registryType={registryType}
        eventType={eventType as never}
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) setShowGuestHelp(false);
        }}
        linkedRegistries={linkedRegistries}
        storesWithRegistryLinks={storesWithRegistryLinks}
        otherLists={otherLists}
        otherListIds={otherListIds}
        ownerLists={ownerLists}
        onMarkGifted={leftToMark > 0 ? () => setMarkGiftedOpen(true) : undefined}
        gifts={purchases}
        giftDetailsOnly={giftsHiddenFromOwner}
      />
    )}
    {purchases && purchases.length > 0 && (
      <GiftDetailModal
        open={giftDetailOpen}
        onOpenChange={setGiftDetailOpen}
        itemTitle={item.title}
        purchases={purchases}
        // Without the list, the gifts show with no way to change them.
        registryId={readOnly ? undefined : registryId}
        className={readOnly ? "ph-no-capture" : undefined}
        left={leftToMarkGifted(item, purchases)}
        detailsOnly={giftsHiddenFromOwner}
      />
    )}
    {canEdit && leftToMark > 0 && (
      <MarkGiftedDialog
        open={markGiftedOpen}
        onOpenChange={setMarkGiftedOpen}
        item={item}
        registryId={registryId}
        left={leftToMark}
      />
    )}
    </>
  );
}
