// Giving an item on someone else's list, as a sheet: the website's gift
// dialog (src/components/reserve-item-dialog.tsx), with its steps and words.
//
// Shop-first flow:
// 1. Tapping "Gift this" shows the item and shipping details with a direct
//    "Shop at <store>" button — no form or reservation required to browse/buy.
// 2. Closing the in-app browser asks whether the guest bought it. "Yes, I
//    bought it" collects their name/email once and marks the gift bought.
// 3. Guests buying later, buying in person, or needing the owner's private
//    shipping address first can optionally reserve the item for the list's
//    hold length, then confirm or cancel cleanly.
// 4. When the list has no address, a guest can ask its owner for it. The
//    address goes to the guest's email, never to this sheet.

import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { useState, type ReactNode } from "react";
import { Modal, Platform, Pressable, StatusBar, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { NO_CONFIRMATION_EMAIL } from "@shared/account-levels";
import { giftNoticeText, giftSightText, messageSightText } from "@shared/gift-sight";
import { DEFAULT_GIFT_HOLD_HOURS, formatReservedUntil, holdLength, type MyItemGift } from "@shared/gifts";
import { ADDRESS_REQUEST_WORDS } from "@shared/address-requests";
import type { PublicListItem, PublicListPageData } from "@shared/public-list-page-types";

import { AccountPrompt } from "@/components/account-prompt";
import { GuestAgreeToTerms } from "@/components/agree-to-terms";
import { Icon } from "@/components/icon";
import { ItemImage } from "@/components/item-image";
import { KeyboardScrollView } from "@/components/keyboard";
import { Button, Field, haptic, IconButton, Stepper, Text } from "@/components/ui";
import { useSession } from "@/lib/auth";
import { errorMessage } from "@/lib/data";
import { formatPrice } from "@/lib/format";
import { useAskForAddress, useConfirmGift, useReleaseGift, useReserveItem, type EventLink } from "@/lib/public-list-data";
import { radius, spacing, useTheme } from "@/lib/theme";
import { pageContent } from "@/lib/layout";
import { midSentence } from "@shared/registry-copy";
import { storeToReopen } from "@shared/retailers";

import { SeeAtStoreButton } from "./see-at-store-button";

export type GiftStep =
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
  | "ask"
  | "asked";

/** The store names the sheet uses for one item. */
export interface ItemShop {
  /** The store's name, or the link's host. Undefined for an item with no link. */
  shopName?: string;
  /** Set when the link is on the owners' own registry at that store. */
  registryStoreName?: string;
}

export function GiftSheet({
  item,
  page,
  gift: giftProp,
  shop,
  step: initialStep,
  link,
  askedAs,
  onAsked,
  onClose,
  onGroupGift,
}: {
  item: PublicListItem;
  page: PublicListPageData;
  gift: MyItemGift | null;
  shop: ItemShop;
  /** The step it opens at. */
  step: GiftStep;
  link: EventLink | null;
  /** The email this guest asked for the owner's address with, on this screen. */
  askedAs: string | null;
  onAsked: (email: string) => void;
  onClose: () => void;
  /** Opens the group gift sheet in place of this one. Left out when the guest can't start one. */
  onGroupGift?: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const reserve = useReserveItem(link);
  const confirm = useConfirmGift();
  const release = useReleaseGift();
  const ask = useAskForAddress();

  // A guest from an event invitation starts with the name and email they
  // gave the host. Anyone else starts with their account's: the server sends
  // the profile's name (withAccountPrefill), since the session's
  // user_metadata keeps the name from sign-up and never follows a rename.
  const prefill = page.guestPrefill;
  const [name, setName] = useState(prefill?.name ?? "");
  const [email, setEmail] = useState(prefill?.email || session?.user.email || "");
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState("");

  const [step, setStep] = useState<GiftStep>(initialStep);
  // Whether "Did you buy it?" is showing because they came back from the store.
  const [backFromStore, setBackFromStore] = useState(false);
  const [gift, setGift] = useState<MyItemGift | null>(giftProp);
  const [address, setAddress] = useState(page.shippingAddress ?? undefined);
  const [error, setError] = useState("");
  // The confirmation for the last thing saved was over a limit, so it never went.
  const [emailSkipped, setEmailSkipped] = useState(false);
  const [copied, setCopied] = useState(false);
  // Where "Back" goes from the reserve / already-bought form.
  const [formBackTo, setFormBackTo] = useState<"shop" | "returned">("shop");
  // Where "Keep reservation" / "Keep it" goes back to from the cancel step.
  const [releaseFrom, setReleaseFrom] = useState<GiftStep | null>(null);

  // Where asking for the address goes back to.
  const [askFrom, setAskFrom] = useState<GiftStep>("shop");
  // Not for a Secret Santa: the request would name them.
  const canAsk = Boolean(page.canAskForAddress) && !prefill?.secretGiver;

  const parentName = page.parentName;
  // What the owner sees of the gift, and who it's from.
  // An older server doesn't say, so the sheet leaves the sentence out.
  const giftSight = page.itemSights?.[item.id] ?? page.giftSight;
  const sight = giftSight ? giftSightText(parentName, giftSight) : null;
  // Whether the owner hears about it now, and when they read the message.
  const notice = giftSight ? giftNoticeText(parentName, giftSight) : null;
  const messageHint = (giftSight && messageSightText(parentName, giftSight)) || undefined;
  const remaining = item.quantity_needed - item.quantity_fulfilled;
  const { shopName, registryStoreName } = shop;
  const holdTime = holdLength(page.giftHoldHours ?? DEFAULT_GIFT_HOLD_HOURS);
  const listHasAddress = Boolean(address) || Boolean(page.hasShippingAddress);
  const until = gift?.reservedUntil ? formatReservedUntil(gift.reservedUntil) : null;
  const busy = reserve.isPending || confirm.isPending || release.isPending;

  const go = (next: GiftStep) => {
    setError("");
    setStep(next);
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

  const reopenStore = backFromStore ? storeToReopen(item.external_url) : null;
  const reopenLine = reopenStore ? (
    <View
      style={{
        borderTopWidth: 1,
        borderTopColor: theme.border,
        paddingTop: spacing.md,
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: spacing.sm,
      }}
    >
      <Text variant="footnote" tone="tertiary">
        Didn&apos;t see the item on {reopenStore.name}?
      </Text>
      <Pressable
        accessibilityRole="button"
        hitSlop={8}
        onPress={() => void WebBrowser.openBrowserAsync(item.external_url!).catch(() => {})}
      >
        <Text variant="footnote" tone="tint" style={{ fontWeight: "600" }}>
          Open it again
        </Text>
      </Pressable>
    </View>
  ) : null;

  /** Opens the store in the in-app browser. Closing it asks whether they bought it. */
  const openStore = async (copyAddress: boolean, returnTo: "returned" | "confirm") => {
    if (!item.external_url) return;
    if (copyAddress && address) await Clipboard.setStringAsync(address).catch(() => {});
    await WebBrowser.openBrowserAsync(item.external_url).catch(() => {});
    setBackFromStore(true);
    setStep(returnTo);
  };

  const submit = () => {
    if (busy) return;
    if (!name.trim() || !email.trim()) {
      setError("Add your name and email.");
      return;
    }
    setError("");
    const alreadyBought = step === "already";
    reserve.mutate(
      {
        itemId: item.id,
        listId: page.registry.id,
        buyerName: name.trim(),
        buyerEmail: email.trim(),
        quantity,
        message: message.trim(),
        alreadyBought,
      },
      {
        onSuccess: (result) => {
          haptic("success");
          setGift({ purchaseId: result.purchaseId, status: result.status, reservedUntil: result.reservedUntil, quantity });
          setEmailSkipped(Boolean(result.confirmationSkipped));
          if (result.shippingAddress) setAddress(result.shippingAddress);
          if (result.status === "purchased") setStep("done");
          else setStep("buy");
        },
        onError: (e) => {
          haptic("warning");
          setError(errorMessage(e));
        },
      },
    );
  };

  const askForAddress = () => {
    if (ask.isPending) return;
    if (!name.trim() || !email.trim()) {
      setError("Add your name and email.");
      return;
    }
    setError("");
    ask.mutate(
      { slug: page.registry.slug, name: name.trim(), email: email.trim() },
      {
        onSuccess: () => {
          haptic("success");
          onAsked(email.trim());
          setStep("asked");
        },
        onError: (e) => {
          haptic("warning");
          setError(errorMessage(e));
        },
      },
    );
  };

  const markBought = () => {
    if (!gift || busy) return;
    setError("");
    confirm.mutate(gift.purchaseId, {
      onSuccess: (result) => {
        haptic("success");
        setEmailSkipped(Boolean(result?.confirmationSkipped));
        setGift({ ...gift, status: "purchased", reservedUntil: null });
        setStep("done");
      },
      onError: (e) => setError(errorMessage(e)),
    });
  };

  const releaseGift = () => {
    if (!gift || busy) return;
    setError("");
    release.mutate(
      { itemId: item.id, purchaseId: gift.purchaseId },
      {
        onSuccess: () => {
          setGift(null);
          onClose();
        },
        onError: (e) => setError(errorMessage(e)),
      },
    );
  };

  const copyAddress = async () => {
    if (!address) return;
    await Clipboard.setStringAsync(address).catch(() => {});
    haptic();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const errorLine = error ? (
    <Text variant="footnote" tone="danger">
      {error}
    </Text>
  ) : null;

  const shipTo = (copyable: boolean) =>
    address ? (
      <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surfaceAlt, padding: spacing.lg, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: spacing.sm }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text variant="caption" tone="tertiary">
              Ship to
            </Text>
            <Text variant="subhead" selectable>
              {address}
            </Text>
          </View>
          {copyable ? (
            <Pressable
              accessibilityRole="button"
              onPress={copyAddress}
              hitSlop={8}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: radius.sm,
                borderWidth: 1,
                borderColor: theme.border,
                backgroundColor: theme.surface,
              }}
            >
              <Icon name={copied ? "check" : "copy"} size={14} color={theme.tint} />
              <Text variant="footnote" tone="tint" style={{ fontWeight: "600" }}>
                {copied ? "Copied!" : "Copy"}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    ) : null;

  const renderShippingBlock = (allowReserveToView: boolean) => {
    if (registryStoreName) {
      return (
        <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surfaceAlt, padding: spacing.md }}>
          <Text variant="footnote" tone="secondary">
            On {midSentence(parentName)}&apos;s {registryStoreName} registry — {registryStoreName} already has their address.
          </Text>
        </View>
      );
    }
    if (address) return shipTo(true);
    if (allowReserveToView && listHasAddress) {
      return (
        <View
          style={{
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: theme.border,
            backgroundColor: theme.surfaceAlt,
            padding: spacing.md,
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: spacing.sm,
          }}
        >
          <Text variant="footnote" tone="secondary" style={{ flex: 1, minWidth: 180 }}>
            Need where to ship it? Reserve this gift to view {midSentence(parentName)}&apos;s address.
          </Text>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => goToForm("reserve", "shop")}>
            <Text variant="footnote" tone="tint" style={{ fontWeight: "600" }}>
              View address
            </Text>
          </Pressable>
        </View>
      );
    }
    if (canAsk && !askedAs) {
      return (
        <View
          style={{
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: theme.border,
            backgroundColor: theme.surfaceAlt,
            padding: spacing.md,
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: spacing.sm,
          }}
        >
          <Text variant="footnote" tone="secondary" style={{ flex: 1, minWidth: 180 }}>
            {ADDRESS_REQUEST_WORDS.none(parentName)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ADDRESS_REQUEST_WORDS.askLabel(parentName)}
            hitSlop={8}
            onPress={() => {
              setAskFrom(step);
              go("ask");
            }}
          >
            <Text variant="footnote" tone="tint" style={{ fontWeight: "600" }}>
              {ADDRESS_REQUEST_WORDS.ask}
            </Text>
          </Pressable>
        </View>
      );
    }
    return (
      <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surfaceAlt, padding: spacing.md }}>
        <Text variant="footnote" tone="secondary">
          {canAsk && askedAs
            ? ADDRESS_REQUEST_WORDS.waiting(parentName, askedAs)
            : prefill?.secretGiver
              ? "No shipping address on file. Bring it to the gift exchange, or ask the host."
              : ADDRESS_REQUEST_WORDS.none(parentName)}
        </Text>
      </View>
    );
  };

  let title = "";
  let content: ReactNode = null;

  if (step === "shop") {
    const copyAndGo = !registryStoreName && Boolean(address) && Boolean(item.external_url);
    title = `Gift the ${item.title}`;
    content = (
      <>
        <Text variant="callout" tone="secondary">
          {item.external_url
            ? "Buy it at the store, then come back to let us know."
            : "Buy it anywhere you like, then let us know."}
        </Text>
        <ItemPanel item={item} shop={shop} showShop />
        {renderShippingBlock(true)}
        {item.external_url ? (
          <>
            <View style={{ gap: spacing.sm }}>
              <Button
                title={copyAndGo ? `Copy address & shop at ${shopName}` : `Shop at ${shopName}`}
                icon="external"
                onPress={() => void openStore(copyAndGo, "returned")}
              />
              <Button title="I already bought this" variant="secondary" onPress={() => goToForm("already", "shop")} />
            </View>
            <View
              style={{
                borderTopWidth: 1,
                borderTopColor: theme.border,
                paddingTop: spacing.md,
                flexDirection: "row",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: spacing.sm,
              }}
            >
              <Text variant="footnote" tone="tertiary">
                Buying later or in person?
              </Text>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => goToForm("reserve", "shop")}>
                <Text variant="footnote" tone="tint" style={{ fontWeight: "600" }}>
                  Reserve for {holdTime}
                </Text>
              </Pressable>
            </View>
          </>
        ) : (
          <View style={{ gap: spacing.sm }}>
            <Button title="I bought this" onPress={() => goToForm("already", "shop")} />
            <Button title={`Reserve for ${holdTime}`} variant="secondary" onPress={() => goToForm("reserve", "shop")} />
          </View>
        )}
        {onGroupGift ? (
          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: theme.border,
              paddingTop: spacing.md,
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: spacing.sm,
            }}
          >
            <Text variant="footnote" tone="tertiary">
              Going in on it with friends?
            </Text>
            <Pressable accessibilityRole="button" hitSlop={8} onPress={onGroupGift}>
              <Text variant="footnote" tone="tint" style={{ fontWeight: "600" }}>
                Start a group gift
              </Text>
            </Pressable>
          </View>
        ) : null}
      </>
    );
  } else if (step === "returned") {
    title = `Did you buy the ${item.title}?`;
    content = (
      <>
        <Text variant="callout" tone="secondary">
          Let us know so nobody else buys a duplicate.{notice ? ` ${notice}` : ""}
        </Text>
        <CompactItemStrip item={item} shop={shop} />
        <View style={{ gap: spacing.sm }}>
          <Button title="Yes, I bought it" onPress={() => goToForm("already", "returned")} />
          <Button title={`Not yet — reserve for ${holdTime}`} variant="secondary" onPress={() => goToForm("reserve", "returned")} />
          <Button title="No, just browsing" variant="ghost" size="medium" onPress={onClose} />
        </View>
        {reopenLine}
      </>
    );
  } else if (step === "reserve" || step === "already") {
    title = step === "reserve" ? `Reserve the ${item.title}` : "Let us know you bought it";
    content = (
      <>
        <Text variant="callout" tone="secondary">
          {step === "reserve"
            ? !registryStoreName && !address && listHasAddress
              ? `We'll hold it for you for ${holdTime} and show you ${midSentence(parentName)}'s shipping address.`
              : `We'll hold it for you for ${holdTime} so nobody else buys it.`
            : sight}
        </Text>
        <CompactItemStrip item={item} shop={shop} />
        <Field label="Your Name" value={name} onChangeText={setName} placeholder="Alex Kim" autoComplete="name" textContentType="name" returnKeyType="next" />
        <Field
          label="Your Email"
          value={email}
          onChangeText={setEmail}
          placeholder="alex@example.com"
          autoComplete="email"
          textContentType="emailAddress"
          keyboardType="email-address"
          autoCapitalize="none"
          returnKeyType="next"
        />
        {item.quantity_needed > 1 ? (
          <View style={{ gap: 6 }}>
            <Text variant="footnote" tone="secondary" style={{ fontWeight: "600" }}>
              Quantity
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              <Stepper value={quantity} onChange={setQuantity} min={1} max={Math.max(1, remaining)} />
              <Text variant="footnote" tone="tertiary">
                {remaining} of {item.quantity_needed} available to gift
              </Text>
            </View>
          </View>
        ) : null}
        <Field label="Message (optional)" value={message} onChangeText={setMessage} placeholder="Congratulations!" multiline hint={messageHint} />
        {errorLine}
        <Button
          title={step === "already" ? "Mark as bought" : `Reserve for ${holdTime}`}
          loading={reserve.isPending}
          onPress={submit}
        />
        <GuestAgreeToTerms by="continuing" />
        <Button title="Back" variant="ghost" size="medium" onPress={() => go(formBackTo)} />
      </>
    );
  } else if (step === "buy") {
    const copyAndGo = !registryStoreName && Boolean(address) && Boolean(item.external_url);
    title = "Complete your gift";
    content = (
      <>
        {until ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon name="check" size={16} color={theme.success} />
            <Text variant="subhead" style={{ color: theme.success, fontWeight: "600" }}>
              Reserved for you until {until}
            </Text>
          </View>
        ) : null}
        <CompactItemStrip item={item} shop={shop} />
        {renderShippingBlock(false)}
        <View style={{ gap: spacing.sm }}>
          {item.external_url ? (
            <>
              <Button
                title={copyAndGo ? `Copy address & shop at ${shopName}` : `Shop at ${shopName}`}
                icon="external"
                onPress={() => void openStore(copyAndGo, "confirm")}
              />
              <Button title="I bought it" variant="secondary" onPress={() => go("confirm")} />
            </>
          ) : (
            <Button title="I bought it" onPress={() => go("confirm")} />
          )}
        </View>
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: theme.border,
            paddingTop: spacing.md,
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: spacing.sm,
          }}
        >
          <Text variant="caption" tone="tertiary" style={{ flexShrink: 1 }}>
            {emailSkipped ? `${NO_CONFIRMATION_EMAIL} Come back to this list to finish.` : "We emailed you a link to finish later."}
          </Text>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={goToRelease}>
            <Text variant="footnote" tone="danger" style={{ fontWeight: "600" }}>
              Cancel reservation
            </Text>
          </Pressable>
        </View>
      </>
    );
  } else if (step === "confirm") {
    title = `Did you buy the ${item.title}?`;
    content = (
      <>
        {sight ? (
          <Text variant="callout" tone="secondary">
            {sight}
          </Text>
        ) : null}
        <CompactItemStrip item={item} shop={shop} />
        {errorLine}
        <Button title="Yes, I bought it" loading={confirm.isPending} onPress={markBought} />
        <Button title="Not yet — keep reservation" variant="secondary" disabled={busy} onPress={() => go("notyet")} />
        <Button title="Cancel reservation" variant="ghost" size="medium" disabled={busy} onPress={goToRelease} />
        {reopenLine}
      </>
    );
  } else if (step === "notyet") {
    title = "Still reserved for you";
    content = (
      <>
        <View style={{ alignItems: "center" }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: theme.accentSoft, alignItems: "center", justifyContent: "center" }}>
            <Icon name="clock" size={30} color={theme.onAccentSoft} />
          </View>
        </View>
        <Text variant="callout" tone="secondary" style={{ textAlign: "center" }}>
          We&apos;ll hold the {item.title}
          {until ? ` until ${until}` : ""} and email you a reminder before it ends.
        </Text>
        <Button title="Done" onPress={onClose} />
        <Button title="Cancel reservation" variant="ghost" size="medium" onPress={goToRelease} />
      </>
    );
  } else if (step === "done") {
    title = "Thank you!";
    content = (
      <>
        <View style={{ alignItems: "center" }}>
          <Image source={require("@/assets/images/panda.png")} style={{ width: 96, height: 110 }} contentFit="contain" accessibilityIgnoresInvertColors />
        </View>
        <Text variant="callout" tone="secondary" style={{ textAlign: "center" }}>
          {sight} {emailSkipped ? NO_CONFIRMATION_EMAIL : "We emailed you a copy. ❤️"}
        </Text>
        <Button title="Done" onPress={onClose} />
        {/* Signed out: a free account keeps track of this gift. A secret
            giver's gifts are saved without their email, so no account finds them. */}
        {!prefill?.secretGiver ? (
          <AccountPrompt variant="compact" context="gift" returnTo={`/r/${page.registry.slug}`} email={email} name={name} />
        ) : null}
      </>
    );
  } else if (step === "release") {
    const undo = gift?.status === "purchased";
    title = undo ? `Undo your gift of the ${item.title}?` : "Cancel your reservation?";
    content = (
      <>
        <Text variant="callout" tone="secondary">
          {undo ? "It goes back on the list for other guests." : `The ${item.title} will go back on the list for other guests.`}
        </Text>
        {errorLine}
        <Button title={undo ? "Undo gift" : "Cancel reservation"} variant="danger" loading={release.isPending} onPress={releaseGift} />
        <Button
          title={undo ? "Keep it" : "Keep reservation"}
          variant="secondary"
          disabled={busy}
          onPress={() => (releaseFrom ? go(releaseFrom) : onClose())}
        />
      </>
    );
  } else if (step === "details") {
    title = "Your gift";
    content = (
      <>
        <Text variant="callout" tone="secondary">
          You&apos;re giving the {item.title}
          {gift && gift.quantity > 1 ? ` (×${gift.quantity})` : ""}. {sight}
        </Text>
        <ItemPanel item={item} shop={shop} showShop={false} />
        <SeeAtStoreButton item={item} shop={shop} />
        {registryStoreName ? null : address ? shipTo(true) : canAsk ? renderShippingBlock(false) : null}
        <Button title="Done" onPress={onClose} />
        <Button title="Undo this gift" variant="ghost" size="medium" onPress={goToRelease} />
      </>
    );
  } else if (step === "ask") {
    title = ADDRESS_REQUEST_WORDS.title(parentName);
    content = (
      <>
        <Text variant="callout" tone="secondary">
          {ADDRESS_REQUEST_WORDS.hint(parentName)}
        </Text>
        <Field label="Your Name" value={name} onChangeText={setName} placeholder="Alex Kim" autoComplete="name" textContentType="name" returnKeyType="next" />
        <Field
          label="Your Email"
          value={email}
          onChangeText={setEmail}
          placeholder="alex@example.com"
          autoComplete="email"
          textContentType="emailAddress"
          keyboardType="email-address"
          autoCapitalize="none"
          returnKeyType="send"
          onSubmitEditing={askForAddress}
        />
        <Text variant="footnote" tone="tertiary">
          {ADDRESS_REQUEST_WORDS.emailHint}
        </Text>
        {errorLine}
        <Button title={ADDRESS_REQUEST_WORDS.submit} loading={ask.isPending} onPress={askForAddress} />
        <GuestAgreeToTerms by="sending this" />
        <Button title="Back" variant="ghost" size="medium" onPress={() => go(askFrom)} />
      </>
    );
  } else if (step === "asked") {
    title = ADDRESS_REQUEST_WORDS.askedTitle(parentName);
    content = (
      <>
        <Text variant="callout" tone="secondary">
          {ADDRESS_REQUEST_WORDS.asked(askedAs ?? email.trim())}
        </Text>
        <CompactItemStrip item={item} shop={shop} />
        <Button title="Back to the gift" onPress={() => go(askFrom)} />
      </>
    );
  }

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
      // On Android the sheet is its own window, and it opened with white
      // status bar icons, even in light mode. Setting the style again reaches
      // that window too, so the clock and battery show on a light background.
      onShow={() => {
        if (Platform.OS === "android") StatusBar.setBarStyle(theme.dark ? "light-content" : "dark-content");
      }}
    >
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.sm,
            paddingTop: Platform.OS === "ios" ? spacing.lg : insets.top + spacing.sm,
            paddingHorizontal: spacing.lg,
            paddingBottom: spacing.sm,
          }}
        >
          <Text variant="title" style={{ flex: 1 }} accessibilityRole="header">
            {title}
          </Text>
          <IconButton icon="close" accessibilityLabel="Close" onPress={onClose} />
        </View>
        <KeyboardScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={pageContent({ padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xxl })}
        >
          {content}
        </KeyboardScrollView>
      </View>
    </Modal>
  );
}

