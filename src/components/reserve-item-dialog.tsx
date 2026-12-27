"use client";

import { useEffect, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Check, Clock, Copy, ExternalLink, Gift } from "lucide-react";
import { Mail01 } from "@untitledui/icons";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/base/input/input";
import { QuantityField } from "@/components/base/input/quantity-field";
import { TextArea } from "@/components/base/textarea/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { answerFrom } from "@/lib/action-answer";
import {
  confirmGift,
  releaseGift,
  reserveItem,
  type ReserveItemResult,
} from "@/lib/actions/registry";
import { NO_CONFIRMATION_EMAIL } from "@/lib/account-levels";
import { formatPrice } from "@/lib/money";
import {
  DEFAULT_GIFT_HOLD_HOURS,
  holdLength,
  type GiftHold,
  type GiftLinkStep,
  type MyItemGift,
} from "@/lib/gifts";
import { giftNoticeText, giftSightText, messageSightText } from "@/lib/gift-sight";
import { useGiftSight } from "@/components/gift-sight-context";
import { useGuestPrefill } from "@/components/guest-prefill-context";
import { hostName, storeLinkRow } from "@/components/see-at-store-link";
import { AccountPrompt, useAccountOffer } from "@/components/account-prompt";
import { AgreeToTerms } from "@/components/agree-to-terms";
import { useAddressAsk } from "@/components/address-ask";
import { ItemPhotoPanel } from "@/components/item-image";
import { ReservedUntil } from "@/components/reserved-until";
import { ADDRESS_REQUEST_WORDS } from "@/lib/address-requests";
import { LIST_OWNER, midSentence } from "@/lib/registry-copy";
import { storeToReopen } from "@/lib/retailers";

// Giving an item (shop-first flow):
// 1. Clicking "Gift this" opens a lightweight overview of the item and its
//    shipping details with a direct "Shop at <store>" link — no form or
//    reservation required just to browse or buy.
// 2. Returning from the store tab asks whether they bought it. "Yes, I bought
//    it" collects their name/email once and marks the gift bought immediately.
// 3. Guests buying later, buying in person, or needing the owner's private
//    shipping address first can optionally reserve the item for the list's
//    hold length, then come back to confirm or cancel cleanly.
// 4. When the list has no address, a guest can ask its owner for it. The
//    address goes to the guest's email, never to this dialog.

type Step =
  | "shop"
  | "returned"
  | "reserve"
  | "already"
  | "buy"
  | "confirm"
  | "notyet"
  | "done"
  | "release"
  | "details"
  | "ended"
  | "ask"
  | "asked";

/** Where a link from a guest's email opens the dialog. */
export interface OpenGift {
  itemId: string;
  step: GiftLinkStep | "ended";
}

export interface GiftActions {
  reserve: (formData: FormData) => Promise<ReserveItemResult>;
  confirm: (purchaseId: string) => Promise<{ error?: string; confirmationSkipped?: true }>;
  release: (purchaseId: string) => Promise<{ error?: string }>;
}

/** What a custom trigger (the reservation banner) can do. */
export interface GiftTriggerControls {
  openAt: (step: "buy" | "confirm" | "release" | "details") => void;
  /** Saves the gift as bought, then shows the thank-you step. */
  confirmNow: () => void;
  busy: boolean;
}

const SERVER_ACTIONS: GiftActions = {
  reserve: reserveItem,
  confirm: confirmGift,
  release: releaseGift,
};

export interface ReserveItemDialogProps {
  item: {
    id: string;
    title: string;
    price: number | null;
    quantity_needed: number;
    quantity_fulfilled: number;
    external_url?: string | null;
    image_url?: string | null;
  };
  parentName?: string;
  /** This visitor's gift on the item, if they have one. */
  gift?: MyItemGift | null;
  /** Only set for visitors the server has matched to a gift on this registry;
   *  a new reservation gets it back from the action instead. */
  shippingAddress?: string;
  /** True when the list has a shipping address on file, even before this visitor unlocks it. */
  hasShippingAddress?: boolean;
  /** Set when the item's link is from a store where the owner has their own
   *  registry. That store has the owners' address, so there's no address step. */
  registryStoreName?: string;
  /** The store's name, like "Amazon". Falls back to the link's host. */
  storeName?: string;
  /** The list the guest is on and how long it holds a gift. Without it, the item's home list decides, and the dialog says 24 hours. */
  hold?: GiftHold;
  /** The demo and stories pass their own. */
  actions?: Partial<GiftActions>;
  /** Opens the dialog at this step on load, from a link in the guest's email. */
  initialStep?: OpenGift["step"];
  /** Replaces the card's buttons, as the reservation banner does. */
  renderTrigger?: (controls: GiftTriggerControls) => React.ReactNode;
  /** Opens the group gift dialog in place of this one. Left out when the guest can't start one. */
  onGroupGift?: () => void;
  /** On a clickable card: a click anywhere on it does what the main button does. */
  wholeCard?: boolean;
}

