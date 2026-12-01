// A list of lists to put in order, in a screen's Reorder mode, like the
// website's ListOrderEditor (src/components/list-order-editor.tsx on the
// website). Hold a row a moment, then drag it. Screen readers get Move up and
// Move down on each row. The Gift lists tab uses it for the person's own
// order, and the profile screen for their profile's. The parent saves each move.
//
// It sits inside the screen's scroll view, which has to be a
// ScrollViewContainer from react-native-reorderable-list, so the page and the
// drag don't both take the finger.

import { Pressable, StyleSheet } from "react-native";
import { NestedReorderableList, reorderItems, useReorderableDrag } from "react-native-reorderable-list";

import type { DashboardManager } from "@shared/dashboard-page-types";
import { moveList } from "@shared/list-order";

import { ManagerFaces } from "@/components/manager-faces";
import { haptic, Text } from "@/components/ui";
import { radius, spacing, useTheme } from "@/lib/theme";

export interface OrderableList {
  id: string;
  title: string;
  managers?: DashboardManager[];
}

/** How long to hold a row before it lifts. */
const HOLD_MS = 180;

export function ListOrderRows({
  lists,
  onMove,
}: {
  /** In the order shown. */
  lists: OrderableList[];
  /** Gets the ids in their new order. */
  onMove: (ids: string[]) => void;
}) {
  const ids = lists.map((list) => list.id);
  const move = (next: string[]) => {
    haptic();
    onMove(next);
  };

  return (
    <NestedReorderableList
      data={lists}
      keyExtractor={(list) => list.id}
      scrollEnabled={false}
      onReorder={({ from, to }) => move(reorderItems(ids, from, to))}
      renderItem={({ item: list }) => (
        <OrderRow
          list={list}
          onMoveUp={() => move(moveList(ids, list.id, -1))}
          onMoveDown={() => move(moveList(ids, list.id, 1))}
        />
      )}
    />
  );
}

function OrderRow({
  list,
  onMoveUp,
  onMoveDown,
}: {
  list: OrderableList;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const theme = useTheme();
  const drag = useReorderableDrag();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={list.title}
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
      <Text variant="body" numberOfLines={1} style={{ flex: 1, fontWeight: "600" }}>
        {list.title}
      </Text>
      <ManagerFaces managers={list.managers ?? []} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
});

/** A short line for a Reorder mode, said the same way on every screen. */
export const REORDER_HINT = "Hold a list, then drag it.";
