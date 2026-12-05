// Filling in items' details later, on a list's screen: the website's
// MissingDetailsNotice and DetailReview (src/components/missing-details-notice.tsx
// and src/components/detail-review.tsx), in their words.
//
// Some stores block Regibee's server, so an item added on the website without
// the browser extension can have a link and no photo or price. The website
// reads those links with the extension. The app reads them itself, in the
// hidden web view it uses for the add item form, then saves what it found
// through the same server action.

import { useRef, useState } from "react";
import { Alert, Pressable, View } from "react-native";

import { DETAIL_FIELD_NAMES, detailReviewHeading, type DetailField, type ShownSide } from "@shared/item-details";
import type { ListPageDetailChange, ListPageDetailReview, ListPageMissingDetails } from "@shared/list-page-types";

import { Icon } from "@/components/icon";
import { ItemImage } from "@/components/item-image";
import { Notice } from "@/components/notice";
import { ProductReader } from "@/components/product-reader";
import { Button, haptic, ProgressBar, Text } from "@/components/ui";
import {
  errorMessage,
  saveReadDetails,
  useChooseDetailValue,
  useFinishDetailReview,
  useRefreshList,
  useSetPriceChecks,
} from "@/lib/data";
import { formatPrice } from "@/lib/format";
import type { ReadProduct } from "@/lib/product";
import { radius, spacing, useTheme } from "@/lib/theme";

/**
 * "3 items are missing a photo or price", with a button that reads each
 * item's link, one at a time, and fills in what's missing. The review below
 * it then shows what changed.
 */
export function MissingDetailsNotice({ registryId, items }: { registryId: string; items: ListPageMissingDetails[] }) {
  const theme = useTheme();
  const refresh = useRefreshList();
  // The items as they were when the button was tapped. The list reloads as
  // items are saved, which changes `items`.
  const [queue, setQueue] = useState<ListPageMissingDetails[] | null>(null);
  const [index, setIndex] = useState(0);
  const [notRead, setNotRead] = useState(0);
  const [stopping, setStopping] = useState(false);
  const stopped = useRef(false);
  const failed = useRef(0);

  function start() {
    stopped.current = false;
    failed.current = 0;
    setStopping(false);
    setNotRead(0);
    setIndex(0);
    setQueue(items);
  }

  async function onResult(product: ReadProduct | null) {
    if (!queue) return;
    const item = queue[index];
    // The server needs a name to tell that the page was a product page.
    if (product?.title) {
      try {
        await saveReadDetails(registryId, item.id, item.external_url, product);
      } catch {
        failed.current++;
      }
    } else {
      failed.current++;
    }
    if (stopped.current || index + 1 >= queue.length) {
      setNotRead(failed.current);
      setQueue(null);
      refresh(registryId);
      return;
    }
    setIndex(index + 1);
  }

  if (queue) {
    const total = queue.length;
    const current = queue[index];
    return (
      <View
        style={{ backgroundColor: theme.tintSoft, borderRadius: radius.lg, padding: spacing.md, gap: spacing.md }}
        accessibilityLiveRegion="polite"
      >
        <ProductReader key={current.id} url={current.external_url} onResult={onResult} />
        <Text variant="subhead" style={{ fontWeight: "600" }}>
          Reading {Math.min(index + 1, total)} of {total} from the store…
        </Text>
        <ProgressBar value={total > 0 ? index / total : 0} />
        <Text variant="footnote" tone="secondary">
          Keep this screen open until it&apos;s done.
        </Text>
        <View style={{ flexDirection: "row" }}>
          <Button
            title={stopping ? "Stopping…" : "Stop after this one"}
            size="small"
            variant="secondary"
            disabled={stopping}
            onPress={() => {
              stopped.current = true;
              setStopping(true);
            }}
          />
        </View>
      </View>
    );
  }

  if (items.length === 0) return null;
  const one = items.length === 1;

  return (
    <Notice
      icon="image"
      tone="tint"
      title={one ? "1 item is missing a photo or price" : `${items.length} items are missing a photo or price`}
      message={`Regibee can fill ${one ? "it" : "them"} in from the store. You can undo changes after.`}
      action={{ title: one ? "Fill it in" : "Fill them in", onPress: start }}
    >
      {notRead > 0 ? (
        <Text variant="footnote" tone="danger" style={{ paddingLeft: 46 }}>
          {notRead === 1 ? "1 item couldn't be read." : `${notRead} items couldn't be read.`} Try again later.
        </Text>
      ) : null}
    </Notice>
  );
}

/**
 * "Filled in details for 3 items": what filling in changed. A value that
 * replaced another lists the new and the old as a choice of two. A value that
 * filled an empty field has a button to take it out. A replaced price has
 * "Don't check this price again", as on the website.
 *
 * Each pick shows at once and saves in the background, one save at a time in
 * the order tapped, so the last tap is the one that sticks.
 */