function ShipTo({ address, copyable = true }: { address: string; copyable?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard
      ?.writeText(address)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  };
  return (
    <div className="rounded-lg border border-primary bg-secondary p-3.5 text-left">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-medium text-tertiary">Ship to</p>
          <p className="whitespace-pre-line text-sm text-primary">{address}</p>
        </div>
        {copyable && (
          <button
            type="button"
            onClick={copy}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-primary bg-primary px-2.5 py-1.5 text-xs font-medium text-brand-tertiary transition-colors hover:bg-secondary hover:text-brand-secondary max-sm:min-h-9"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied!" : "Copy"}
          </button>
        )}
      </div>
    </div>
  );
}

/** Compact item summary kept visible across follow-up steps so guests stay oriented. */
function CompactItemStrip({
  item,
  shopName,
  registryStoreName,
}: {
  item: ReserveItemDialogProps["item"];
  shopName?: string;
  registryStoreName?: string;
}) {
  const meta = [
    item.price ? formatPrice(item.price) : null,
    shopName ? (registryStoreName ? `${registryStoreName} registry` : shopName) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex items-center gap-3 rounded-lg border border-secondary bg-secondary/60 p-2.5 text-left">
      {item.image_url ? (
        <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-primary p-1 dark:bg-gray-50">
          <img
            src={item.image_url}
            alt={item.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-contain mix-blend-multiply"
          />
        </div>
      ) : (
        <div className="flex size-12 shrink-0 items-center justify-center rounded-md bg-secondary text-tertiary" aria-hidden="true">
          <Gift className="h-5 w-5" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-primary">{item.title}</p>
        {meta ? <p className="truncate text-xs text-tertiary">{meta}</p> : null}
      </div>
    </div>
  );
}

// Text buttons get a 44px tap target on phones.
const textButton =
  "inline-flex items-center justify-center text-sm font-medium text-brand-tertiary underline-offset-2 hover:underline disabled:opacity-50 max-sm:min-h-11 max-sm:px-2";
const mutedTextButton =
  "inline-flex items-center justify-center text-sm font-medium text-tertiary underline-offset-2 hover:text-secondary hover:underline disabled:opacity-50 max-sm:min-h-11 max-sm:px-2";
const dangerTextButton =
  "inline-flex items-center justify-center text-sm font-medium text-error-primary underline-offset-2 hover:underline disabled:opacity-50 max-sm:min-h-11 max-sm:px-2";
const noteText = "text-center text-xs text-tertiary";
const infoCallout = "rounded-lg border border-secondary bg-secondary/60 px-3.5 py-2.5 text-left text-sm text-secondary";

/**
 * Makes a click anywhere on the card do what its main button does (card-link
 * in globals.css). The button stays the one keyboards and screen readers use.
 */
export function CardClickLayer({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-hidden="true"
      tabIndex={-1}
      className="card-link absolute inset-0"
      onClick={onClick}
    />
  );
}

export function ReserveItemDialog({
  item,
  parentName = LIST_OWNER,
  gift: giftProp = null,
  shippingAddress,
  hasShippingAddress,
  registryStoreName,
  storeName,
  hold,
  actions,
  initialStep,
  renderTrigger,
  onGroupGift,
  wholeCard,
}: ReserveItemDialogProps) {
  const act: GiftActions = { ...SERVER_ACTIONS, ...actions };
  // A guest from an event invitation: their name and email start filled in.
  const prefill = useGuestPrefill();
  // What the owner sees of the gift, and who it's from.
  const giftSight = useGiftSight(item.id);
  const sight = giftSight && giftSightText(parentName, giftSight);
  // Whether the owner hears about it now, and when they read the message.
  const notice = giftSight && giftNoticeText(parentName, giftSight);
  const messageHint = (giftSight && messageSightText(parentName, giftSight)) || undefined;
  // Signed out: the forms ask the guest to agree to the terms, and the
  // thank-you step offers a free account. No offer for a secret giver, whose
  // gift is saved without their email, so no account finds it.
  const accountOffer = useAccountOffer();
  const offerAccount = accountOffer && !prefill?.secretGiver ? accountOffer : null;
  // Null when guests can't ask for the address. A Secret Santa can't: the
  // request would name them.
  const pageAsk = useAddressAsk();
  const addressAsk = prefill?.secretGiver ? null : pageAsk;
  const [giverEmail, setGiverEmail] = useState<string | null>(null);
  const [giverName, setGiverName] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("shop");
  const [gift, setGift] = useState<MyItemGift | null>(giftProp);
  const [address, setAddress] = useState(shippingAddress);
  // The confirmation for the last thing saved was over a limit, so it never went.
  const [emailSkipped, setEmailSkipped] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // Where "Back" goes from the reserve / already-bought form.
  const [formBackTo, setFormBackTo] = useState<"shop" | "returned">("shop");
  // Where "Keep reservation" / "Keep it" goes back to from the cancel step.
  const [releaseFrom, setReleaseFrom] = useState<Step | null>(null);
  // Where asking for the address goes back to.
  const [askFrom, setAskFrom] = useState<Step>("shop");
  const leftForStore = useRef(false);
  // Whether "Did you buy it?" is showing because they came back from the store.
  const [backFromStore, setBackFromStore] = useState(false);

  const remaining = item.quantity_needed - item.quantity_fulfilled;
  const shopName = item.external_url
    ? registryStoreName || storeName || hostName(item.external_url)
    : undefined;
  const holdTime = holdLength(hold?.hours ?? DEFAULT_GIFT_HOLD_HOURS);
  const listHasAddress = Boolean(address) || Boolean(hasShippingAddress);

  // The page refreshes after each action, and its data wins.
  const giftKey = giftProp ? `${giftProp.purchaseId}:${giftProp.status}` : "";
  useEffect(() => {
    setGift(giftProp);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [giftKey]);
  useEffect(() => {
    if (shippingAddress) setAddress(shippingAddress);
  }, [shippingAddress]);

  const openAt = (next: Step) => {
    setError("");
    setReleaseFrom(null);
    setFormBackTo("shop");
    leftForStore.current = false;
    setBackFromStore(false);
    setStep(next);
    setOpen(true);
  };

  const goToForm = (target: "reserve" | "already", backTo: "shop" | "returned") => {
    setError("");
    setFormBackTo(backTo);
    setStep(target);
  };

  const goToRelease = () => {
    setError("");
    setReleaseFrom(step);
    setStep("release");
  };

  // A link from the guest's email opens the dialog at a step, once.
  useEffect(() => {
    if (!initialStep) return;
    if (initialStep === "ended") openAt("ended");
    else if (giftProp && initialStep === "release") openAt("release");
    else if (giftProp?.status === "reserved") openAt(initialStep);
    else if (giftProp) openAt("details");
    else return;
    // Drop the step from the address so a reload doesn't open it again.
    const url = new URL(window.location.href);
    url.searchParams.delete("gift");
    url.searchParams.delete("step");
    window.history.replaceState(null, "", url.toString());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back from the store tab: ask whether they bought it.
  useEffect(() => {
    if (!open || (step !== "shop" && step !== "buy")) return;
    const onVisible = () => {
      if (document.visibilityState === "visible" && leftForStore.current) {
        leftForStore.current = false;
        setBackFromStore(true);
        setStep(step === "shop" ? "returned" : "confirm");
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [open, step]);

  useEffect(() => {
    if (!open || step !== "done") return;
    const defaults = {
      spread: 60,
      ticks: 100,
      gravity: 0.8,
      decay: 0.94,
      startVelocity: 30,
      disableForReducedMotion: true,
      // Mint, teal, sunshine, coral and blush from the brand palette
      // (src/styles/theme.css). canvas-confetti needs literal hex values.
      colors: ["#09c69a", "#004659", "#fae421", "#fe4c4d", "#f9b8b9"],
    };
    confetti({ ...defaults, particleCount: 40, origin: { x: 0.2, y: 0.6 }, angle: 60 });
    confetti({ ...defaults, particleCount: 40, origin: { x: 0.8, y: 0.6 }, angle: 120 });
  }, [open, step]);

  const handleSubmit = async (formData: FormData) => {
    setLoading(true);
    setError("");
    formData.set("itemId", item.id);
    if (hold) formData.set("listId", hold.listId);
    if (step === "already") formData.set("alreadyBought", "1");
    setGiverEmail(String(formData.get("buyerEmail") ?? "").trim() || null);
    setGiverName(String(formData.get("buyerName") ?? "").trim() || null);

    const result = await answerFrom(
      act.reserve(formData),
      "Your gift may have been saved. Reload the page to check before you try again.",
    );
    setLoading(false);
    if (!result || "error" in result) {
      setError(result?.error ?? "Couldn't save this gift. Try again.");
      return;
    }
    setGift({
      purchaseId: result.purchaseId,
      status: result.status,
      reservedUntil: result.reservedUntil,
      quantity: parseInt(formData.get("quantity") as string) || 1,
    });
    setEmailSkipped(Boolean(result.confirmationSkipped));
    if (result.shippingAddress) setAddress(result.shippingAddress);
    if (result.status === "purchased") setStep("done");
    else setStep("buy");
  };

  const onSubmitForm = (e: React.FormEvent<HTMLFormElement>) => {
    // onSubmit, not action: an action's state updates wait for it to finish,
    // so the button wouldn't show "Reserving..." or stop a second submit.
    e.preventDefault();
    if (loading) return;
    void handleSubmit(new FormData(e.currentTarget));
  };

  const handleAsk = async (formData: FormData) => {
    if (!addressAsk) return;
    const name = String(formData.get("askerName") ?? "").trim();
    const email = String(formData.get("askerEmail") ?? "").trim();
    setLoading(true);
    setError("");
    const result = await addressAsk.ask({ name, email });
    setLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setGiverName(name);
    setGiverEmail(email);
    setStep("asked");
  };

  const handleConfirm = async () => {
    if (!gift) return;
    setLoading(true);
    setError("");
    const result = await answerFrom(act.confirm(gift.purchaseId));
    setLoading(false);
    if (result?.error) {
      setError(result.error);
      return;
    }
    setEmailSkipped(Boolean(result?.confirmationSkipped));
    setGift({ ...gift, status: "purchased", reservedUntil: null });
    setStep("done");
  };

  const confirmNow = async () => {
    if (!gift || loading) return;
    setLoading(true);
    setError("");
    const result = await answerFrom(act.confirm(gift.purchaseId));
    setLoading(false);
    if (result?.error) {
      setError(result.error);
      setReleaseFrom(null);
      setStep("confirm");
      setOpen(true);
      return;
    }
    setEmailSkipped(Boolean(result?.confirmationSkipped));
    setGift({ ...gift, status: "purchased", reservedUntil: null });
    setStep("done");
    setOpen(true);
  };

  const handleRelease = async () => {
    if (!gift) return;
    setLoading(true);
    setError("");
    const result = await answerFrom(act.release(gift.purchaseId));
    setLoading(false);
    if (result?.error) {
      setError(result.error);
      return;
    }
    setGift(null);
    setOpen(false);
  };

  const close = () => setOpen(false);
  const errorLine = error ? <p className="text-sm text-error-primary">{error}</p> : null;
  const until = gift?.reservedUntil ? <ReservedUntil iso={gift.reservedUntil} /> : null;
  const reopenStore = backFromStore ? storeToReopen(item.external_url) : null;
  const reopenLine = reopenStore && item.external_url && (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-secondary pt-3 text-sm text-tertiary">
      <span>Didn&apos;t see the item on {reopenStore.name}?</span>
      <a
        href={item.external_url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center font-medium text-brand-tertiary underline-offset-2 hover:underline max-sm:min-h-11"
      >
        Open it again
      </a>
    </div>
  );

  const newTabNote = shopName ? (
    <p className={noteText}>Opens in a new tab. Come back here after checkout.</p>
  ) : null;

  const renderShippingBlock = (allowReserveToView: boolean) => {
    if (registryStoreName) {
      return (
        <div className={infoCallout}>
          On {midSentence(parentName)}&apos;s {registryStoreName} registry — {registryStoreName} already has their
          address.
        </div>
      );
    }
    if (address) {
      return <ShipTo address={address} copyable />;
    }
    if (allowReserveToView && listHasAddress) {
      return (
        <div className={`${infoCallout} flex flex-wrap items-center justify-between gap-2`}>
          <span>Need where to ship it? Reserve this gift to view {midSentence(parentName)}&apos;s address.</span>
          <button
            type="button"
            className={`${textButton} shrink-0`}
            onClick={() => goToForm("reserve", "shop")}
          >
            View address
          </button>
        </div>
      );
    }
    if (addressAsk?.askedAs) {
      return <div className={`${infoCallout} break-words`}>{ADDRESS_REQUEST_WORDS.waiting(parentName, addressAsk.askedAs)}</div>;
    }
    if (addressAsk) {
      return (
        <div className={`${infoCallout} flex flex-wrap items-center justify-between gap-2`}>
          <span>{ADDRESS_REQUEST_WORDS.none(parentName)}</span>
          <button
            type="button"
            className={`${textButton} shrink-0`}
            aria-label={ADDRESS_REQUEST_WORDS.askLabel(parentName)}
            onClick={() => {
              setError("");
              setAskFrom(step);
              setStep("ask");
            }}
          >
            {ADDRESS_REQUEST_WORDS.ask}
          </button>
        </div>
      );
    }
    return (
      <div className={infoCallout}>
        {prefill?.secretGiver
          ? "No shipping address on file. Bring it to the gift exchange, or ask the host."
          : ADDRESS_REQUEST_WORDS.none(parentName)}
      </div>
    );
  };

  // On a clickable card the buttons sit above the click layer, so they keep
  // their own hover and press, and a test's click lands on the button.
  const ownClick = wholeCard ? "card-action w-full" : undefined;
  // The buttons on the card, or the banner's.
  let trigger: React.ReactNode = null;
  if (renderTrigger) {
    trigger = renderTrigger({ openAt, confirmNow: () => void confirmNow(), busy: loading });
  } else if (!gift) {
    if (remaining > 0) {
      trigger = (
        <>
          {wholeCard && <CardClickLayer onClick={() => openAt("shop")} />}
          <Button className={ownClick} onClick={() => openAt("shop")}>
            <span className="inline-flex items-center gap-1.5">
              <Gift className="h-4 w-4 shrink-0" />
              Gift this
            </span>
          </Button>
        </>
      );
    }
  } else if (gift.status === "reserved") {
    trigger = (
      <div className={wholeCard ? "flex w-full items-center gap-3" : "flex items-center gap-3"}>
        {wholeCard && <CardClickLayer onClick={() => openAt("buy")} />}
        <button type="button" className={`${mutedTextButton} card-action`} onClick={() => openAt("release")}>
          Cancel
        </button>
        <Button className={ownClick} onClick={() => openAt("buy")}>
          Complete gift
        </Button>
      </div>
    );
  } else {
    trigger = (
      <>
        {wholeCard && <CardClickLayer onClick={() => openAt("details")} />}
        <button type="button" className={`${textButton} ${ownClick ?? ""}`} onClick={() => openAt("details")}>
          View your gift
        </button>
      </>
    );
  }

  const groupGiftRow = onGroupGift && (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-secondary pt-3 text-sm text-tertiary">
      <span>Going in on it with friends?</span>
      <button
        type="button"
        className={textButton}
        onClick={() => {
          setOpen(false);
          onGroupGift();
        }}
      >
        Start a group gift
      </button>
    </div>
  );

  let content: React.ReactNode = null;

  if (step === "shop") {
    const copyAndGo = !registryStoreName && !!address && !!item.external_url;
    content = (
      <div className="space-y-4">
        <DialogHeader className="pr-8">
          <DialogTitle>Gift the {item.title}</DialogTitle>
          <DialogDescription>
            {item.external_url
              ? "Buy it at the store, then come back to let us know."
              : "Buy it anywhere you like, then let us know."}
          </DialogDescription>
        </DialogHeader>
        <ItemPhotoPanel imageUrl={item.image_url} title={item.title}>
          {item.price || shopName ? (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
              <span className="text-secondary">
                {item.price ? <span className="font-semibold text-primary">{formatPrice(item.price)}</span> : null}
                {item.price && shopName ? " · " : null}
                {shopName ? (registryStoreName ? `On their ${registryStoreName} registry` : `From ${shopName}`) : null}
              </span>
            </div>
          ) : null}
        </ItemPhotoPanel>
        {renderShippingBlock(true)}
        {item.external_url ? (
          <>
            <div className="space-y-2">
              <a
                href={item.external_url}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ className: "w-full" })}
                onClick={() => {
                  if (copyAndGo && address) navigator.clipboard?.writeText(address).catch(() => {});
                  leftForStore.current = true;
                }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <ExternalLink className="h-4 w-4 shrink-0" />
                  {copyAndGo ? `Copy address & shop at ${shopName}` : `Shop at ${shopName}`}
                </span>
              </a>
              {newTabNote}
            </div>
            <Button variant="outline" className="w-full" onClick={() => goToForm("already", "shop")}>
              I already bought this
            </Button>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-secondary pt-3 text-sm text-tertiary">
              <span>Buying later or in person?</span>
              <button type="button" className={textButton} onClick={() => goToForm("reserve", "shop")}>
                Reserve for {holdTime}
              </button>
            </div>
            {groupGiftRow}
          </>
        ) : (
          <div className="grid gap-2">
            <Button className="w-full" onClick={() => goToForm("already", "shop")}>
              I bought this
            </Button>
            <Button variant="outline" className="w-full" onClick={() => goToForm("reserve", "shop")}>
              Reserve for {holdTime}
            </Button>
            {groupGiftRow && <div className="pt-2">{groupGiftRow}</div>}
          </div>
        )}
      </div>
    );
  } else if (step === "returned") {
    content = (
      <div className="space-y-4">
        <DialogHeader className="pr-8">
          <DialogTitle>Did you buy the {item.title}?</DialogTitle>
          <DialogDescription>
            Let us know so nobody else buys a duplicate.{notice ? ` ${notice}` : ""}
          </DialogDescription>
        </DialogHeader>
        <CompactItemStrip item={item} shopName={shopName} registryStoreName={registryStoreName} />
        <div className="grid gap-2">
          <Button className="w-full" onClick={() => goToForm("already", "returned")}>
            Yes, I bought it
          </Button>
          <Button variant="outline" className="w-full" onClick={() => goToForm("reserve", "returned")}>
            Not yet — reserve for {holdTime}
          </Button>
          <div className="flex justify-center pt-1">
            <button type="button" className={mutedTextButton} onClick={close}>
              No, just browsing
            </button>
          </div>
        </div>
        {reopenLine}
      </div>
    );
  } else if (step === "reserve" || step === "already") {
    // One form for both steps, so typed details survive switching between them.
    content = (
      <form onSubmit={onSubmitForm} className="space-y-4">
        {step === "reserve" ? (
          <DialogHeader className="pr-8">
            <DialogTitle>Reserve the {item.title}</DialogTitle>
            <DialogDescription>
              {!registryStoreName && !address && listHasAddress
                ? `We'll hold it for you for ${holdTime} and show you ${midSentence(parentName)}'s shipping address.`
                : `We'll hold it for you for ${holdTime} so nobody else buys it.`}{" "}
              No account required.
            </DialogDescription>
          </DialogHeader>
        ) : (
          <DialogHeader className="pr-8">
            <DialogTitle>Let us know you bought it</DialogTitle>
            <DialogDescription>
              {sight} No account required.
            </DialogDescription>
          </DialogHeader>
        )}
        <CompactItemStrip item={item} shopName={shopName} registryStoreName={registryStoreName} />
        <Input
          label="Your Name"
          name="buyerName"
          placeholder="Alex Kim"
          autoComplete="name"
          enterKeyHint="next"
          defaultValue={prefill?.name || undefined}
          isRequired
        />
        <Input
          label="Your Email"
          name="buyerEmail"
          type="email"
          placeholder="alex@example.com"
          autoComplete="email"
          enterKeyHint="next"
          icon={Mail01}
          defaultValue={prefill?.email || undefined}
          isRequired
        />
        {item.quantity_needed > 1 && (
          <QuantityField
            label="Quantity"
            name="quantity"
            max={Math.max(1, remaining)}
            defaultValue={1}
            hint={`${remaining} of ${item.quantity_needed} available to gift`}
          />
        )}
        <TextArea label="Message (optional)" name="message" placeholder="Congratulations!" rows={3} hint={messageHint} />
        {errorLine}
        <Button type="submit" className="w-full" disabled={loading}>
          {step === "already"
            ? loading
              ? "Saving..."
              : "Mark as bought"
            : loading
              ? "Reserving..."
              : `Reserve for ${holdTime}`}
        </Button>
        {accountOffer && <AgreeToTerms by="continuing" />}
        <div className="flex justify-center">
          <button type="button" className={textButton} onClick={() => setStep(formBackTo)}>
            Back
          </button>
        </div>
      </form>
    );
  } else if (step === "buy") {
    const copyAndGo = !registryStoreName && !!address && !!item.external_url;
    content = (
      <div className="space-y-4">
        <DialogHeader className="pr-8">
          <DialogTitle>Complete your gift</DialogTitle>
          {until && (
            <DialogDescription className="flex items-center justify-center gap-1.5 font-medium text-mint-800 dark:text-mint-300 sm:justify-start">
              <Check className="h-4 w-4 shrink-0" />
              <span>Reserved for you until {until}</span>
            </DialogDescription>
          )}
        </DialogHeader>
        <CompactItemStrip item={item} shopName={shopName} registryStoreName={registryStoreName} />
        {renderShippingBlock(false)}
        {item.external_url ? (
          <div className="space-y-2">
            {/* This click is how the dialog knows to ask "Did you buy it?"
                when the guest comes back. */}
            <a
              href={item.external_url}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ className: "w-full" })}
              onClick={() => {
                if (copyAndGo && address) navigator.clipboard?.writeText(address).catch(() => {});
                leftForStore.current = true;
              }}
            >
              <span className="inline-flex items-center gap-1.5">
                <ExternalLink className="h-4 w-4 shrink-0" />
                {copyAndGo ? `Copy address & shop at ${shopName}` : `Shop at ${shopName}`}
              </span>
            </a>
            {newTabNote}
            <Button variant="outline" className="w-full" onClick={() => setStep("confirm")}>
              I bought it
            </Button>
          </div>
        ) : (
          <Button className="w-full" onClick={() => setStep("confirm")}>
            I bought it
          </Button>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-secondary pt-3 text-xs text-tertiary">
          <span>{emailSkipped ? `${NO_CONFIRMATION_EMAIL} Come back to this page to finish.` : "We emailed you a link to finish later."}</span>
          <button
            type="button"
            className="inline-flex items-center justify-center text-xs font-medium text-error-primary underline-offset-2 hover:underline max-sm:min-h-11 max-sm:px-1"
            onClick={goToRelease}
          >
            Cancel reservation
          </button>
        </div>
      </div>
    );
  } else if (step === "confirm") {
    content = (
      <div className="space-y-4">
        <DialogHeader className="pr-8">
          <DialogTitle>Did you buy the {item.title}?</DialogTitle>
          {sight && <DialogDescription>{sight}</DialogDescription>}
        </DialogHeader>
        <CompactItemStrip item={item} shopName={shopName} registryStoreName={registryStoreName} />
        {errorLine}
        <div className="grid gap-2">
          <Button onClick={handleConfirm} disabled={loading}>
            {loading ? "Saving..." : "Yes, I bought it"}
          </Button>
          <Button variant="outline" onClick={() => setStep("notyet")} disabled={loading}>
            Not yet — keep reservation
          </Button>
          <div className="flex justify-center pt-1">
            <button type="button" className={dangerTextButton} onClick={goToRelease} disabled={loading}>
              Cancel reservation
            </button>
          </div>
        </div>
        {reopenLine}
      </div>
    );
  } else if (step === "notyet") {
    content = (
      <div className="flex flex-col items-center gap-4 py-2 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-sunshine-100 dark:border-sunshine-900 bg-sunshine-50 dark:bg-sunshine-400/10">
          <Clock className="h-8 w-8 text-primary" aria-hidden="true" />
        </span>
        <DialogTitle className="text-xl font-bold">Still reserved for you</DialogTitle>
        <p className="text-sm text-secondary">
          We&apos;ll hold the {item.title}
          {until ? <> until {until}</> : null} and email you a reminder before it ends.
        </p>
        <Button onClick={close}>Done</Button>
        <button type="button" className={dangerTextButton} onClick={goToRelease}>
          Cancel reservation
        </button>
      </div>
    );
  } else if (step === "done") {
    content = (
      <div className="flex flex-col items-center gap-4 py-2 text-center">
        <img
          src="/hero/panda.svg"
          alt=""
          className="h-28 w-28"
          style={{ animation: "celebration-bounce 1.2s ease-in-out infinite" }}
        />
        <DialogTitle className="text-xl font-bold text-primary">Thank you!</DialogTitle>
        <p className="text-secondary">
          {sight} {emailSkipped ? NO_CONFIRMATION_EMAIL : "We emailed you a copy. ❤️"}
        </p>
        <Button onClick={close}>Done</Button>
        {offerAccount && (
          <AccountPrompt
            variant="compact"
            context="gift"
            returnTo={offerAccount.returnTo}
            email={giverEmail ?? prefill?.email}
            name={giverName ?? prefill?.name}
          />
        )}
      </div>
    );
  } else if (step === "release") {
    const undo = gift?.status === "purchased";
    content = (
      <div className="space-y-4">
        <DialogHeader className="pr-8">
          <DialogTitle>
            {undo ? `Undo your gift of the ${item.title}?` : "Cancel your reservation?"}
          </DialogTitle>
          <DialogDescription>
            {undo
              ? "It goes back on the list for other guests."
              : `The ${item.title} will go back on the list for other guests.`}
          </DialogDescription>
        </DialogHeader>
        {errorLine}
        <DialogFooter sticky>
          <Button
            variant="outline"
            onClick={() => (releaseFrom ? setStep(releaseFrom) : close())}
            disabled={loading}
          >
            {undo ? "Keep it" : "Keep reservation"}
          </Button>
          <Button variant="destructive" onClick={handleRelease} disabled={loading}>
            {loading
              ? undo
                ? "Undoing..."
                : "Cancelling..."
              : undo
                ? "Undo gift"
                : "Cancel reservation"}
          </Button>
        </DialogFooter>
      </div>
    );
  } else if (step === "details") {
    content = (
      <div className="space-y-4">
        <DialogHeader className="pr-8">
          <DialogTitle>Your gift</DialogTitle>
          <DialogDescription>
            You&apos;re giving the {item.title}
            {gift && gift.quantity > 1 ? ` (×${gift.quantity})` : ""}. {sight}
          </DialogDescription>
        </DialogHeader>
        <ItemPhotoPanel imageUrl={item.image_url} title={item.title}>
          {storeLinkRow(item)}
        </ItemPhotoPanel>
        {!registryStoreName && (address ? <ShipTo address={address} /> : addressAsk ? renderShippingBlock(false) : null)}
        <div className="flex items-center justify-between gap-2">
          <button type="button" className={dangerTextButton} onClick={goToRelease}>
            Undo this gift
          </button>
          <Button onClick={close}>Done</Button>
        </div>
      </div>
    );
  } else if (step === "ask") {
    content = (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!loading) void handleAsk(new FormData(e.currentTarget));
        }}
        className="space-y-4"
      >
        <DialogHeader className="pr-8">
          <DialogTitle>{ADDRESS_REQUEST_WORDS.title(parentName)}</DialogTitle>
          <DialogDescription>{ADDRESS_REQUEST_WORDS.hint(parentName)}</DialogDescription>
        </DialogHeader>
        <Input
          label="Your Name"
          name="askerName"
          placeholder="Alex Kim"
          autoComplete="name"
          enterKeyHint="next"
          maxLength={80}
          defaultValue={giverName ?? (prefill?.name || undefined)}
          isRequired
        />
        <Input
          label="Your Email"
          name="askerEmail"
          type="email"
          placeholder="alex@example.com"
          autoComplete="email"
          enterKeyHint="send"
          icon={Mail01}
          hint={ADDRESS_REQUEST_WORDS.emailHint}
          defaultValue={giverEmail ?? (prefill?.email || undefined)}
          isRequired
        />
        {errorLine}
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? "Asking..." : ADDRESS_REQUEST_WORDS.submit}
        </Button>
        {accountOffer && <AgreeToTerms by="sending this" />}
        <div className="flex justify-center">
          <button
            type="button"
            className={textButton}
            onClick={() => {
              setError("");
              setStep(askFrom);
            }}
          >
            Back
          </button>
        </div>
      </form>
    );
  } else if (step === "asked") {
    content = (
      <div className="space-y-4">
        <DialogHeader className="pr-8">
          <DialogTitle>{ADDRESS_REQUEST_WORDS.askedTitle(parentName)}</DialogTitle>
          <DialogDescription className="break-words">
            {ADDRESS_REQUEST_WORDS.asked(addressAsk?.askedAs ?? giverEmail ?? "your email")}
          </DialogDescription>
        </DialogHeader>
        <CompactItemStrip item={item} shopName={shopName} registryStoreName={registryStoreName} />
        <Button className="w-full" onClick={() => setStep(askFrom)}>
          Back to the gift
        </Button>
      </div>
    );
  } else if (step === "ended") {
    content = (
      <div className="space-y-4">
        <DialogHeader className="pr-8">
          <DialogTitle>Your reservation ended</DialogTitle>
          <DialogDescription>
            The {item.title} went back on the list.{" "}
            {remaining > 0 ? "It's still available." : "Another guest has it now."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter sticky>
          <Button variant="outline" onClick={close}>
            Close
          </Button>
          {remaining > 0 && <Button onClick={() => setStep("shop")}>Gift this</Button>}
        </DialogFooter>
      </div>
    );
  }

  return (
    <>
      {trigger}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className={step === "done" || step === "notyet" ? "sm:max-w-sm" : undefined}>
          {content}
        </DialogContent>
      </Dialog>
    </>
  );
}
