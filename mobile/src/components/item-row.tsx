import { router } from "expo-router";
import { memo } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { leftToMarkGifted, ownerItemStatus } from "@shared/gifts";
import { registryStoreFor, storeListPageFor, type StoreId } from "@shared/retailers";

import { Icon } from "@/components/icon";
import { ItemImage } from "@/components/item-image";
import { haptic, Pill, Text } from "@/components/ui";
import { formatPrice } from "@/lib/format";
import { spacing, useTheme } from "@/lib/theme";
import { USED_CONDITIONS, type Item } from "@/lib/types";

/**
 * "Open to like-new hand-me-downs", as the website's item card tags it
 * (src/components/ui/used-condition-tag.tsx). Before a noun, "like-new" takes
 * a hyphen and "very good" doesn't.
 */
export function usedLabel(item: { minimum_condition: string | null }) {
  const condition = USED_CONDITIONS.find((c) => c.id === item.minimum_condition) ?? USED_CONDITIONS[0];
  const words = condition.id === "like-new" ? "like-new" : condition.label.toLowerCase();
  return `Open to ${words} hand-me-downs`;
}

export interface ItemActions {
  toggleMostWanted: (item: Item) => void;
  toggleBought: (item: Item) => void;
  /** For an item the owner bought: whether guests can cover it, and whether it counts as gifted. */
  setBoughtChoice: (item: Item, choice: { guestsCanCover?: boolean; markedGifted?: boolean }) => void;
  /** Opens the form that marks it as gifted (src/app/registry/[id]/mark-gifted.tsx). */
  markGifted: (item: Item) => void;
  remove: (item: Item) => void;
  /** Moves it to another of the list's categories, or to Other with null. */
  changeCategory: (item: Item, categoryId: string | null) => void;
  /** Opens the long-press card (src/components/item-quick-actions.tsx). */
  showQuickActions: (item: Item) => void;
}

/** The website's item card uses the same tags. */
const TAG_TONE = { "purchased-by-you": "success", gifted: "success", reserved: "tint" } as const;

/**
 * The website's item card offers "Mark as already bought"
 * only while the item still needs gifts, and "Mark as unpurchased" once
 * it's marked.
 */
export function boughtAction(item: Item, selfPurchaseButton: string) {
  if (item.is_parent_purchased) return "Mark as unpurchased";
  return item.quantity_fulfilled < item.quantity_needed ? selfPurchaseButton : null;
}

/**
 * How many of it a manager can still mark as gifted, as the website's item card
 * offers it: any item with some left to give, bought or not (@shared/gifts).
 * 0 when its gifts are hidden from this account.
 */
export function leftToMark(item: Item, { tidying = false }: { tidying?: boolean } = {}): number {
  // While the owner tidies up after a check-in, what they see is complete, and
  // a gift they record always shows to them (isGiftRevealed in @shared/gifts).
  return item.giftsHidden && !tidying ? 0 : leftToMarkGifted(item, item.purchases);
}

/**
 * What the owner can choose for an item they bought, as the website's item
 * card offers it (@shared/gifts): say whether guests can cover it, or take
 * back an older "Mark as gifted" that didn't say who gave it.
 */
export function boughtChoices(item: Item): { title: string; icon: string; choice: { guestsCanCover?: boolean; markedGifted?: boolean } }[] {
  if (!item.is_parent_purchased) return [];
  if (item.marked_gifted) return [{ title: "Mark as not gifted", icon: "arrow.uturn.backward", choice: { markedGifted: false } }];
  return [
    item.guests_can_cover === false
      ? { title: "Let guests cover it", icon: "dollarsign.circle", choice: { guestsCanCover: true } }
      : { title: "Don't let guests cover it", icon: "nosign", choice: { guestsCanCover: false } },
  ];
}

/** An item on the owner's other lists only comes off this one, as on the website. */
export function removeLabel(item: Item) {
  return item.otherLists && item.otherLists.length > 0 ? "Remove from list" : "Remove item";
}

/** "Also on Wishlist and Birthday", or "Also on Wishlist and 2 more lists", as the website's item card says it. */
function alsoOn(lists: string[]) {
  if (lists.length <= 2) return `Also on ${lists.join(" and ")}`;
  return `Also on ${lists[0]} and ${lists.length - 1} more lists`;
}