/** Compact item strip kept visible on follow-up steps so guests stay oriented. */
function CompactItemStrip({ item, shop }: { item: PublicListItem; shop: ItemShop }) {
  const theme = useTheme();
  const meta = [
    item.price ? formatPrice(item.price) : null,
    shop.shopName ? (shop.registryStoreName ? `${shop.registryStoreName} registry` : shop.shopName) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: theme.border,
        backgroundColor: theme.surfaceAlt,
        padding: spacing.sm,
      }}
    >
      <ItemImage uri={item.image_url} size={48} art={{ title: item.title, giftArt: item.gift_art }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="subhead" numberOfLines={1} style={{ fontWeight: "600" }}>
          {item.title}
        </Text>
        {meta ? (
          <Text variant="footnote" tone="tertiary" numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** The item's photo, with its price and store under it. */
function ItemPanel({ item, shop, showShop }: { item: PublicListItem; shop: ItemShop; showShop: boolean }) {
  const theme = useTheme();
  const line = [
    item.price ? formatPrice(item.price) : null,
    showShop && shop.shopName ? (shop.registryStoreName ? `On their ${shop.registryStoreName} registry` : `From ${shop.shopName}`) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <View style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface, overflow: "hidden" }}>
      <View style={{ alignItems: "center", padding: spacing.lg, backgroundColor: theme.dark ? theme.surfaceAlt : "#FFFFFF" }}>
        <ItemImage uri={item.image_url} size={160} art={{ title: item.title, giftArt: item.gift_art }} />
      </View>
      {line ? (
        <View style={{ padding: spacing.md }}>
          <Text variant="footnote" tone="secondary">
            {line}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
