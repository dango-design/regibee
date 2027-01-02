// One item on someone else's list, as a guest sees it: its photo, price, how
// many are still needed, its tag and its gift buttons. The website's
// PublicItemCard (src/components/public-registry-grid.tsx) shows the same,
// from the same rules (guestItemStatus in src/lib/gifts.ts).

import * as WebBrowser from "expo-web-browser";
import { memo } from "react";
import { Pressable, View, type StyleProp, type ViewStyle } from "react-native";

import { fellowGuestLabels, guestItemStatus, type GuestItemTagKind, type MyItemGift } from "@shared/gifts";
import type { PublicListItem } from "@shared/public-list-page-types";

import { Icon } from "@/components/icon";
import { ItemImage } from "@/components/item-image";
import { usedLabel } from "@/components/item-row";
import { Button, Card, IconButton, Pill, Text } from "@/components/ui";
import { formatPrice } from "@/lib/format";
import { spacing, useTheme } from "@/lib/theme";

import type { GiftStep, ItemShop } from "./gift-sheet";

const TAG_TONE: Record<GuestItemTagKind, "neutral" | "tint" | "accent" | "success"> = {
  "parent-purchased": "neutral",
  reserved: "accent",
  "purchased-by-you": "success",
  gifted: "success",
  "most-wanted": "accent",
};

export interface GuestItemActions {
  /** Opens the gift sheet at a step. */
  openGift: (item: PublicListItem, step: GiftStep) => void;
  /** Opens the cover sheet, for an item the owners bought. */
  cover: (item: PublicListItem) => void;
  /** Opens the details of an item with nothing left to give. */
  details: (item: PublicListItem) => void;
  /** Opens one of the guest's own group gifts. */
  openGroupGift: (token: string) => void;
  /** Sends the item's own link (@shared/item-share). Unset on a private list. */
  share?: (item: PublicListItem) => void;
}