export const ItemRow = memo(function ItemRow({
  item,
  actions,
  linkedStores,
  selfPurchaseButton,
  selfPurchasedOwnerTag,
  check,
  categoryName,
}: {
  item: Item;
  actions: ItemActions;
  /** Its category's name, for guessing a gift picture when it has no photo (@shared/gift-art). */
  categoryName?: string | null;
  /** The list's "Mark as already bought" wording, from copyFor (src/lib/registry-copy.ts). */
  selfPurchaseButton: string;
  /** The tag on an item a manager bought, "Bought early" or "Purchased by you". Missing means "Purchased by you". */
  selfPurchasedOwnerTag?: string;
  /**
   * The stores the owner linked in settings, for baby registries. With them, a
   * link that counts toward a store registry says so, by the guest page's rule,
   * as the website's item card does (src/components/store-registry-line.tsx).
   */
  linkedStores?: StoreId[] | null;
  /**
   * Something to check on this item, such as "No photo or price". The list's
   * "Items to check" screen (src/app/registry/[id]/check.tsx) explains it.
   */
  check?: string | null;
}) {
  const theme = useTheme();
  // What the website's item card says (src/lib/gifts.ts).
  const s = ownerItemStatus(item, item.purchases, selfPurchasedOwnerTag);
  // Gifts of an item the owner bought go as money, not through the link.
  const registryStore =
    linkedStores && !item.is_parent_purchased ? registryStoreFor(item.external_url, linkedStores) : null;
  // The link opens the store's whole registry, so guests have to find the item there.
  const listPage = linkedStores && !item.is_parent_purchased ? storeListPageFor(item.external_url) : null;
  // The list goes with the item, so the edit form opens it as this list shows
  // it. An item on two lists has a category on each.
  const href = { pathname: "/item/[id]", params: { id: item.id, registryId: item.registry_id } } as const;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}${s.tag ? `, ${s.tag.label}` : ""}${check ? `, ${check}` : ""}${item.price ? `, ${formatPrice(item.price)}` : ""}${s.quantity ? `, ${s.quantity}` : ""}${listPage ? `, link opens the whole ${listPage.name} registry` : registryStore ? `, counts toward your ${registryStore.name} registry` : ""}${item.is_essential ? ", most wanted" : ""}`}
      accessibilityHint="Opens the item to edit it"
      accessibilityActions={[{ name: "longpress", label: "More actions" }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === "longpress") actions.showQuickActions(item);
      }}
      onPress={() => router.push(href)}
      // A little quicker than the system's half second, so it feels instant.
      delayLongPress={350}
      onLongPress={() => {
        haptic();
        actions.showQuickActions(item);
      }}
      style={({ pressed }) => ({ backgroundColor: pressed ? theme.surfaceAlt : theme.surface })}
    >
      <View style={styles.row}>
      <ItemImage uri={item.image_url} size={64} art={{ title: item.title, categoryName, giftArt: item.gift_art }} />
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}>
          {item.is_essential ? (
            <View style={{ paddingTop: 2 }}>
              <Icon name="star" size={14} color={theme.accent} />
            </View>
          ) : null}
          <Text variant="subhead" numberOfLines={2} style={{ flex: 1, fontWeight: "500" }}>
            {item.title}
          </Text>
        </View>
        {s.tag || item.is_open_to_used || check ? (
          <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
            {s.tag ? <Pill label={s.tag.label} tone={TAG_TONE[s.tag.kind]} /> : null}
            {check ? <Pill label={check} tone="tint" icon="sparkles" /> : null}
            {item.is_open_to_used ? <Pill label={usedLabel(item)} /> : null}
          </View>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {item.price ? (
            <Text variant="footnote" style={{ fontWeight: "600" }}>
              {formatPrice(item.price)}
            </Text>
          ) : null}
          {s.quantity ? <Text variant="footnote">{s.quantity}</Text> : null}
        </View>
        {item.notes ? (
          <Text variant="footnote" tone="tertiary" numberOfLines={2}>
            {item.notes}
          </Text>
        ) : null}
        {item.otherLists && item.otherLists.length > 0 ? (
          <Text variant="footnote" tone="tertiary" numberOfLines={1}>
            {alsoOn(item.otherLists)}
          </Text>
        ) : null}
        {listPage ? (
          <Text variant="footnote" tone="secondary" numberOfLines={1} style={{ fontWeight: "600" }}>
            Link opens the whole {listPage.name} registry
          </Text>
        ) : registryStore ? (
          <Text variant="footnote" tone="tertiary" numberOfLines={1}>
            Counts toward your {registryStore.name} registry
          </Text>
        ) : null}
      </View>
      </View>
    </Pressable>
  );

});

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
});