export function DetailReview({ registryId, reviews }: { registryId: string; reviews: ListPageDetailReview[] }) {
  const theme = useTheme();
  const choose = useChooseDetailValue(registryId);
  const finish = useFinishDetailReview(registryId);
  const priceChecks = useSetPriceChecks(registryId);
  const [showFilled, setShowFilled] = useState(false);
  // What was picked here, by "itemId:field", and "Don't check this price
  // again" by item, until the list catches up.
  const [picked, setPicked] = useState<Record<string, ShownSide>>({});
  const [checksOff, setChecksOff] = useState<Record<string, boolean>>({});
  // The saves still to run, one after another.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  // A new set of items starts with nothing picked here.
  const itemsKey = reviews.map((r) => r.itemId).join(",");
  const [pickedFor, setPickedFor] = useState(itemsKey);
  if (pickedFor !== itemsKey) {
    setPickedFor(itemsKey);
    setPicked({});
    setChecksOff({});
  }

  if (reviews.length === 0) return null;

  function enqueue(save: () => Promise<unknown>) {
    const run = queue.current.then(save, save);
    queue.current = run.catch(() => undefined);
    return run;
  }

  // An item with any replaced value goes in the main list, with all its changes.
  const replaced = reviews.filter((r) => r.changes.some((c) => c.before !== null));
  const filled = reviews.filter((r) => r.changes.every((c) => c.before === null));
  const busy = finish.isPending;

  function pick(review: ListPageDetailReview, change: ListPageDetailChange, side: ShownSide) {
    const key = `${review.itemId}:${change.field}`;
    setPicked((current) => ({ ...current, [key]: side }));
    enqueue(() => choose.mutateAsync({ itemId: review.itemId, field: change.field, side })).catch((e) => {
      Alert.alert("Couldn't save that", errorMessage(e));
      // Put back what the list shows, unless a later tap already changed it.
      setPicked((current) => {
        if (current[key] !== side) return current;
        const { [key]: _dropped, ...rest } = current;
        return rest;
      });
    });
  }

  function setChecks(review: ListPageDetailReview, off: boolean) {
    setChecksOff((current) => ({ ...current, [review.itemId]: off }));
    enqueue(() => priceChecks.mutateAsync({ itemId: review.itemId, on: !off })).catch((e) => {
      Alert.alert("Couldn't save that", errorMessage(e));
      setChecksOff((current) => (current[review.itemId] === off ? { ...current, [review.itemId]: !off } : current));
    });
  }

  const card = (review: ListPageDetailReview, showTitle: boolean) => (
    <View key={review.itemId} style={{ backgroundColor: theme.surface, borderRadius: radius.md, padding: spacing.md, gap: spacing.md }}>
      {showTitle ? (
        <Text variant="subhead" style={{ fontWeight: "600" }}>
          {review.title}
        </Text>
      ) : null}
      {review.changes.map((change) => (
        <View key={change.field} style={{ gap: spacing.sm }}>
          <ChangeRow
            review={review}
            change={change}
            shown={picked[`${review.itemId}:${change.field}`] ?? change.shown}
            disabled={busy}
            onChoose={(side) => pick(review, change, side)}
          />
          {change.field === "price" && change.before !== null ? (
            <PriceChecksBox
              title={review.title}
              off={checksOff[review.itemId] ?? review.priceChecksOff ?? false}
              disabled={busy}
              onChange={(off) => setChecks(review, off)}
            />
          ) : null}
        </View>
      ))}
    </View>
  );

  return (
    <Notice
      icon="checkCircle"
      tone="success"
      title={detailReviewHeading(reviews)}
      message={
        replaced.length === 0
          ? undefined
          : replaced.length === 1
            ? "Its old value is below, so you can switch back."
            : "Their old values are below, so you can switch back."
      }
    >
      {/* A name change shows the name twice; otherwise say which item it is. */}
      {replaced.map((review) => card(review, !review.changes.some((c) => c.field === "title")))}

      {filled.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: "row" }}>
            <Button
              title={
                showFilled
                  ? "Hide what was filled in"
                  : replaced.length === 0
                    ? "See what was filled in"
                    : filled.length === 1
                      ? "See what was filled in on 1 more item"
                      : `See what was filled in on ${filled.length} more items`
              }
              size="small"
              variant="ghost"
              onPress={() => setShowFilled((shown) => !shown)}
            />
          </View>
          {showFilled ? filled.map((review) => card(review, true)) : null}
        </View>
      ) : null}

      <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
        <Button
          title="Looks good"
          size="small"
          loading={finish.isPending}
          disabled={busy}
          // Waits for any pick still saving, since a finished review can't be changed.
          onPress={() =>
            enqueue(() => finish.mutateAsync(reviews.map((r) => r.itemId))).catch((e) =>
              Alert.alert("Couldn't save that", errorMessage(e))
            )
          }
        />
      </View>
    </Notice>
  );
}

