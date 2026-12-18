// An item's gifts, for the people who manage its list: who gave it, their
// email, when, and what they wrote. The website's are in
// src/components/item-gifts.tsx. Each gift's "…" menu can fix its details
// (src/app/registry/[id]/edit-gift.tsx) or remove it, for when a guest made a
// mistake and asked. The rules are in @shared/gifts.

import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { deletePhrase } from "@shared/delete-confirmation";
import { canThankGift } from "@shared/gift-thanks";
import { canEditGift, canRemoveGift, formatGiftDate, giftActivityTag, isOpenReservation, removeGiftText } from "@shared/gifts";

import { ConfirmDelete } from "@/components/confirm-delete";
import { GiftThanksLine } from "@/components/gift-thanks";
import { HeaderMenu } from "@/components/header-menu";
import { Button, Divider, Pill, Section, Text } from "@/components/ui";
import { errorMessage, useCancelGift, useRegistry } from "@/lib/data";
import { formatPrice } from "@/lib/format";
import { spacing } from "@/lib/theme";
import type { Gift, Item, ItemGift } from "@/lib/types";

/** Whether a gift can still be thanked. An older server sends no `thanks`, and can't send one. */
export function offersThanks(gift: ItemGift): boolean {
  return gift.thanks === null && canThankGift({ ...gift, buyer_email: gift.buyer_email ?? null });
}

export function openSayThanks(registryId: string, giftId: string) {
  router.push({ pathname: "/registry/[id]/say-thanks", params: { id: registryId, giftId } });
}

/** What a manager can do with a gift. Gift activity's sheet and the item's "…" menu both offer these. */
export function giftChoices(gift: ItemGift & Partial<Pick<Gift, "cash_fund_id">>, registryId: string, onRemove: () => void) {
  return [
    ...(offersThanks(gift) ? [{ label: "Say thanks", icon: "heart" as const, onPress: () => openSayThanks(registryId, gift.id) }] : []),
    ...(canEditGift(gift)
      ? [
          {
            label: "Edit gift details",
            icon: "edit" as const,
            onPress: () => router.push({ pathname: "/registry/[id]/edit-gift", params: { id: registryId, giftId: gift.id } }),
          },
        ]
      : []),
    ...(canRemoveGift(gift)
      ? [
          {
            label: isOpenReservation(gift) ? "Cancel reservation" : "Remove gift",
            icon: "trash" as const,
            destructive: true,
            onPress: onRemove,
          },
        ]
      : []),
  ];
}

/** Asks before a gift comes off its item. One that was given asks for a typed sentence. */
export function RemoveGift({ registryId, gift, onClose }: { registryId: string; gift: ItemGift | null; onClose: () => void }) {
  const cancelGift = useCancelGift(registryId);
  const [error, setError] = useState<string | null>(null);
  // The last gift asked about stays while the dialog fades out.
  const [last, setLast] = useState(gift);
  if (gift && gift !== last) {
    setLast(gift);
    setError(null);
  }
  if (!last) return null;
  const text = removeGiftText(last);
  return (
    <ConfirmDelete
      visible={gift !== null}
      onClose={onClose}
      title={text.title}
      message={text.message}
      phrase={text.typed ? deletePhrase("gift") : null}
      confirmLabel={text.button}
      cancelLabel="Keep it"
      working={cancelGift.isPending}
      error={error}
      onConfirm={() => {
        setError(null);
        cancelGift.mutate(last, { onSuccess: onClose, onError: (e) => setError(errorMessage(e)) });
      }}
    />
  );
}

/** Under a gift: its thank-you, or the button to send one. */
export function GiftThanksOrButton({ gift, registryId }: { gift: ItemGift; registryId: string }) {
  if (gift.thanks) return <GiftThanksLine thanks={gift.thanks} />;
  if (!offersThanks(gift)) return null;
  return (
    <Button
      title="Say thanks"
      icon="heart"
      variant="secondary"
      size="small"
      accessibilityLabel={`Say thanks to ${gift.buyer_name}`}
      onPress={() => openSayThanks(registryId, gift.id)}
      style={{ alignSelf: "flex-start", marginTop: 4 }}
    />
  );
}

/** The gifts on the item's edit screen. A cancelled one is only in Gift activity. */
export function ItemGifts({ item }: { item: Item }) {
  // The list as it is now, so a fixed or removed gift shows here at once.
  const registry = useRegistry(item.registry_id);
  const current = registry.data?.items.find((i) => i.id === item.id) ?? item;
  const gifts = current.purchases.filter((gift) => gift.status !== "cancelled");
  const [removing, setRemoving] = useState<ItemGift | null>(null);

  return (
    <>
      {gifts.length > 0 ? (
        <Section title={gifts.length === 1 ? "Gift" : "Gifts"}>
          {gifts.map((gift, index) => {
            const tag = giftActivityTag(gift, current.is_parent_purchased);
            return (
              <View key={gift.id}>
                {index > 0 ? <Divider inset={spacing.lg} /> : null}
                <View style={{ padding: spacing.lg, flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
                      <Text variant="subhead" style={{ fontWeight: "600" }}>
                        {gift.buyer_name}
                      </Text>
                      <Pill label={tag.label} tone={tag.kind === "reserved" ? "tint" : "success"} />
                      {gift.quantity > 1 ? (
                        <Text variant="footnote" tone="secondary">
                          × {gift.quantity}
                        </Text>
                      ) : null}
                      {gift.amount != null ? (
                        <Text variant="footnote" style={{ fontWeight: "600" }}>
                          {formatPrice(gift.amount)}
                        </Text>
                      ) : null}
                    </View>
                    {gift.message ? (
                      <Text variant="footnote" tone="secondary">
                        {gift.message}
                      </Text>
                    ) : null}
                    <Text variant="caption" tone="tertiary">
                      {gift.created_at ? formatGiftDate(gift.created_at) : ""}
                      {gift.buyer_email && !gift.hide_giver ? ` · ${gift.buyer_email}` : ""}
                    </Text>
                    <GiftThanksOrButton gift={gift} registryId={item.registry_id} />
                  </View>
                  <HeaderMenu
                    size="small"
                    accessibilityLabel={`Change ${gift.buyer_name}'s gift`}
                    title={gift.buyer_name}
                    choices={giftChoices(gift, item.registry_id, () => setRemoving(gift))}
                  />
                </View>
              </View>
            );
          })}
        </Section>
      ) : null}
      <RemoveGift registryId={item.registry_id} gift={removing} onClose={() => setRemoving(null)} />
    </>
  );
}
