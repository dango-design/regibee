// A list's items in Reorder mode, under their categories. Hold an item a
// moment, then drag it to its new place. Dropped under another category's
// heading, it moves to that category. Each move saves straight away, in the
// list's own order, which guests see too (src/lib/manual-order.ts on the
// website).
//
// Rows stay plain, with no handles. Screen readers get Move up and Move down
// on each row instead.

import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import ReorderableList, {
  reorderItems,
  useReorderableDrag,
  type ReorderableListReorderEvent,
} from "react-native-reorderable-list";

import { dropTargetIn, type DropTarget } from "@shared/manual-order";

import { ItemImage } from "@/components/item-image";
import { haptic, Text } from "@/components/ui";
import { formatPrice } from "@/lib/format";
import { column } from "@/lib/layout";
import { fonts, radius, spacing, useTheme } from "@/lib/theme";
import type { Category, Item } from "@/lib/types";

/** How long to hold an item before it lifts. */
const HOLD_MS = 180;

type Row =
  | { kind: "heading"; key: string; categoryId: string | null; title: string }
  | { kind: "item"; key: string; item: Item; categoryId: string | null };

export interface ItemMove {
  itemId: string;
  target: DropTarget;
  /** Its new category, or left out when it stays in its own. Null is Other. */
  categoryId?: string | null;
}

/** Every category, even an empty one, so an item can be dragged into it. Then Other. */
function rowsFor(items: Item[], categories: Category[]): Row[] {
  const known = new Set(categories.map((c) => c.id));
  const categoryOf = (item: Item) => (item.category_id && known.has(item.category_id) ? item.category_id : null);
  const sections = [
    ...categories.map((c) => ({ id: c.id as string | null, title: c.name })),
    { id: null, title: "Other" },
  ];
  return sections.flatMap((section) => [
    {
      kind: "heading" as const,
      key: `heading-${section.id ?? "other"}`,
      categoryId: section.id,
      title: section.title,
    },
    ...items
      .filter((item) => categoryOf(item) === section.id)
      .map((item) => ({
        kind: "item" as const,
        key: item.id,
        item,
        categoryId: section.id,
      })),
  ]);
}

/**
 * Where the item at `index` landed: the category of the heading above it,
 * and its place among that category's items. Dropped above every heading, it
 * goes first in the first category.
 */
function moveAt(rows: Row[], index: number): ItemMove | null {
  const row = rows[index];
  if (!row || row.kind !== "item") return null;
  let headingIndex = -1;
  for (let i = index - 1; i >= 0; i--) {
    if (rows[i].kind === "heading") {
      headingIndex = i;
      break;
    }
  }
  if (headingIndex < 0) headingIndex = rows.findIndex((r) => r.kind === "heading");
  const heading = rows[headingIndex] as Extract<Row, { kind: "heading" }>;
  const group: string[] = index < headingIndex ? [row.key] : [];
  for (let i = headingIndex + 1; i < rows.length && rows[i].kind === "item"; i++) group.push(rows[i].key);
  return {
    itemId: row.key,
    target: dropTargetIn(group, row.key),
    ...(heading.categoryId !== row.categoryId ? { categoryId: heading.categoryId } : {}),
  };
}

export function ItemReorderList({
  items,
  categories,
  onMove,
  header,
  bottomInset,
}: {
  /** In the list's order. */
  items: Item[];
  categories: Category[];
  onMove: (move: ItemMove) => void;
  header?: React.ReactElement;
  bottomInset: number;
}) {
  const theme = useTheme();
  // The rows as last dragged, until the list's new order comes back.
  const fresh = rowsFor(items, categories);
  const freshKey = fresh.map((r) => `${r.key}:${r.categoryId}`).join(",");
  const [dragged, setDragged] = useState<{ key: string; rows: Row[] } | null>(null);
  const rows = dragged && dragged.key === freshKey ? dragged.rows : fresh;

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= rows.length) return;
    const next = reorderItems(rows, from, to);
    const change = moveAt(next, to);
    if (!change) return;
    haptic();
    setDragged({ key: freshKey, rows: next });
    onMove(change);
  };

  return (
    <ReorderableList
      data={rows}
      keyExtractor={(row) => row.key}
      onReorder={({ from, to }: ReorderableListReorderEvent) => move(from, to)}
      ListHeaderComponent={header}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={{ paddingBottom: bottomInset }}
      renderItem={({ item: row, index }) =>
        row.kind === "heading" ? (
          <View style={column()}>
            <View style={styles.heading}>
              <Text variant="headline" style={{ fontFamily: fonts.displayMedium }}>
                {row.title}
              </Text>
            </View>
          </View>
        ) : (
          <ReorderRow
            item={row.item}
            onMoveUp={() => move(index, index - 1)}
            onMoveDown={() => move(index, index + 1)}
          />
        )
      }
    />
  );
}

function ReorderRow({ item, onMoveUp, onMoveDown }: { item: Item; onMoveUp: () => void; onMoveDown: () => void }) {
  const theme = useTheme();
  const drag = useReorderableDrag();
  return (
    <View style={column()}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={item.title}
        accessibilityHint="Hold, then drag to move it"
        accessibilityActions={[
          { name: "moveUp", label: "Move up" },
          { name: "moveDown", label: "Move down" },
        ]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === "moveUp") onMoveUp();
          if (event.nativeEvent.actionName === "moveDown") onMoveDown();
        }}
        delayLongPress={HOLD_MS}
        onLongPress={() => {
          haptic();
          drag();
        }}
        style={[styles.row, { backgroundColor: theme.surface, borderColor: theme.border }]}
      >
        <ItemImage uri={item.image_url} size={44} rounded={radius.sm} art={{ title: item.title, giftArt: item.gift_art }} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="subhead" numberOfLines={1} style={{ fontWeight: "500" }}>
            {item.title}
          </Text>
          {item.price ? (
            <Text variant="footnote" tone="tertiary">
              {formatPrice(item.price)}
            </Text>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    paddingTop: spacing.xl,
    paddingBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