/**
 * Weekly price checks find a new price each time the store changes it. This
 * stops them for one item, until its link changes.
 */
function PriceChecksBox({
  title,
  off,
  disabled,
  onChange,
}: {
  title: string;
  off: boolean;
  disabled: boolean;
  onChange: (off: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: off, disabled }}
      accessibilityLabel={`Don't check this price again, for ${title}`}
      disabled={disabled}
      hitSlop={6}
      onPress={() => {
        haptic();
        onChange(!off);
      }}
      style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 32, alignSelf: "flex-start" }}
    >
      <Icon name={off ? "checkbox" : "checkboxEmpty"} size={22} color={off ? theme.tint : theme.textTertiary} />
      <Text variant="footnote" tone="secondary">
        Don&apos;t check this price again
      </Text>
    </Pressable>
  );
}

function ShownValue({ field, value, faded }: { field: DetailField; value: string | number | null; faded?: boolean }) {
  if (value === null) {
    return (
      <Text variant="footnote" tone="tertiary" style={{ flex: 1 }}>
        None
      </Text>
    );
  }
  if (field === "image_url") {
    return (
      <View style={{ flex: 1, opacity: faded ? 0.5 : 1 }}>
        <ItemImage uri={String(value)} size={48} />
      </View>
    );
  }
  return (
    <Text
      variant="footnote"
      tone={faded ? "tertiary" : "primary"}
      style={{ flex: 1, textDecorationLine: faded ? "line-through" : "none" }}
    >
      {field === "price" ? formatPrice(Number(value)) : String(value)}
    </Text>
  );
}

function ChangeRow({
  review,
  change,
  shown,
  disabled,
  onChoose,
}: {
  review: ListPageDetailReview;
  change: ListPageDetailChange;
  /** What the item shows, counting a pick that's still saving. */
  shown: ShownSide;
  disabled: boolean;
  onChoose: (side: ShownSide) => void;
}) {
  const theme = useTheme();
  const name = DETAIL_FIELD_NAMES[change.field];
  const lowerName = name.toLowerCase();

  // Filled an empty field: it can be taken out, and added back.
  if (change.before === null) {
    const showing = shown === "after";
    return (
      <View style={{ gap: 4 }}>
        <Text variant="caption" tone="tertiary">
          {name} · {showing ? "Was empty" : "Taken out"}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <ShownValue field={change.field} value={change.after} faded={!showing} />
          <Button
            title={showing ? "Take out" : "Add back"}
            accessibilityLabel={showing ? `Take out the ${lowerName} of ${review.title}` : `Add back the ${lowerName} of ${review.title}`}
            size="small"
            variant="ghost"
            disabled={disabled}
            onPress={() => onChoose(showing ? "before" : "after")}
          />
        </View>
      </View>
    );
  }

  const options: { side: ShownSide; label: string; value: string | number | null }[] = [
    { side: "after", label: "New", value: change.after },
    { side: "before", label: "Old", value: change.before },
  ];
  // A choice of two, as on the website: the one picked is what the item
  // shows. Tapping the other row switches to it.
  return (
    <View style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={`${name} of ${review.title}`}>
      <Text variant="caption" tone="tertiary">
        {name}
      </Text>
      {options.map((option) => {
        const picked = shown === option.side;
        return (
          <Pressable
            key={option.side}
            accessibilityRole="radio"
            accessibilityState={{ selected: picked, disabled }}
            accessibilityLabel={`${option.label} ${lowerName}`}
            disabled={disabled || picked}
            onPress={() => {
              haptic();
              onChoose(option.side);
            }}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.sm,
              minHeight: 44,
              paddingHorizontal: spacing.sm,
              paddingVertical: 6,
              borderRadius: radius.sm,
              borderWidth: picked ? 2 : 1,
              borderColor: picked ? theme.tint : theme.border,
              backgroundColor: picked ? theme.tintSoft : theme.surface,
              opacity: pressed ? 0.85 : 1,
            })}
          >
            <View
              style={{
                width: 18,
                height: 18,
                borderRadius: 9,
                borderWidth: picked ? 5 : 1.5,
                borderColor: picked ? theme.tint : theme.textTertiary,
                backgroundColor: theme.surface,
              }}
            />
            <Text variant="footnote" tone={picked ? "primary" : "tertiary"} style={{ width: 34, fontWeight: "600" }}>
              {option.label}
            </Text>
            <ShownValue field={change.field} value={option.value} />
          </Pressable>
        );
      })}
    </View>
  );
}
