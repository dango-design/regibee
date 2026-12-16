// Reorder mode for an event's guest list, opened from the guest list's "…"
// menu: the website's dragging on the Guests tab (src/lib/guest-order.ts).
//
// - The first list is the families and the guests on their own, in the
//   list's order. Hold one a moment, then drag it. A family moves as a whole
//   (events.moveGuestInList).
// - Tapping a family opens its people, to drag into the family's order
//   (events.updateFamily), the same order its family card saves.
//
// Each move saves straight away. Rows stay plain, with no handles, as in a
// list's Reorder mode (item-reorder-list.tsx). Screen readers get Move up and
// Move down on each row instead.

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, View } from "react-native";
import ReorderableList, { reorderItems, useReorderableDrag } from "react-native-reorderable-list";

import { canManageGuests, pageRole } from "@shared/event-host-roles";
import type { EventGuest } from "@shared/events";
import { byHousehold, familyOf, householdKey, householdName } from "@shared/households";
import { dropTargetIn, type DropTarget } from "@shared/manual-order";

import { Icon } from "@/components/icon";
import { Button, EmptyState, ErrorState, haptic, IconButton, LoadingState, Text } from "@/components/ui";
import { errorMessage } from "@/lib/data";
import { useEventPage, useRunEventAction } from "@/lib/events-data";
import { column } from "@/lib/layout";
import { radius, spacing, useTheme } from "@/lib/theme";

/** How long to hold a row before it lifts. */
const HOLD_MS = 180;

/** A family, or a guest on their own, in the list's order. */
type Unit = { key: string; people: EventGuest[] };

export default function ReorderGuestsScreen() {
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const theme = useTheme();
  const page = useEventPage(eventId);
  const data = page.data;
  // The family whose people are open, by its household key.
  const [openFamily, setOpenFamily] = useState<string | null>(null);

  let body;
  if (!data) {
    body = page.isError ? <ErrorState message={errorMessage(page.error)} onRetry={() => page.refetch()} /> : <LoadingState />;
  } else if (!canManageGuests(pageRole(data))) {
    body = <EmptyState icon="lock" title="You can't change guests" message="Ask the event's owner if you need to edit." />;
  } else {
    const family = openFamily ? data.guests.filter((g) => householdKey(g) === openFamily) : [];
    body =
      family.length >= 2 ? (
        <FamilyOrder key={openFamily} eventId={data.event.id} guests={data.guests} familyKey={openFamily!} />
      ) : (
        <ListOrder eventId={data.event.id} guests={data.guests} onOpenFamily={setOpenFamily} />
      );
  }

  const familyOpen = Boolean(openFamily && data?.guests.some((g) => householdKey(g) === openFamily));
  const openName = familyOpen && data ? householdName(data.guests.filter((g) => householdKey(g) === openFamily)) : null;

  return (
    <>
      <Stack.Screen
        options={{
          title: openName ?? "Reorder guests",
          headerLeft: familyOpen
            ? () => <IconButton icon="chevronLeft" accessibilityLabel="All guests" onPress={() => setOpenFamily(null)} />
            : Platform.OS === "ios"
              ? () => <IconButton icon="close" accessibilityLabel="Close" onPress={() => router.back()} />
              : undefined,
          headerRight: () => <Button title="Done" size="small" onPress={() => router.back()} />,
          headerStyle: { backgroundColor: theme.background },
        }}
      />
      {body}
    </>
  );
}

/** Whether a move saved: an alert says so when it didn't, and the rows go back. */
function useSave() {
  const { run } = useRunEventAction();
  return (action: string, ...args: unknown[]) =>
    run(action, ...args).then(
      () => true,
      (error: unknown) => {
        Alert.alert("That move didn't save", errorMessage(error));
        return false;
      },
    );
}