export const GuestItemCard = memo(function GuestItemCard({
  item,
  gift,
  cookieValue,
  reservedQty,
  coveredQty,
  claimedBy,
  claimedByReserved,
  groupGift,
  selfPurchasedLabel,
  shop,
  actions,
  style,
  categoryName,
}: {
  item: PublicListItem;
  /** Its category's name, for guessing a gift picture when it has no photo (@shared/gift-art). */
  categoryName?: string | null;
  gift?: MyItemGift;
  cookieValue?: string;
  reservedQty: number;
  coveredQty: number;
  claimedBy?: string[];
  /** The names in claimedBy that haven't said they bought it yet. */
  claimedByReserved?: string[];
  groupGift?: { token: string; organizer: boolean };
  selfPurchasedLabel: string;
  shop: ItemShop;
  actions: GuestItemActions;
  /** Lets a grid make the cards in a row the same height. */
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const s = guestItemStatus(item, { gift, cookieValue, reservedQty, coveredQty, groupGift, selfPurchasedLabel });
  const { tagLabel, line: guestsLine } = fellowGuestLabels(item, s, { names: claimedBy, reserved: claimedByReserved, own: Boolean(gift) });

  const statusPill =
    s.tag && tagLabel ? <Pill label={tagLabel} tone={TAG_TONE[s.tag.kind]} icon={s.tag.kind === "most-wanted" ? "star" : undefined} /> : null;

  let buttons: React.ReactNode = null;
  // What a tap anywhere on the card does: the same as its main button.
  let onPress: (() => void) | undefined;
  if (s.showsActions) {
    if (s.myGroupGift) {
      const token = s.myGroupGift.token;
      onPress = () => actions.openGroupGift(token);
      buttons = <Button title="Open group gift" icon="people" variant="secondary" size="small" onPress={() => actions.openGroupGift(token)} />;
    } else if (item.is_parent_purchased) {
      if (gift || s.availableToGift > 0) onPress = () => actions.cover(item);
      buttons = gift ? (
        <Button title="View your gift" variant="ghost" size="small" onPress={() => actions.cover(item)} />
      ) : (
        <Button title="Gift this" icon="gift" size="small" onPress={() => actions.cover(item)} />
      );
    } else if (!gift) {
      if (s.remaining > 0) onPress = () => actions.openGift(item, "shop");
      // The gift sheet leads to a group gift too, as on the website.
      buttons = s.remaining > 0 ? <Button title="Gift this" icon="gift" size="small" onPress={() => actions.openGift(item, "shop")} /> : null;
    } else if (gift.status === "reserved") {
      onPress = () => actions.openGift(item, "buy");
      buttons = (
        <>
          <Button title="Cancel" variant="ghost" size="small" onPress={() => actions.openGift(item, "release")} />
          <Button title="Complete gift" size="small" onPress={() => actions.openGift(item, "buy")} />
        </>
      );
    } else {
      onPress = () => actions.openGift(item, "details");
      buttons = <Button title="View your gift" variant="ghost" size="small" onPress={() => actions.openGift(item, "details")} />;
    }
  }

  // With nothing left to give, the card opens the item's details, so guests
  // can still see what it is. The website's card does the same.
  const seeDetails = onPress ? undefined : () => actions.details(item);

  return (
    // Not one accessible element: screen readers keep the card's own buttons.
    <Card accessible={false} onPress={onPress ?? seeDetails} style={[{ gap: spacing.md, opacity: s.looksDone ? 0.7 : 1, padding: spacing.md }, style]}>
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <Pressable
          accessibilityRole={item.external_url ? "link" : undefined}
          accessibilityLabel={item.external_url ? `See the ${item.title} at the store` : undefined}
          disabled={!item.external_url}
          onPress={() => item.external_url && WebBrowser.openBrowserAsync(item.external_url)}
        >
          <ItemImage uri={item.image_url} size={88} art={{ title: item.title, categoryName, giftArt: item.gift_art }} />
          {s.itemPurchased ? (
            <View style={{ position: "absolute", right: -4, bottom: -4, width: 26, height: 26, borderRadius: 13, backgroundColor: theme.success, alignItems: "center", justifyContent: "center" }}>
              <Icon name="heart" size={14} color={theme.onTint} />
            </View>
          ) : null}
        </Pressable>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
            {/* With no buttons on the card, the title is what a screen reader opens it with. */}
            <Text variant="subhead" style={{ flex: 1, fontWeight: "600" }} accessibilityRole={seeDetails ? "button" : undefined} onPress={seeDetails}>
              {item.title}
            </Text>
            {actions.share ? (
              <View style={{ marginTop: -6, marginRight: -6 }}>
                <IconButton icon="share" size={18} color={theme.textTertiary} accessibilityLabel={`Share ${item.title}`} onPress={() => actions.share?.(item)} />
              </View>
            ) : null}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8 }}>
            {item.price ? (
              <Text variant="footnote" style={{ fontWeight: "600" }}>
                {formatPrice(item.price)}
              </Text>
            ) : null}
            {s.quantity ? (
              <Text variant="footnote" tone="secondary">
                {s.quantity}
              </Text>
            ) : null}
          </View>
          {shop.shopName && item.external_url ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Icon name="store" size={12} color={theme.textTertiary} />
              <Text variant="footnote" tone="tertiary" numberOfLines={1}>
                From {shop.shopName}
              </Text>
            </View>
          ) : null}
          {(buttons && statusPill) || item.is_open_to_used ? (
            <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", marginTop: 2 }}>
              {buttons ? statusPill : null}
              {item.is_open_to_used ? <Pill label={usedLabel(item)} /> : null}
            </View>
          ) : null}
        </View>
      </View>
      {item.notes ? (
        <Text variant="footnote" tone="secondary">
          {item.notes}
        </Text>
      ) : null}
      {guestsLine ? (
        <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
          <Icon name="people" size={13} color={theme.tint} />
          <Text variant="footnote" tone="tint" style={{ flex: 1, fontWeight: "500" }}>
            {guestsLine}
          </Text>
        </View>
      ) : null}
      {/* At the card's foot, so the buttons line up when cards sit side by side. */}
      {buttons ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: spacing.sm, marginTop: "auto" }}>{buttons}</View>
      ) : statusPill ? (
        // With no buttons, the tag ("Gifted") takes their place, as on the website's card.
        <View style={{ flexDirection: "row", marginTop: "auto" }}>{statusPill}</View>
      ) : null}
    </Card>
  );
});