/** The families and the guests on their own, to drag into the list's order. */
function ListOrder({
  eventId,
  guests,
  onOpenFamily,
}: {
  eventId: string;
  /** In the list's order, as the event's page loads them. */
  guests: EventGuest[];
  onOpenFamily: (key: string) => void;
}) {
  const theme = useTheme();
  const save = useSave();
  const fresh: Unit[] = byHousehold(guests).map((people) => ({ key: householdKey(people[0]), people }));
  const freshKey = fresh.map((u) => u.key).join(",");
  // The rows as last dragged, until the list's new order comes back.
  const [dragged, setDragged] = useState<{ key: string; units: Unit[] } | null>(null);
  const units = dragged && dragged.key === freshKey ? dragged.units : fresh;

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= units.length) return;
    const next = reorderItems(units, from, to);
    const moved = next[to];
    const target = dropTargetIn(
      next.map((u) => u.key),
      moved.key,
    );
    // The server names a family by any of its people.
    const guestIn = (key: string) => next.find((u) => u.key === key)!.people[0].id;
    const drop: DropTarget =
      "before" in target ? { before: guestIn(target.before) } : "after" in target ? { after: guestIn(target.after) } : target;
    haptic();
    setDragged({ key: freshKey, units: next });
    void save("events.moveGuestInList", eventId, moved.people[0].id, drop).then((ok) => {
      if (!ok) setDragged(null);
    });
  };

  return (
    <ReorderableList
      data={units}
      keyExtractor={(unit) => unit.key}
      onReorder={({ from, to }) => move(from, to)}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={{ paddingBottom: spacing.xxl }}
      ListHeaderComponent={
        <Text variant="footnote" tone="secondary" style={[column(), { paddingTop: spacing.lg, paddingBottom: spacing.md }]}>
          Hold a family or guest, then drag it. Tap a family to order its people.
        </Text>
      }
      renderItem={({ item: unit, index }) => {
        const family = unit.people.length >= 2 ? familyOf(unit.people[0], guests) : null;
        return (
          <ReorderRow
            title={family ? householdName(family) : unit.people[0].name}
            detail={family ? family.map((g) => g.name).join(", ") : null}
            icon={family ? "people" : "person"}
            onPress={family ? () => onOpenFamily(unit.key) : undefined}
            onMoveUp={() => move(index, index - 1)}
            onMoveDown={() => move(index, index + 1)}
          />
        );
      }}
    />
  );
}

/** One family's people, to drag into the family's order. */
function FamilyOrder({ eventId, guests, familyKey }: { eventId: string; guests: EventGuest[]; familyKey: string }) {
  const theme = useTheme();
  const save = useSave();
  const first = guests.find((g) => householdKey(g) === familyKey)!;
  const fresh = familyOf(first, guests);
  const freshKey = fresh.map((g) => `${g.id}:${g.household_position ?? ""}`).join(",");
  const [dragged, setDragged] = useState<{ key: string; people: EventGuest[] } | null>(null);
  const people = dragged && dragged.key === freshKey ? dragged.people : fresh;

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= people.length) return;
    const next = reorderItems(people, from, to);
    haptic();
    setDragged({ key: freshKey, people: next });
    void save(
      "events.updateFamily",
      eventId,
      next[to].id,
      { order: next.map((g) => g.id) },
    ).then((ok) => {
      if (!ok) setDragged(null);
    });
  };

  return (
    <ReorderableList
      data={people}
      keyExtractor={(person) => person.id}
      onReorder={({ from, to }) => move(from, to)}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={{ paddingBottom: spacing.xxl }}
      ListHeaderComponent={
        <Text variant="footnote" tone="secondary" style={[column(), { paddingTop: spacing.lg, paddingBottom: spacing.md }]}>
          Hold a person, then drag them.
        </Text>
      }
      renderItem={({ item: person, index }) => (
        <ReorderRow
          title={person.name}
          icon="person"
          onMoveUp={() => move(index, index - 1)}
          onMoveDown={() => move(index, index + 1)}
        />
      )}
    />
  );
}

function ReorderRow({
  title,
  detail = null,
  icon,
  onPress,
  onMoveUp,
  onMoveDown,
}: {
  title: string;
  detail?: string | null;
  icon: "people" | "person";
  /** Opens a family's people. */
  onPress?: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const theme = useTheme();
  const drag = useReorderableDrag();
  return (
    <View style={column()}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={detail ? `${title}: ${detail}` : title}
        accessibilityHint={onPress ? "Opens the family to order its people. Hold, then drag to move it." : "Hold, then drag to move it"}
        accessibilityActions={[
          { name: "moveUp", label: "Move up" },
          { name: "moveDown", label: "Move down" },
        ]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === "moveUp") onMoveUp();
          if (event.nativeEvent.actionName === "moveDown") onMoveDown();
        }}
        onPress={onPress}
        delayLongPress={HOLD_MS}
        onLongPress={() => {
          haptic();
          drag();
        }}
        style={({ pressed }) => [
          styles.row,
          { backgroundColor: pressed && onPress ? theme.surfaceAlt : theme.surface, borderColor: theme.border },
        ]}
      >
        <Icon name={icon} size={18} color={theme.textTertiary} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="subhead" numberOfLines={1} style={{ fontWeight: "500" }}>
            {title}
          </Text>
          {detail ? (
            <Text variant="footnote" tone="tertiary" numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
        {onPress ? <Icon name="chevronRight" size={14} color={theme.textTertiary} /> : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
